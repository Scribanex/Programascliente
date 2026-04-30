import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, LogIn } from "lucide-react";
import axios from "axios";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function AdminLogin() {
  const nav = useNavigate();
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    if (window.location.hash?.includes("session_id=")) {
      setChecking(false);
      return;
    }
    (async () => {
      try {
        await axios.get(`${API}/auth/me`, { withCredentials: true });
        nav("/admin", { replace: true });
      } catch {
        // not authenticated
      } finally {
        setChecking(false);
      }
    })();
  }, [nav]);

  const handleGoogle = () => {
    // REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
    const redirectUrl = window.location.origin + "/admin";
    window.location.href = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
  };

  if (checking) return <div className="p-12 text-center">Carregando...</div>;

  return (
    <div className="min-h-screen bg-[#FFFDF7] grain flex items-center justify-center px-4">
      <div className="nb-card p-8 max-w-md w-full">
        <Link to="/" className="inline-flex items-center gap-1 text-sm font-bold mb-6 hover:underline" data-testid="back-store">
          <ArrowLeft className="w-4 h-4" /> Voltar à loja
        </Link>
        <h1 className="font-heading font-black text-3xl mb-2">Área do Lojista</h1>
        <p className="text-zinc-600 mb-6 text-sm">Entre com sua conta Google para gerenciar produtos, pedidos e clientes.</p>
        <button
          onClick={handleGoogle}
          data-testid="google-login-button"
          className="nb-btn bg-white rounded-md w-full py-3 font-bold inline-flex items-center justify-center gap-3"
        >
          <svg width="18" height="18" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3c-1.7 4.7-6.2 8-11.3 8-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34.5 6.1 29.5 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.3-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.1l6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34.5 6.1 29.5 4 24 4 16.3 4 9.7 8.3 6.3 14.1z"/><path fill="#4CAF50" d="M24 44c5.4 0 10.3-2.1 14-5.4l-6.5-5.5C29.5 34.6 26.9 36 24 36c-5.1 0-9.5-3.3-11.2-7.9l-6.6 5.1C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.3-2.3 4.2-4.2 5.6l6.5 5.5c-.5.4 7-5.1 7-15.1 0-1.3-.1-2.3-.4-3.5z"/></svg>
          Entrar com Google
        </button>
        <div className="text-xs text-zinc-500 mt-4 text-center">Apenas o lojista precisa fazer login. Clientes compram sem conta.</div>
      </div>
    </div>
  );
}
