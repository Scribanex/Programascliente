import React from "react";
import { Link } from "react-router-dom";
import { ShoppingBag, Lock, Search } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { Input } from "@/components/ui/input";

export default function Navbar({ search, setSearch, onCartClick }) {
  const { settings, count } = useStore();
  return (
    <header className="sticky top-0 z-40 bg-[#FFFDF7]/95 backdrop-blur border-b-2 border-zinc-900">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center gap-3">
        <Link to="/" data-testid="nav-logo" className="flex items-center gap-2 shrink-0">
          <div className="w-9 h-9 rounded-lg bg-emerald-500 nb-border flex items-center justify-center font-black text-white text-lg">
            {(settings?.store_name || "L").charAt(0).toUpperCase()}
          </div>
          <span className="font-heading font-black text-lg sm:text-xl truncate max-w-[140px] sm:max-w-none">
            {settings?.store_name || "Minha Loja"}
          </span>
        </Link>

        {setSearch && (
          <div className="flex-1 hidden sm:block">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
              <Input
                data-testid="search-input"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar produtos..."
                className="nb-input pl-9 h-10 rounded-md focus-visible:ring-0"
              />
            </div>
          </div>
        )}

        <button
          data-testid="open-cart-button"
          onClick={onCartClick}
          className="nb-btn bg-yellow-300 rounded-md px-3 py-2 flex items-center gap-2 ml-auto"
        >
          <ShoppingBag className="w-4 h-4" />
          <span className="font-bold text-sm">{count}</span>
        </button>

        <Link
          to="/admin"
          data-testid="admin-link"
          className="hidden sm:inline-flex nb-btn bg-white rounded-md px-3 py-2 items-center gap-2"
          title="Área do lojista"
        >
          <Lock className="w-4 h-4" />
          <span className="font-bold text-sm">Admin</span>
        </Link>
      </div>
      {setSearch && (
        <div className="sm:hidden px-4 pb-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
            <Input
              data-testid="search-input-mobile"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar produtos..."
              className="nb-input pl-9 h-10 rounded-md focus-visible:ring-0"
            />
          </div>
        </div>
      )}
    </header>
  );
}
