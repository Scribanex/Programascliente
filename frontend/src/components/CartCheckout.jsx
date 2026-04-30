import React, { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useStore } from "@/context/StoreContext";
import { Trash2, Plus, Minus, ArrowRight, Copy, CheckCircle2, ExternalLink, Banknote } from "lucide-react";
import axios from "axios";
import { toast } from "sonner";

export default function CartCheckout({ open, onOpenChange }) {
  const { cart, total, updateQty, removeFromCart, clearCart, settings, API } = useStore();
  const [step, setStep] = useState("cart"); // cart -> form -> payment
  const [form, setForm] = useState({ customer_name: "", customer_phone: "", customer_address: "", notes: "" });
  const [payment, setPayment] = useState("pix");
  const [submitting, setSubmitting] = useState(false);
  const [pix, setPix] = useState(null); // {pix_code, qr_image}
  const [orderId, setOrderId] = useState(null);
  const [copied, setCopied] = useState(false);

  const reset = () => {
    setStep("cart");
    setPix(null);
    setOrderId(null);
    setCopied(false);
  };

  const close = () => {
    onOpenChange(false);
    setTimeout(reset, 250);
  };

  const placeOrder = async () => {
    if (!form.customer_name || !form.customer_phone) {
      toast.error("Preencha nome e WhatsApp");
      return;
    }
    setSubmitting(true);
    try {
      const items = cart.map((i) => ({
        product_id: i.product_id,
        name: i.name,
        price: i.price,
        quantity: i.quantity,
      }));
      const r = await axios.post(`${API}/storefront/orders`, {
        ...form,
        items,
        payment_method: payment,
      });
      setOrderId(r.data.id);

      if (payment === "pix" && settings?.pix_key) {
        const q = await axios.post(`${API}/pix/qr`, { amount: total, description: `Pedido ${r.data.id.slice(0, 6)}` });
        setPix(q.data);
      }
      setStep("payment");
      toast.success("Pedido criado!");
    } catch (e) {
      toast.error(e.response?.data?.detail || "Erro ao criar pedido");
    } finally {
      setSubmitting(false);
    }
  };

  const sendWhatsApp = () => {
    const phone = settings?.whatsapp_number?.replace(/\D/g, "") || "";
    const lines = [
      `*Novo Pedido* — ${settings?.store_name || ""}`,
      `Cliente: ${form.customer_name}`,
      `Tel: ${form.customer_phone}`,
      form.customer_address ? `Endereço: ${form.customer_address}` : null,
      "",
      "*Itens:*",
      ...cart.map((i) => `• ${i.quantity}x ${i.name} — R$ ${(i.price * i.quantity).toFixed(2).replace(".", ",")}`),
      "",
      `*Total: R$ ${total.toFixed(2).replace(".", ",")}*`,
      `Pagamento: ${payment === "pix" ? "Pix" : payment === "card" ? "Cartão" : "Dinheiro na entrega"}`,
      orderId ? `\nID: ${orderId.slice(0, 8)}` : "",
    ].filter(Boolean);
    const url = `https://wa.me/${phone}?text=${encodeURIComponent(lines.join("\n"))}`;
    window.open(url, "_blank");
    clearCart();
    close();
  };

  const copyPix = async () => {
    if (!pix?.pix_code) return;
    await navigator.clipboard.writeText(pix.pix_code);
    setCopied(true);
    toast.success("Código Pix copiado!");
  };

  return (
    <Dialog open={open} onOpenChange={(v) => (v ? onOpenChange(v) : close())}>
      <DialogContent className="nb-card max-w-lg p-0 gap-0 border-2 border-zinc-900">
        <DialogHeader className="p-5 border-b-2 border-zinc-900">
          <DialogTitle className="font-heading font-black text-2xl">
            {step === "cart" && "Seu carrinho"}
            {step === "form" && "Seus dados"}
            {step === "payment" && "Pagamento"}
          </DialogTitle>
        </DialogHeader>

        {step === "cart" && (
          <div className="p-5 space-y-3 max-h-[60vh] overflow-y-auto">
            {cart.length === 0 && (
              <div className="text-center py-10 text-zinc-500">Seu carrinho está vazio. Adicione produtos para continuar.</div>
            )}
            {cart.map((i) => (
              <div key={i.product_id} className="nb-border rounded-lg p-3 flex gap-3 items-center bg-white" data-testid={`cart-item-${i.product_id}`}>
                <div className="w-14 h-14 nb-border rounded-md overflow-hidden bg-zinc-100 shrink-0">
                  {i.image_url && <img src={i.image_url} alt={i.name} className="w-full h-full object-cover" />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-sm truncate">{i.name}</div>
                  <div className="text-xs text-zinc-600">R$ {i.price.toFixed(2).replace(".", ",")}</div>
                </div>
                <div className="flex items-center gap-1">
                  <button onClick={() => updateQty(i.product_id, i.quantity - 1)} className="nb-btn bg-white w-7 h-7 rounded-md flex items-center justify-center" data-testid={`decrease-${i.product_id}`}>
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="font-bold w-6 text-center">{i.quantity}</span>
                  <button onClick={() => updateQty(i.product_id, i.quantity + 1)} className="nb-btn bg-white w-7 h-7 rounded-md flex items-center justify-center" data-testid={`increase-${i.product_id}`}>
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
                <button onClick={() => removeFromCart(i.product_id)} className="text-red-500 hover:bg-red-50 p-1.5 rounded-md" data-testid={`remove-${i.product_id}`}>
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        {step === "form" && (
          <div className="p-5 space-y-3">
            <Field label="Nome*" testid="customer-name">
              <Input value={form.customer_name} onChange={(e) => setForm({ ...form, customer_name: e.target.value })} className="nb-input" data-testid="input-customer-name" />
            </Field>
            <Field label="WhatsApp* (com DDD)" testid="customer-phone">
              <Input value={form.customer_phone} onChange={(e) => setForm({ ...form, customer_phone: e.target.value })} placeholder="11999999999" className="nb-input" data-testid="input-customer-phone" />
            </Field>
            <Field label="Endereço (opcional)">
              <Input value={form.customer_address} onChange={(e) => setForm({ ...form, customer_address: e.target.value })} className="nb-input" data-testid="input-customer-address" />
            </Field>
            <Field label="Observações">
              <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} rows={2} className="nb-input" data-testid="input-notes" />
            </Field>
            <div>
              <div className="text-xs uppercase tracking-widest font-bold mb-2">Forma de pagamento</div>
              <div className="grid grid-cols-3 gap-2">
                <PayOpt active={payment === "pix"} onClick={() => setPayment("pix")} disabled={!settings?.pix_key} testid="pay-pix">
                  <div className="font-heading font-black">Pix</div>
                  <div className="text-[10px]">QR Code</div>
                </PayOpt>
                <PayOpt active={payment === "card"} onClick={() => setPayment("card")} disabled={!settings?.card_link} testid="pay-card">
                  <div className="font-heading font-black">Cartão</div>
                  <div className="text-[10px]">Link externo</div>
                </PayOpt>
                <PayOpt active={payment === "cash"} onClick={() => setPayment("cash")} disabled={!settings?.accept_cash} testid="pay-cash">
                  <div className="font-heading font-black">Dinheiro</div>
                  <div className="text-[10px]">Na entrega</div>
                </PayOpt>
              </div>
            </div>
          </div>
        )}

        {step === "payment" && (
          <div className="p-5 space-y-4">
            <div className="text-center">
              <div className="inline-flex items-center gap-2 nb-border bg-emerald-100 text-emerald-900 px-3 py-1 rounded-full text-xs font-bold">
                <CheckCircle2 className="w-4 h-4" /> Pedido criado
              </div>
            </div>
            {payment === "pix" && pix && (
              <div className="space-y-3 text-center">
                <img src={pix.qr_image} alt="QR Code Pix" className="w-56 h-56 mx-auto nb-border rounded-md bg-white" data-testid="pix-qr-image" />
                <button onClick={copyPix} className="nb-btn bg-yellow-300 rounded-md px-4 py-2 inline-flex items-center gap-2" data-testid="copy-pix-button">
                  <Copy className="w-4 h-4" />
                  {copied ? "Copiado!" : "Copiar código Pix"}
                </button>
                <p className="text-xs text-zinc-600">Abra o seu app do banco, escolha Pix → Copia e Cola.</p>
              </div>
            )}
            {payment === "card" && settings?.card_link && (
              <a href={settings.card_link} target="_blank" rel="noreferrer" className="nb-btn bg-emerald-500 text-white rounded-md w-full py-3 inline-flex items-center justify-center gap-2 font-bold" data-testid="card-link-button">
                <ExternalLink className="w-4 h-4" /> Pagar com cartão
              </a>
            )}
            {payment === "cash" && (
              <div className="text-center nb-border bg-yellow-50 rounded-md p-4">
                <Banknote className="w-8 h-8 mx-auto mb-2" />
                <div className="font-bold">Pagamento em dinheiro na entrega</div>
                <div className="text-sm text-zinc-600">Combine os detalhes com a loja pelo WhatsApp.</div>
              </div>
            )}
            <button onClick={sendWhatsApp} className="nb-btn bg-[#25D366] text-white rounded-md w-full py-3 font-bold inline-flex items-center justify-center gap-2" data-testid="confirm-whatsapp-button">
              Confirmar no WhatsApp <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="border-t-2 border-zinc-900 p-4 bg-yellow-50 flex items-center gap-3">
          <div className="flex-1">
            <div className="text-[10px] uppercase tracking-widest font-bold text-zinc-600">Total</div>
            <div className="font-heading font-black text-2xl">R$ {total.toFixed(2).replace(".", ",")}</div>
          </div>
          {step === "cart" && (
            <Button disabled={cart.length === 0} onClick={() => setStep("form")} className="nb-btn bg-emerald-500 text-white rounded-md h-11 px-5 font-bold" data-testid="goto-form-button">
              Continuar <ArrowRight className="w-4 h-4 ml-1" />
            </Button>
          )}
          {step === "form" && (
            <Button disabled={submitting} onClick={placeOrder} className="nb-btn bg-emerald-500 text-white rounded-md h-11 px-5 font-bold" data-testid="place-order-button">
              {submitting ? "Enviando..." : "Finalizar Pedido"}
            </Button>
          )}
          {step === "payment" && (
            <Button onClick={close} className="nb-btn bg-white text-zinc-900 rounded-md h-11 px-5 font-bold" data-testid="close-checkout-button">
              Fechar
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, children }) {
  return (
    <label className="block">
      <div className="text-xs uppercase tracking-widest font-bold mb-1">{label}</div>
      {children}
    </label>
  );
}

function PayOpt({ active, onClick, children, disabled, testid }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      data-testid={testid}
      className={`nb-border rounded-md p-2 text-center transition-colors ${
        active ? "bg-emerald-500 text-white" : "bg-white"
      } ${disabled ? "opacity-40 cursor-not-allowed" : "hover:-translate-y-0.5"}`}
    >
      {children}
    </button>
  );
}
