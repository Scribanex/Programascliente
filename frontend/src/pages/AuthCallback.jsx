import React, { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function AuthCallback() {
  const nav = useNavigate();
  const processed = useRef(false);

  useEffect(() => {
    if (processed.current) return;
    processed.current = true;
    const hash = window.location.hash || "";
    const m = hash.match(/session_id=([^&]+)/);
    const session_id = m ? m[1] : null;
    if (!session_id) {
      nav("/admin/login", { replace: true });
      return;
    }
    (async () => {
      try {
        await axios.post(`${API}/auth/session`, { session_id }, { withCredentials: true });
        // clean hash and go to dashboard
        window.history.replaceState({}, "", window.location.pathname);
        nav("/admin", { replace: true });
      } catch {
        nav("/admin/login", { replace: true });
      }
    })();
  }, [nav]);

  return <div className="p-12 text-center">Entrando...</div>;
}
