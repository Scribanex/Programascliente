"""Backend integration tests for Lojinha API."""
import os
import io
import re
import base64
import uuid
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
if not BASE_URL:
    # Fallback to frontend/.env
    with open("/app/frontend/.env") as f:
        for line in f:
            if line.startswith("REACT_APP_BACKEND_URL="):
                BASE_URL = line.split("=", 1)[1].strip().strip('"').rstrip("/")

API = f"{BASE_URL}/api"
ADMIN_TOKEN = "admin-token-1"
AUTH_HEADERS = {"Authorization": f"Bearer {ADMIN_TOKEN}"}


@pytest.fixture(scope="session")
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


# ============ HEALTH ============
def test_health(session):
    r = session.get(f"{API}/")
    assert r.status_code == 200, r.text
    data = r.json()
    assert data.get("ok") is True
    assert "service" in data


# ============ AUTH ============
def test_auth_me_no_token():
    r = requests.get(f"{API}/auth/me")
    assert r.status_code == 401


def test_auth_me_with_token():
    r = requests.get(f"{API}/auth/me", headers=AUTH_HEADERS)
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["user_id"] == "admin-test-1"
    assert data["email"] == "admin@test.com"
    assert "_id" not in data


def test_auth_logout_then_reseed():
    # Use a temporary session so we don't break other tests
    # Insert temp session via mongosh
    import subprocess
    tmp_token = f"tmp-token-{uuid.uuid4().hex[:8]}"
    cmd = (
        f"use('test_database'); db.user_sessions.insertOne({{user_id:'admin-test-1',"
        f"session_token:'{tmp_token}',expires_at:new Date(Date.now()+86400000).toISOString(),"
        f"created_at:new Date().toISOString()}});"
    )
    subprocess.run(["mongosh", "--quiet", "--eval", cmd], check=True, capture_output=True)

    # Logout via cookie
    r = requests.post(f"{API}/auth/logout", cookies={"session_token": tmp_token})
    assert r.status_code == 200
    assert r.json().get("ok") is True

    # Verify session deleted - now /auth/me should fail with that token
    r2 = requests.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {tmp_token}"})
    assert r2.status_code == 401


# ============ SETTINGS ============
def test_get_settings_defaults():
    r = requests.get(f"{API}/settings")
    assert r.status_code == 200
    data = r.json()
    # Already configured per test_credentials.md
    assert data["pix_key"] == "loja@pix.com"
    assert data["whatsapp_number"] == "5511987654321"


def test_put_settings_requires_auth():
    r = requests.put(f"{API}/settings", json={})
    assert r.status_code in (401, 422)


def test_put_settings_persists():
    # Read current
    cur = requests.get(f"{API}/settings").json()
    cur.pop("_id", None)
    new_tag = f"Test tagline {uuid.uuid4().hex[:6]}"
    payload = {**cur, "store_tagline": new_tag}
    r = requests.put(f"{API}/settings", json=payload, headers=AUTH_HEADERS)
    assert r.status_code == 200, r.text
    assert r.json()["store_tagline"] == new_tag
    # Verify persistence
    r2 = requests.get(f"{API}/settings").json()
    assert r2["store_tagline"] == new_tag
    # Restore
    requests.put(f"{API}/settings", json=cur, headers=AUTH_HEADERS)


# ============ PRODUCTS ============
class TestProducts:
    created_id = None

    def test_list_products_requires_auth(self):
        r = requests.get(f"{API}/products")
        assert r.status_code == 401

    def test_create_product(self):
        payload = {"name": "TEST_Produto", "description": "desc", "price": 9.99,
                   "stock": 5, "category": "TEST", "active": True}
        r = requests.post(f"{API}/products", json=payload, headers=AUTH_HEADERS)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["name"] == "TEST_Produto"
        assert data["price"] == 9.99
        assert data["stock"] == 5
        assert "id" in data
        assert "_id" not in data
        TestProducts.created_id = data["id"]

    def test_list_products_authed(self):
        r = requests.get(f"{API}/products", headers=AUTH_HEADERS)
        assert r.status_code == 200
        assert any(p["id"] == TestProducts.created_id for p in r.json())

    def test_storefront_lists_only_active(self):
        r = requests.get(f"{API}/storefront/products")
        assert r.status_code == 200
        items = r.json()
        assert all(p.get("active") for p in items)
        assert any(p["id"] == TestProducts.created_id for p in items)

    def test_storefront_get_by_id(self):
        r = requests.get(f"{API}/storefront/products/{TestProducts.created_id}")
        assert r.status_code == 200
        assert r.json()["id"] == TestProducts.created_id

    def test_update_product(self):
        r = requests.put(f"{API}/products/{TestProducts.created_id}",
                         json={"price": 12.50, "stock": 10}, headers=AUTH_HEADERS)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["price"] == 12.50
        assert d["stock"] == 10

    def test_inactive_hidden_from_storefront(self):
        requests.put(f"{API}/products/{TestProducts.created_id}",
                     json={"active": False}, headers=AUTH_HEADERS)
        r = requests.get(f"{API}/storefront/products/{TestProducts.created_id}")
        assert r.status_code == 404

    def test_delete_product(self):
        r = requests.delete(f"{API}/products/{TestProducts.created_id}", headers=AUTH_HEADERS)
        assert r.status_code == 200
        # Verify gone
        r2 = requests.get(f"{API}/storefront/products/{TestProducts.created_id}")
        assert r2.status_code == 404


# ============ ORDERS ============
class TestOrders:
    order_id = None
    product_id = None
    initial_stock = None

    def test_create_order_decrements_stock_and_upserts_customer(self):
        # Pick a real product
        prods = requests.get(f"{API}/storefront/products").json()
        assert prods, "No products available"
        prod = prods[0]
        TestOrders.product_id = prod["id"]
        TestOrders.initial_stock = prod["stock"]

        phone = f"55119{uuid.uuid4().int % 100000000:08d}"
        payload = {
            "customer_name": "TEST_Cliente",
            "customer_phone": phone,
            "customer_address": "Rua Teste, 1",
            "items": [{"product_id": prod["id"], "name": prod["name"],
                       "price": prod["price"], "quantity": 2}],
            "payment_method": "pix",
            "notes": "teste",
        }
        r = requests.post(f"{API}/storefront/orders", json=payload)
        assert r.status_code == 200, r.text
        d = r.json()
        assert "id" in d
        assert d["total"] == round(prod["price"] * 2, 2)
        TestOrders.order_id = d["id"]

        # Stock decremented
        p2 = requests.get(f"{API}/storefront/products/{prod['id']}").json()
        assert p2["stock"] == TestOrders.initial_stock - 2

        # Customer upserted
        cs = requests.get(f"{API}/customers", headers=AUTH_HEADERS).json()
        assert any(c["phone"] == phone for c in cs)

    def test_orders_list_requires_auth(self):
        assert requests.get(f"{API}/orders").status_code == 401

    def test_orders_list_contains_order(self):
        r = requests.get(f"{API}/orders", headers=AUTH_HEADERS)
        assert r.status_code == 200
        assert any(o["id"] == TestOrders.order_id for o in r.json())

    def test_update_order_status(self):
        r = requests.put(f"{API}/orders/{TestOrders.order_id}/status",
                         json={"status": "paid"}, headers=AUTH_HEADERS)
        assert r.status_code == 200
        # Verify
        orders = requests.get(f"{API}/orders", headers=AUTH_HEADERS).json()
        o = next(o for o in orders if o["id"] == TestOrders.order_id)
        assert o["status"] == "paid"

    def test_update_order_invalid_status(self):
        r = requests.put(f"{API}/orders/{TestOrders.order_id}/status",
                         json={"status": "weird"}, headers=AUTH_HEADERS)
        assert r.status_code == 400


# ============ CUSTOMERS ============
def test_customers_requires_auth():
    assert requests.get(f"{API}/customers").status_code == 401


def test_customers_list_authed():
    r = requests.get(f"{API}/customers", headers=AUTH_HEADERS)
    assert r.status_code == 200
    assert isinstance(r.json(), list)


# ============ PIX QR ============
def test_pix_qr_generation():
    r = requests.post(f"{API}/pix/qr", json={"amount": 12.34, "description": "Pedido teste"})
    assert r.status_code == 200, r.text
    d = r.json()
    assert "pix_code" in d
    assert "qr_image" in d
    assert "txid" in d

    code = d["pix_code"]
    assert "br.gov.bcb.pix" in code
    assert "loja@pix.com" in code
    # Last 4 chars are CRC hex uppercase
    assert re.match(r"^[0-9A-F]{4}$", code[-4:]), f"CRC bad: {code[-4:]}"
    # Verify is PNG data URL
    assert d["qr_image"].startswith("data:image/png;base64,")
    png_bytes = base64.b64decode(d["qr_image"].split(",", 1)[1])
    assert png_bytes[:8] == b"\x89PNG\r\n\x1a\n"


# ============ CHAT (Claude Sonnet 4.5) ============
def test_chat_message_and_history():
    sid = f"test-sess-{uuid.uuid4().hex[:8]}"
    r = requests.post(f"{API}/chat/message",
                      json={"session_id": sid, "message": "Oi, tem cafe?"},
                      timeout=60)
    assert r.status_code == 200, r.text
    reply = r.json().get("reply", "")
    assert isinstance(reply, str) and len(reply) > 0

    h = requests.get(f"{API}/chat/history/{sid}")
    assert h.status_code == 200
    msgs = h.json()
    assert len(msgs) >= 2
    assert msgs[0]["role"] == "user"
    assert any(m["role"] == "assistant" for m in msgs)


# ============ IMAGE UPLOAD ============
def test_upload_image_requires_auth():
    files = {"file": ("a.png", b"\x89PNG\r\n\x1a\n", "image/png")}
    r = requests.post(f"{API}/products/upload-image", files=files)
    assert r.status_code == 401


def test_upload_image_authed():
    # Minimal valid PNG (1x1)
    png = base64.b64decode(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg=="
    )
    files = {"file": ("a.png", png, "image/png")}
    r = requests.post(f"{API}/products/upload-image", files=files,
                      headers={"Authorization": f"Bearer {ADMIN_TOKEN}"})
    assert r.status_code == 200, r.text
    url = r.json()["image_url"]
    assert url.startswith("data:image/png;base64,")


def test_upload_image_rejects_non_image():
    files = {"file": ("a.txt", b"hello", "text/plain")}
    r = requests.post(f"{API}/products/upload-image", files=files,
                      headers={"Authorization": f"Bearer {ADMIN_TOKEN}"})
    assert r.status_code == 400


# ============ IMAGE GEN (Nano Banana) ============
def test_generate_image_requires_auth():
    r = requests.post(f"{API}/products/generate-image", json={"prompt": "cafe"})
    assert r.status_code == 401


@pytest.mark.timeout(120)
def test_generate_image_authed():
    r = requests.post(f"{API}/products/generate-image",
                      json={"prompt": "pacote de cafe especial 250g"},
                      headers=AUTH_HEADERS, timeout=120)
    # AI may occasionally fail - mark as known if 500
    if r.status_code != 200:
        pytest.fail(f"Image generation returned {r.status_code}: {r.text[:300]}")
    url = r.json().get("image_url", "")
    assert url.startswith("data:image/")
    assert ";base64," in url
