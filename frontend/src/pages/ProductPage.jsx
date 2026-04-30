import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import axios from "axios";
import Navbar from "@/components/Navbar";
import ChatWidget from "@/components/ChatWidget";
import CartCheckout from "@/components/CartCheckout";
import { useStore } from "@/context/StoreContext";
import { ArrowLeft, Plus, Minus, ShoppingBag, MessageCircle, Package } from "lucide-react";
import { toast } from "sonner";

export default function ProductPage() {
  const { id } = useParams();
  const { API, addToCart, settings } = useStore();
  const [product, setProduct] = useState(null);
  const [qty, setQty] = useState(1);
  const [loading, setLoading] = useState(true);
  const [cartOpen, setCartOpen] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const r = await axios.get(`${API}/storefront/products/${id}`);
        setProduct(r.data);
      } catch {
        setProduct(null);
      } finally {
        setLoading(false);
      }
    })();
  }, [API, id]);

  if (loading) return <div className="p-12 text-center">Carregando...</div>;
  if (!product)
    return (
      <div className="p-12 text-center">
        <p className="mb-4">Produto não encontrado.</p>
        <Link to="/" className="nb-btn bg-yellow-300 rounded-md px-4 py-2 inline-block">Voltar</Link>
      </div>
    );

  const out = (product.stock ?? 0) <= 0;
  const wa = settings?.whatsapp_number?.replace(/\D/g, "") || "";
  const msg = `Olá! Tenho interesse no produto: *${product.name}* (R$ ${product.price.toFixed(2).replace(".", ",")})`;
  const waLink = wa ? `https://wa.me/${wa}?text=${encodeURIComponent(msg)}` : "#";

  const handleAdd = () => {
    addToCart(product, qty);
    toast.success(`${qty}x ${product.name} no carrinho!`);
    setCartOpen(true);
  };

  return (
    <div className="min-h-screen bg-[#FFFDF7] grain">
      <Navbar onCartClick={() => setCartOpen(true)} />

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6">
        <Link to="/" className="inline-flex items-center gap-1 text-sm font-bold mb-4 hover:underline" data-testid="back-link">
          <ArrowLeft className="w-4 h-4" /> Voltar
        </Link>

        <div className="grid lg:grid-cols-2 gap-6">
          <div className="nb-card p-2">
            <div className="aspect-square bg-zinc-100 rounded-md overflow-hidden">
              <img src={product.image_url} alt={product.name} className="w-full h-full object-cover" />
            </div>
          </div>

          <div className="space-y-4">
            <div className="inline-flex nb-border bg-yellow-300 px-2 py-0.5 rounded-full text-[10px] uppercase tracking-widest font-bold">
              {product.category || "Geral"}
            </div>
            <h1 className="font-heading font-black text-3xl sm:text-4xl lg:text-5xl leading-tight">{product.name}</h1>
            <div className="flex items-center gap-2 text-sm text-zinc-600">
              <Package className="w-4 h-4" /> {product.stock} em estoque
            </div>
            <div className="font-heading font-black text-4xl">R$ {product.price.toFixed(2).replace(".", ",")}</div>
            {product.description && <p className="text-zinc-700 leading-relaxed">{product.description}</p>}

            {!out && (
              <div className="flex items-center gap-3">
                <span className="text-xs uppercase tracking-widest font-bold">Quantidade</span>
                <div className="flex items-center gap-1">
                  <button onClick={() => setQty(Math.max(1, qty - 1))} className="nb-btn bg-white w-9 h-9 rounded-md flex items-center justify-center" data-testid="qty-minus">
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="font-bold w-10 text-center text-lg" data-testid="qty-value">{qty}</span>
                  <button onClick={() => setQty(Math.min(product.stock, qty + 1))} className="nb-btn bg-white w-9 h-9 rounded-md flex items-center justify-center" data-testid="qty-plus">
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-3 pt-2">
              <button
                disabled={out}
                onClick={handleAdd}
                className="nb-btn bg-emerald-500 text-white rounded-md py-3 font-bold inline-flex items-center justify-center gap-2 disabled:opacity-40"
                data-testid="add-to-cart-detail"
              >
                <ShoppingBag className="w-4 h-4" />
                {out ? "Esgotado" : "Adicionar ao carrinho"}
              </button>
              {wa && (
                <a
                  href={waLink}
                  target="_blank"
                  rel="noreferrer"
                  className="nb-btn bg-[#25D366] text-white rounded-md py-3 font-bold inline-flex items-center justify-center gap-2"
                  data-testid="whatsapp-buy"
                >
                  <MessageCircle className="w-4 h-4" />
                  Comprar no WhatsApp
                </a>
              )}
            </div>
          </div>
        </div>
      </div>

      <ChatWidget />
      <CartCheckout open={cartOpen} onOpenChange={setCartOpen} />
    </div>
  );
}
