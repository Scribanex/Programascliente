from fastapi import FastAPI, APIRouter, HTTPException, Request, Response, Depends, UploadFile, File
from fastapi.responses import JSONResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import base64
import io
import uuid
import httpx
import qrcode
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
from datetime import datetime, timezone, timedelta

from emergentintegrations.llm.chat import LlmChat, UserMessage

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

EMERGENT_LLM_KEY = os.environ.get("EMERGENT_LLM_KEY", "")

app = FastAPI()
api_router = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


# ============ MODELS ============
class Settings(BaseModel):
    store_name: str = "Minha Loja"
    store_tagline: str = "A loja do bairro, na palma da sua mão"
    whatsapp_number: str = "5511999999999"
    pix_key: str = ""
    pix_key_type: str = "email"  # cpf, cnpj, email, phone, random
    pix_merchant_name: str = "Minha Loja"
    pix_city: str = "SAO PAULO"
    card_link: str = ""
    accept_cash: bool = True
    primary_color: str = "#10B981"


class Product(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    description: str = ""
    price: float
    stock: int = 0
    category: str = "Geral"
    image_url: str = ""
    active: bool = True
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class ProductCreate(BaseModel):
    name: str
    description: str = ""
    price: float
    stock: int = 0
    category: str = "Geral"
    image_url: str = ""
    active: bool = True


class ProductUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    price: Optional[float] = None
    stock: Optional[int] = None
    category: Optional[str] = None
    image_url: Optional[str] = None
    active: Optional[bool] = None


class CartItem(BaseModel):
    product_id: str
    name: str
    price: float
    quantity: int


class OrderCreate(BaseModel):
    customer_name: str
    customer_phone: str
    customer_address: str = ""
    items: List[CartItem]
    payment_method: str  # pix, card, cash
    notes: str = ""


class Order(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    customer_name: str
    customer_phone: str
    customer_address: str = ""
    items: List[CartItem]
    total: float
    payment_method: str
    status: str = "pending"  # pending, paid, delivered, canceled
    notes: str = ""
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class ChatRequest(BaseModel):
    session_id: str
    message: str


class ImageGenRequest(BaseModel):
    prompt: str


class PixQRRequest(BaseModel):
    amount: float
    description: str = "Pedido"


# ============ AUTH HELPERS ============
async def get_current_user(request: Request) -> Dict[str, Any]:
    """Get current user from cookie or Authorization header."""
    session_token = request.cookies.get("session_token")
    if not session_token:
        auth = request.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            session_token = auth[7:]
    if not session_token:
        raise HTTPException(status_code=401, detail="Not authenticated")

    session_doc = await db.user_sessions.find_one({"session_token": session_token}, {"_id": 0})
    if not session_doc:
        raise HTTPException(status_code=401, detail="Invalid session")

    expires_at = session_doc["expires_at"]
    if isinstance(expires_at, str):
        expires_at = datetime.fromisoformat(expires_at)
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at < datetime.now(timezone.utc):
        raise HTTPException(status_code=401, detail="Session expired")

    user = await db.users.find_one({"user_id": session_doc["user_id"]}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


# ============ AUTH ROUTES ============
@api_router.post("/auth/session")
async def create_session(request: Request, response: Response):
    """Exchange session_id for session_token using Emergent Auth."""
    body = await request.json()
    session_id = body.get("session_id")
    if not session_id:
        raise HTTPException(status_code=400, detail="session_id required")

    async with httpx.AsyncClient() as http_client:
        r = await http_client.get(
            "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
            headers={"X-Session-ID": session_id},
            timeout=10.0,
        )
    if r.status_code != 200:
        raise HTTPException(status_code=401, detail="Invalid session_id")

    data = r.json()
    email = data["email"]
    name = data["name"]
    picture = data.get("picture", "")
    session_token = data["session_token"]

    existing = await db.users.find_one({"email": email}, {"_id": 0})
    if existing:
        user_id = existing["user_id"]
        await db.users.update_one({"user_id": user_id}, {"$set": {"name": name, "picture": picture}})
    else:
        user_id = f"user_{uuid.uuid4().hex[:12]}"
        await db.users.insert_one({
            "user_id": user_id,
            "email": email,
            "name": name,
            "picture": picture,
            "created_at": datetime.now(timezone.utc).isoformat(),
        })

    expires_at = datetime.now(timezone.utc) + timedelta(days=7)
    await db.user_sessions.insert_one({
        "user_id": user_id,
        "session_token": session_token,
        "expires_at": expires_at.isoformat(),
        "created_at": datetime.now(timezone.utc).isoformat(),
    })

    response.set_cookie(
        key="session_token",
        value=session_token,
        max_age=7 * 24 * 60 * 60,
        httponly=True,
        secure=True,
        samesite="none",
        path="/",
    )
    return {"user_id": user_id, "email": email, "name": name, "picture": picture}


@api_router.get("/auth/me")
async def auth_me(user: Dict[str, Any] = Depends(get_current_user)):
    return user


@api_router.post("/auth/logout")
async def logout(request: Request, response: Response):
    session_token = request.cookies.get("session_token")
    if session_token:
        await db.user_sessions.delete_one({"session_token": session_token})
    response.delete_cookie("session_token", path="/")
    return {"ok": True}


# ============ SETTINGS ============
@api_router.get("/settings")
async def get_settings():
    s = await db.settings.find_one({"_id": "default"}, {"_id": 0})
    if not s:
        return Settings().model_dump()
    return s


@api_router.put("/settings")
async def update_settings(settings: Settings, user=Depends(get_current_user)):
    doc = settings.model_dump()
    await db.settings.update_one({"_id": "default"}, {"$set": doc}, upsert=True)
    return doc


# ============ PRODUCTS ============
@api_router.get("/storefront/products")
async def list_storefront_products(category: Optional[str] = None, q: Optional[str] = None):
    query: Dict[str, Any] = {"active": True}
    if category and category != "all":
        query["category"] = category
    if q:
        query["name"] = {"$regex": q, "$options": "i"}
    products = await db.products.find(query, {"_id": 0}).to_list(500)
    return products


@api_router.get("/storefront/products/{product_id}")
async def get_storefront_product(product_id: str):
    p = await db.products.find_one({"id": product_id, "active": True}, {"_id": 0})
    if not p:
        raise HTTPException(status_code=404, detail="Product not found")
    return p


@api_router.get("/products")
async def list_products(user=Depends(get_current_user)):
    products = await db.products.find({}, {"_id": 0}).to_list(1000)
    return products


@api_router.post("/products")
async def create_product(p: ProductCreate, user=Depends(get_current_user)):
    obj = Product(**p.model_dump())
    await db.products.insert_one(obj.model_dump())
    return obj.model_dump()


@api_router.put("/products/{product_id}")
async def update_product(product_id: str, p: ProductUpdate, user=Depends(get_current_user)):
    update = {k: v for k, v in p.model_dump().items() if v is not None}
    if not update:
        raise HTTPException(status_code=400, detail="No fields to update")
    res = await db.products.update_one({"id": product_id}, {"$set": update})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Product not found")
    doc = await db.products.find_one({"id": product_id}, {"_id": 0})
    return doc


@api_router.delete("/products/{product_id}")
async def delete_product(product_id: str, user=Depends(get_current_user)):
    res = await db.products.delete_one({"id": product_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Product not found")
    return {"ok": True}


# ============ IMAGE UPLOAD / GENERATION ============
@api_router.post("/products/upload-image")
async def upload_image(file: UploadFile = File(...), user=Depends(get_current_user)):
    """Upload an image; store as base64 data URL in DB and return."""
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="File must be an image")
    contents = await file.read()
    if len(contents) > 5 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Image too large (max 5MB)")
    b64 = base64.b64encode(contents).decode("utf-8")
    data_url = f"data:{file.content_type};base64,{b64}"
    return {"image_url": data_url}


@api_router.post("/products/generate-image")
async def generate_image(req: ImageGenRequest, user=Depends(get_current_user)):
    """Generate product image using Gemini Nano Banana."""
    try:
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"imggen-{uuid.uuid4().hex[:8]}",
            system_message="You generate clean, well-lit product photos for an e-commerce store.",
        )
        chat.with_model("gemini", "gemini-3.1-flash-image-preview").with_params(modalities=["image", "text"])
        msg = UserMessage(text=f"Professional product photo: {req.prompt}. Clean white background, soft natural light, centered, high detail, photorealistic, e-commerce quality.")
        text, images = await chat.send_message_multimodal_response(msg)
        if not images:
            raise HTTPException(status_code=500, detail="No image generated")
        img = images[0]
        data_url = f"data:{img['mime_type']};base64,{img['data']}"
        return {"image_url": data_url}
    except HTTPException:
        raise
    except Exception as e:
        logger.exception("Image generation failed")
        raise HTTPException(status_code=500, detail=f"Image generation failed: {e}")


# ============ ORDERS ============
@api_router.post("/storefront/orders")
async def create_order(o: OrderCreate):
    if not o.items:
        raise HTTPException(status_code=400, detail="Cart is empty")
    if o.payment_method not in {"pix", "card", "cash"}:
        raise HTTPException(status_code=400, detail="Invalid payment method")

    # Server-side validation: fetch real products and recompute prices from DB
    validated_items: List[CartItem] = []
    for item in o.items:
        if item.quantity <= 0:
            raise HTTPException(status_code=400, detail=f"Invalid quantity for {item.name}")
        product = await db.products.find_one({"id": item.product_id, "active": True}, {"_id": 0})
        if not product:
            raise HTTPException(status_code=400, detail=f"Produto indisponível: {item.name}")
        if (product.get("stock", 0)) < item.quantity:
            raise HTTPException(status_code=400, detail=f"Estoque insuficiente: {product['name']}")
        validated_items.append(CartItem(
            product_id=product["id"],
            name=product["name"],
            price=float(product["price"]),
            quantity=item.quantity,
        ))

    total = sum(i.price * i.quantity for i in validated_items)
    order = Order(
        customer_name=o.customer_name,
        customer_phone=o.customer_phone,
        customer_address=o.customer_address,
        items=validated_items,
        total=total,
        payment_method=o.payment_method,
        notes=o.notes,
    )
    doc = order.model_dump()
    doc["items"] = [i.model_dump() for i in validated_items]
    await db.orders.insert_one(doc)

    # Upsert customer
    await db.customers.update_one(
        {"phone": o.customer_phone},
        {
            "$set": {
                "name": o.customer_name,
                "phone": o.customer_phone,
                "address": o.customer_address,
                "last_order_at": datetime.now(timezone.utc).isoformat(),
            },
            "$inc": {"orders_count": 1, "total_spent": total},
            "$setOnInsert": {
                "id": str(uuid.uuid4()),
                "created_at": datetime.now(timezone.utc).isoformat(),
            },
        },
        upsert=True,
    )

    # Decrement stock atomically (only if enough stock remains)
    for item in validated_items:
        await db.products.update_one(
            {"id": item.product_id, "stock": {"$gte": item.quantity}},
            {"$inc": {"stock": -item.quantity}},
        )

    return {"id": order.id, "total": total}


@api_router.get("/orders")
async def list_orders(user=Depends(get_current_user)):
    orders = await db.orders.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)
    return orders


@api_router.put("/orders/{order_id}/status")
async def update_order_status(order_id: str, body: Dict[str, Any], user=Depends(get_current_user)):
    status = body.get("status")
    if status not in {"pending", "paid", "delivered", "canceled"}:
        raise HTTPException(status_code=400, detail="Invalid status")
    res = await db.orders.update_one({"id": order_id}, {"$set": {"status": status}})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Order not found")
    return {"ok": True}


# ============ CUSTOMERS ============
@api_router.get("/customers")
async def list_customers(user=Depends(get_current_user)):
    cs = await db.customers.find({}, {"_id": 0}).sort("last_order_at", -1).to_list(500)
    return cs


# ============ PIX QR ============
def _crc16_ccitt(payload: str) -> str:
    crc = 0xFFFF
    for ch in payload.encode("utf-8"):
        crc ^= ch << 8
        for _ in range(8):
            if crc & 0x8000:
                crc = (crc << 1) ^ 0x1021
            else:
                crc <<= 1
            crc &= 0xFFFF
    return f"{crc:04X}"


def _emv(tag: str, value: str) -> str:
    return f"{tag}{len(value):02d}{value}"


def _build_pix_payload(pix_key: str, merchant_name: str, city: str, amount: float, txid: str) -> str:
    pix_key = pix_key.strip()
    merchant_name = (merchant_name or "Loja")[:25].upper()
    city = (city or "BRASIL")[:15].upper()
    txid = (txid or "***")[:25]

    gui = _emv("00", "br.gov.bcb.pix")
    key = _emv("01", pix_key)
    mai = _emv("26", gui + key)
    payload = (
        _emv("00", "01")
        + mai
        + _emv("52", "0000")
        + _emv("53", "986")
        + (_emv("54", f"{amount:.2f}") if amount > 0 else "")
        + _emv("58", "BR")
        + _emv("59", merchant_name)
        + _emv("60", city)
        + _emv("62", _emv("05", txid))
    )
    payload += "6304"
    crc = _crc16_ccitt(payload)
    return payload + crc


@api_router.post("/pix/qr")
async def pix_qr(req: PixQRRequest):
    settings = await db.settings.find_one({"_id": "default"}, {"_id": 0})
    if not settings or not settings.get("pix_key"):
        raise HTTPException(status_code=400, detail="Pix key not configured")
    txid = uuid.uuid4().hex[:10].upper()
    payload = _build_pix_payload(
        pix_key=settings["pix_key"],
        merchant_name=settings.get("pix_merchant_name", "LOJA"),
        city=settings.get("pix_city", "BRASIL"),
        amount=req.amount,
        txid=txid,
    )
    img = qrcode.make(payload)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    qr_b64 = base64.b64encode(buf.getvalue()).decode("utf-8")
    return {"pix_code": payload, "qr_image": f"data:image/png;base64,{qr_b64}", "txid": txid}


# ============ AI CHAT (Sales Assistant) ============
async def _build_product_context() -> str:
    products = await db.products.find({"active": True}, {"_id": 0}).to_list(200)
    if not products:
        return "Nenhum produto cadastrado ainda."
    lines = []
    for p in products[:80]:
        lines.append(f"- {p['name']} | R$ {p['price']:.2f} | estoque: {p['stock']} | categoria: {p.get('category','Geral')} | {p.get('description','')[:80]}")
    return "\n".join(lines)


@api_router.post("/chat/message")
async def chat_message(req: ChatRequest):
    settings = await db.settings.find_one({"_id": "default"}, {"_id": 0}) or {}
    store_name = settings.get("store_name", "nossa loja")
    whatsapp = settings.get("whatsapp_number", "")
    pix_key = settings.get("pix_key", "")
    card_link = settings.get("card_link", "")
    accept_cash = settings.get("accept_cash", True)

    products_ctx = await _build_product_context()

    payment_lines = []
    if pix_key:
        payment_lines.append(f"- Pix (chave: {pix_key}) — gere o QR no checkout")
    if card_link:
        payment_lines.append(f"- Cartão crédito/débito: {card_link}")
    if accept_cash:
        payment_lines.append("- Dinheiro na entrega")
    payments = "\n".join(payment_lines) if payment_lines else "Consulte formas de pagamento no checkout."

    system_message = f"""Você é o vendedor virtual da {store_name}. Seu objetivo é fechar a venda de forma simpática, direta e útil, em português brasileiro.

CATÁLOGO ATUAL:
{products_ctx}

FORMAS DE PAGAMENTO:
{payments}

WHATSAPP DA LOJA: {whatsapp}

REGRAS:
1. Responda curto e amigável, no estilo WhatsApp (use quebras de linha).
2. Quando o cliente perguntar sobre um produto, informe preço, estoque e ajude a decidir.
3. Se pedir para fechar pedido, oriente: "clique em '+' no produto e depois em 'Finalizar Pedido' para escolher pagamento (Pix, cartão ou dinheiro)".
4. Se quiser falar com humano, ofereça o link wa.me/{whatsapp}.
5. NUNCA invente produtos que não estão no catálogo. Se não tiver, diga e sugira similar.
6. Use no máximo 80 palavras por resposta.
"""

    chat = LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=req.session_id,
        system_message=system_message,
    ).with_model("anthropic", "claude-sonnet-4-5-20250929")

    # SDK keeps memory per-instance only; we keep the system prompt rich (catalog + payments)
    # which is enough context for a sales assistant. History persists in DB for UI replay only.

    try:
        resp = await chat.send_message(UserMessage(text=req.message))
    except Exception as e:
        logger.exception("Chat failed")
        raise HTTPException(status_code=500, detail=f"Chat failed: {e}")

    now = datetime.now(timezone.utc).isoformat()
    await db.chat_history.insert_many([
        {"session_id": req.session_id, "role": "user", "text": req.message, "ts": now},
        {"session_id": req.session_id, "role": "assistant", "text": resp, "ts": now},
    ])
    return {"reply": resp}


@api_router.get("/chat/history/{session_id}")
async def chat_history(session_id: str):
    msgs = await db.chat_history.find({"session_id": session_id}, {"_id": 0}).sort("ts", 1).to_list(100)
    return msgs


# ============ HEALTH ============
@api_router.get("/")
async def root():
    return {"ok": True, "service": "Lojinha API"}


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
