import React, { useMemo, useState } from "react";
import Navbar from "@/components/Navbar";
import ProductCard from "@/components/ProductCard";
import ChatWidget from "@/components/ChatWidget";
import CartCheckout from "@/components/CartCheckout";
import { useStore } from "@/context/StoreContext";
import { Sparkles, Zap, Shield, Phone } from "lucide-react";

const HERO_IMG = "https://images.unsplash.com/photo-1766072993580-76fce45ce1eb";

export default function Storefront() {
  const { products, settings, loading } = useStore();
  const [search, setSearch] = useState("");
  const [cat, setCat] = useState("all");
  const [cartOpen, setCartOpen] = useState(false);

  const categories = useMemo(() => {
    const set = new Set(products.map((p) => p.category || "Geral"));
    return ["all", ...Array.from(set)];
  }, [products]);

  const filtered = useMemo(() => {
    return products.filter((p) => {
      const okSearch = !search || p.name.toLowerCase().includes(search.toLowerCase());
      const okCat = cat === "all" || (p.category || "Geral") === cat;
      return okSearch && okCat;
    });
  }, [products, search, cat]);

  const wa = settings?.whatsapp_number?.replace(/\D/g, "") || "";

  return (
    <div className="min-h-screen bg-[#FFFDF7] grain">
      <Navbar search={search} setSearch={setSearch} onCartClick={() => setCartOpen(true)} />

      {/* HERO */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 sm:pt-12">
        <div className="grid lg:grid-cols-2 gap-6 items-center">
          <div>
            <div className="inline-flex items-center gap-2 nb-border bg-yellow-300 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider mb-4">
              <Sparkles className="w-3 h-3" /> Loja do bairro
            </div>
            <h1 className="font-heading font-black text-4xl sm:text-5xl lg:text-6xl leading-[0.95] tracking-tight">
              {settings?.store_name || "Sua Loja"}
              <br />
              <span className="bg-emerald-500 text-white px-3 nb-border inline-block mt-2">
                em 1 clique.
              </span>
            </h1>
            <p className="mt-5 text-base sm:text-lg text-zinc-700 max-w-md leading-relaxed">
              {settings?.store_tagline || "A loja do bairro, na palma da sua mão. Compra rápida, pagamento fácil, entrega na hora."}
            </p>
            <div className="flex flex-wrap items-center gap-3 mt-6">
              <a href="#produtos" className="nb-btn bg-emerald-500 text-white rounded-md px-5 py-3 font-bold" data-testid="hero-cta-products">
                Ver produtos
              </a>
              {wa && (
                <a
                  href={`https://wa.me/${wa}?text=${encodeURIComponent("Olá! Quero saber mais sobre os produtos.")}`}
                  target="_blank"
                  rel="noreferrer"
                  className="nb-btn bg-white rounded-md px-5 py-3 font-bold inline-flex items-center gap-2"
                  data-testid="hero-cta-whatsapp"
                >
                  <Phone className="w-4 h-4" /> Falar no Zap
                </a>
              )}
            </div>
            <div className="grid grid-cols-3 gap-3 mt-8 max-w-md">
              <Trust icon={<Zap className="w-4 h-4" />} title="Rápido" desc="Compra em 1 clique" />
              <Trust icon={<Shield className="w-4 h-4" />} title="Seguro" desc="Pix, cartão ou dinheiro" />
              <Trust icon={<Phone className="w-4 h-4" />} title="Próximo" desc="WhatsApp direto" />
            </div>
          </div>

          <div className="relative hidden lg:block">
            <img src={HERO_IMG} alt="Lojinha" className="w-full aspect-[4/5] object-cover nb-border rounded-2xl nb-shadow-lg" />
            <div className="absolute -bottom-4 -left-4 nb-card bg-yellow-300 px-4 py-3 rotate-[-3deg]">
              <div className="text-xs font-bold uppercase tracking-wider">Atendimento</div>
              <div className="font-heading font-black text-2xl">na hora</div>
            </div>
          </div>
        </div>
      </section>

      {/* CATEGORIES */}
      <section id="produtos" className="max-w-6xl mx-auto px-4 sm:px-6 mt-12 sm:mt-16">
        <div className="flex items-end justify-between gap-3 mb-5">
          <h2 className="font-heading font-black text-2xl sm:text-3xl">Catálogo</h2>
          <span className="text-sm text-zinc-500">{filtered.length} item(ns)</span>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-3 no-scrollbar mb-5">
          {categories.map((c) => (
            <button
              key={c}
              onClick={() => setCat(c)}
              data-testid={`category-${c}`}
              className={`nb-border rounded-full px-4 py-1.5 text-sm font-bold whitespace-nowrap transition-colors ${
                cat === c ? "bg-zinc-900 text-white" : "bg-white"
              }`}
            >
              {c === "all" ? "Tudo" : c}
            </button>
          ))}
        </div>

        {loading && <div className="py-12 text-center text-zinc-500">Carregando...</div>}
        {!loading && filtered.length === 0 && (
          <div className="py-16 text-center nb-card">
            <div className="font-heading font-black text-2xl mb-2">Em breve</div>
            <div className="text-zinc-600 text-sm">A loja ainda não cadastrou produtos. Volte logo!</div>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
          {filtered.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      </section>

      <footer className="max-w-6xl mx-auto px-4 sm:px-6 py-12 mt-16 text-center text-sm text-zinc-500">
        <div className="font-heading font-bold">{settings?.store_name || "Minha Loja"}</div>
        <div>Feito com carinho. Entrega rápida no seu bairro.</div>
      </footer>

      <ChatWidget />
      <CartCheckout open={cartOpen} onOpenChange={setCartOpen} />
    </div>
  );
}

function Trust({ icon, title, desc }) {
  return (
    <div className="nb-card p-3 text-center">
      <div className="flex justify-center mb-1">{icon}</div>
      <div className="font-heading font-bold text-sm">{title}</div>
      <div className="text-[11px] text-zinc-500 leading-tight">{desc}</div>
    </div>
  );
}
