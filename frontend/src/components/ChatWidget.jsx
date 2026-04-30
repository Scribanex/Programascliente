import React, { useEffect, useRef, useState } from "react";
import { MessageCircle, Send, X, Bot } from "lucide-react";
import axios from "axios";
import { useStore } from "@/context/StoreContext";

function getSessionId() {
  let id = localStorage.getItem("chat_session");
  if (!id) {
    id = `web_${Math.random().toString(36).slice(2, 12)}`;
    localStorage.setItem("chat_session", id);
  }
  return id;
}

export default function ChatWidget() {
  const { API, settings } = useStore();
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const sessionId = useRef(getSessionId());
  const scrollRef = useRef(null);

  useEffect(() => {
    if (open && msgs.length === 0) {
      setMsgs([
        {
          role: "assistant",
          text: `Oi! 👋 Sou o assistente da ${settings?.store_name || "loja"}.\nPosso te ajudar a escolher produtos, falar de preço, estoque e formas de pagamento. O que você procura hoje?`,
        },
      ]);
    }
  }, [open, msgs.length, settings]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [msgs, open]);

  const send = async () => {
    const text = input.trim();
    if (!text || sending) return;
    setInput("");
    setMsgs((m) => [...m, { role: "user", text }]);
    setSending(true);
    try {
      const r = await axios.post(`${API}/chat/message`, { session_id: sessionId.current, message: text });
      setMsgs((m) => [...m, { role: "assistant", text: r.data.reply }]);
    } catch {
      setMsgs((m) => [...m, { role: "assistant", text: "Desculpe, tive um probleminha. Tenta de novo?" }]);
    } finally {
      setSending(false);
    }
  };

  const onKey = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  return (
    <>
      {!open && (
        <button
          data-testid="open-chat-widget"
          onClick={() => setOpen(true)}
          className="fixed bottom-6 right-6 z-50 nb-btn rounded-full bg-emerald-500 text-white p-4 flex items-center gap-2"
          aria-label="Abrir chat"
        >
          <MessageCircle className="w-6 h-6" strokeWidth={2.5} />
          <span className="hidden sm:inline font-bold pr-1">Falar com a loja</span>
        </button>
      )}

      {open && (
        <div
          data-testid="chat-widget"
          className="fixed bottom-4 right-4 left-4 sm:left-auto sm:bottom-6 sm:right-6 sm:w-[380px] z-50 nb-card flex flex-col overflow-hidden"
          style={{ height: "min(560px, 80vh)" }}
        >
          <div className="bg-emerald-500 text-white p-3 flex items-center gap-2 border-b-2 border-zinc-900">
            <div className="w-9 h-9 rounded-full bg-white text-emerald-600 nb-border flex items-center justify-center">
              <Bot className="w-5 h-5" strokeWidth={2.5} />
            </div>
            <div className="flex-1">
              <div className="font-heading font-bold leading-tight">Assistente {settings?.store_name || ""}</div>
              <div className="text-xs opacity-90">Responde na hora</div>
            </div>
            <button
              data-testid="close-chat-widget"
              onClick={() => setOpen(false)}
              className="rounded-md hover:bg-emerald-600 p-1"
              aria-label="Fechar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div ref={scrollRef} className="flex-1 overflow-y-auto p-3 bg-[#FFFDF7] no-scrollbar space-y-3">
            {msgs.map((m, i) => (
              <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[80%] px-3 py-2 rounded-lg nb-border whitespace-pre-wrap text-sm leading-snug ${
                    m.role === "user" ? "bg-yellow-300 text-zinc-900" : "bg-white"
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}
            {sending && (
              <div className="flex justify-start">
                <div className="px-3 py-2 rounded-lg nb-border bg-white text-sm">digitando...</div>
              </div>
            )}
          </div>

          <div className="p-2 border-t-2 border-zinc-900 bg-white flex gap-2">
            <input
              data-testid="chat-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKey}
              placeholder="Digite sua mensagem..."
              className="flex-1 nb-input px-3 py-2 text-sm"
            />
            <button
              data-testid="chat-send-button"
              onClick={send}
              disabled={sending || !input.trim()}
              className="nb-btn bg-emerald-500 text-white rounded-md px-3 disabled:opacity-50"
              aria-label="Enviar"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
