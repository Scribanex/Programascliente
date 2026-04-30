import React from "react";
import { Plus, Package } from "lucide-react";
import { Link } from "react-router-dom";
import { useStore } from "@/context/StoreContext";
import { toast } from "sonner";

const placeholder = "https://images.unsplash.com/photo-1555529669-e69e7aa0ba9a?w=600&q=70";

export default function ProductCard({ product }) {
  const { addToCart } = useStore();
  const out = (product.stock ?? 0) <= 0;

  const handleAdd = (e) => {
    e.preventDefault();
    if (out) return;
    addToCart(product, 1);
    toast.success(`${product.name} adicionado!`);
  };

  return (
    <Link
      to={`/produto/${product.id}`}
      data-testid={`product-card-${product.id}`}
      className="group nb-card flex flex-col overflow-hidden hover:-translate-y-1 hover:shadow-[6px_6px_0px_0px_#18181B] transition-transform"
    >
      <div className="aspect-square bg-zinc-100 border-b-2 border-zinc-900 overflow-hidden relative">
        <img
          src={product.image_url || placeholder}
          alt={product.name}
          loading="lazy"
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
        />
        {out && (
          <div className="absolute top-2 left-2 nb-border bg-red-500 text-white text-xs font-bold px-2 py-0.5 rounded-full">
            Esgotado
          </div>
        )}
        <div className="absolute top-2 right-2 nb-border bg-yellow-300 text-zinc-900 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full">
          {product.category || "Geral"}
        </div>
      </div>
      <div className="p-3 sm:p-4 flex-1 flex flex-col gap-2">
        <h3 className="font-heading font-bold text-base sm:text-lg leading-tight line-clamp-2">{product.name}</h3>
        <div className="flex items-center text-xs text-zinc-500 gap-1">
          <Package className="w-3 h-3" />
          {product.stock} em estoque
        </div>
        <div className="flex items-end justify-between gap-2 mt-auto pt-2">
          <div>
            <div className="text-[10px] uppercase tracking-widest text-zinc-500 font-bold">Preço</div>
            <div className="font-heading font-black text-xl sm:text-2xl">
              R$ {product.price.toFixed(2).replace(".", ",")}
            </div>
          </div>
          <button
            data-testid={`add-to-cart-${product.id}`}
            onClick={handleAdd}
            disabled={out}
            className="nb-btn bg-emerald-500 text-white rounded-md w-10 h-10 flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed"
            aria-label="Adicionar ao carrinho"
          >
            <Plus className="w-5 h-5" strokeWidth={3} />
          </button>
        </div>
      </div>
    </Link>
  );
}
