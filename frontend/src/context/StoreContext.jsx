import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import axios from "axios";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const StoreContext = createContext(null);

export function StoreProvider({ children }) {
  const [settings, setSettings] = useState(null);
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState(() => {
    try {
      const v = localStorage.getItem("cart");
      return v ? JSON.parse(v) : [];
    } catch {
      return [];
    }
  });
  const [loading, setLoading] = useState(true);

  const refreshSettings = useCallback(async () => {
    const r = await axios.get(`${API}/settings`);
    setSettings(r.data);
  }, []);

  const refreshProducts = useCallback(async () => {
    const r = await axios.get(`${API}/storefront/products`);
    setProducts(r.data);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        await Promise.all([refreshSettings(), refreshProducts()]);
      } finally {
        setLoading(false);
      }
    })();
  }, [refreshSettings, refreshProducts]);

  useEffect(() => {
    localStorage.setItem("cart", JSON.stringify(cart));
  }, [cart]);

  const addToCart = (product, qty = 1) => {
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.product_id === product.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + qty };
        return next;
      }
      return [...prev, { product_id: product.id, name: product.name, price: product.price, quantity: qty, image_url: product.image_url }];
    });
  };

  const updateQty = (product_id, qty) => {
    setCart((prev) => prev.flatMap((i) => (i.product_id === product_id ? (qty > 0 ? [{ ...i, quantity: qty }] : []) : [i])));
  };

  const removeFromCart = (product_id) => setCart((prev) => prev.filter((i) => i.product_id !== product_id));
  const clearCart = () => setCart([]);

  const total = cart.reduce((s, i) => s + i.price * i.quantity, 0);
  const count = cart.reduce((s, i) => s + i.quantity, 0);

  return (
    <StoreContext.Provider
      value={{ settings, products, cart, total, count, loading, refreshSettings, refreshProducts, addToCart, updateQty, removeFromCart, clearCart, API }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export const useStore = () => useContext(StoreContext);
