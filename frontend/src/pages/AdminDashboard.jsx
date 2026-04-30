import React, { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { useStore } from "@/context/StoreContext";
import { LogOut, Plus, Pencil, Trash2, Sparkles, Upload, Save, Package, Users, Receipt, Settings as Cog } from "lucide-react";
import { toast } from "sonner";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function AdminDashboard() {
  const nav = useNavigate();
  const { refreshSettings, refreshProducts } = useStore();
  const [user, setUser] = useState(null);
  const [tab, setTab] = useState("products");
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [settings, setSettings] = useState(null);
  const [editing, setEditing] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    const [p, o, c, s] = await Promise.all([
      axios.get(`${API}/products`, { withCredentials: true }),
      axios.get(`${API}/orders`, { withCredentials: true }),
      axios.get(`${API}/customers`, { withCredentials: true }),
      axios.get(`${API}/settings`),
    ]);
    setProducts(p.data);
    setOrders(o.data);
    setCustomers(c.data);
    setSettings(s.data);
  }, []);

  useEffect(() => {
    if (window.location.hash?.includes("session_id=")) return;
    (async () => {
      try {
        const me = await axios.get(`${API}/auth/me`, { withCredentials: true });
        setUser(me.data);
        await loadAll();
      } catch {
        nav("/admin/login", { replace: true });
      } finally {
        setLoading(false);
      }
    })();
  }, [nav, loadAll]);

  const logout = async () => {
    await axios.post(`${API}/auth/logout`, {}, { withCredentials: true });
    nav("/admin/login", { replace: true });
  };

  if (loading) return <div className="p-12 text-center">Carregando...</div>;

  return (
    <div className="min-h-screen bg-[#FFFDF7] grain">
      <header className="border-b-2 border-zinc-900 bg-white sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center gap-3">
          <div className="font-heading font-black text-xl">Admin · {settings?.store_name || ""}</div>
          <div className="ml-auto flex items-center gap-3">
            {user?.picture && <img src={user.picture} alt="" className="w-8 h-8 rounded-full nb-border" />}
            <span className="text-sm font-bold hidden sm:inline">{user?.name}</span>
            <button onClick={logout} className="nb-btn bg-white rounded-md px-3 py-2 inline-flex items-center gap-2 text-sm" data-testid="logout-button">
              <LogOut className="w-4 h-4" /> Sair
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6">
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="nb-border bg-white p-1 rounded-md grid grid-cols-4 gap-1 h-auto w-full sm:w-auto">
            <TabsTrigger value="products" data-testid="tab-products" className="data-[state=active]:bg-emerald-500 data-[state=active]:text-white font-bold rounded-md">
              <Package className="w-4 h-4 mr-1" /> Produtos
            </TabsTrigger>
            <TabsTrigger value="orders" data-testid="tab-orders" className="data-[state=active]:bg-emerald-500 data-[state=active]:text-white font-bold rounded-md">
              <Receipt className="w-4 h-4 mr-1" /> Pedidos
            </TabsTrigger>
            <TabsTrigger value="customers" data-testid="tab-customers" className="data-[state=active]:bg-emerald-500 data-[state=active]:text-white font-bold rounded-md">
              <Users className="w-4 h-4 mr-1" /> Clientes
            </TabsTrigger>
            <TabsTrigger value="settings" data-testid="tab-settings" className="data-[state=active]:bg-emerald-500 data-[state=active]:text-white font-bold rounded-md">
              <Cog className="w-4 h-4 mr-1" /> Loja
            </TabsTrigger>
          </TabsList>

          <TabsContent value="products" className="mt-6">
            <ProductsPanel products={products} onChange={async () => { await loadAll(); refreshProducts(); }} setEditing={setEditing} />
          </TabsContent>
          <TabsContent value="orders" className="mt-6">
            <OrdersPanel orders={orders} onChange={loadAll} />
          </TabsContent>
          <TabsContent value="customers" className="mt-6">
            <CustomersPanel customers={customers} />
          </TabsContent>
          <TabsContent value="settings" className="mt-6">
            <SettingsPanel settings={settings} onSaved={async () => { await loadAll(); refreshSettings(); }} />
          </TabsContent>
        </Tabs>
      </div>

      {editing !== null && (
        <ProductEditor
          initial={editing}
          onClose={() => setEditing(null)}
          onSaved={async () => { setEditing(null); await loadAll(); refreshProducts(); }}
        />
      )}
    </div>
  );
}

// ============ PRODUCTS ============
function ProductsPanel({ products, onChange, setEditing }) {
  const remove = async (id) => {
    if (!window.confirm("Remover produto?")) return;
    await axios.delete(`${API}/products/${id}`, { withCredentials: true });
    toast.success("Produto removido");
    onChange();
  };
  return (
    <div className="space-y-3">
      <div className="flex justify-between items-center">
        <h2 className="font-heading font-black text-2xl">Produtos ({products.length})</h2>
        <button onClick={() => setEditing({})} className="nb-btn bg-emerald-500 text-white rounded-md px-4 py-2 font-bold inline-flex items-center gap-2" data-testid="new-product-button">
          <Plus className="w-4 h-4" /> Novo
        </button>
      </div>
      {products.length === 0 && <div className="nb-card p-8 text-center text-zinc-500">Nenhum produto. Crie o primeiro!</div>}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {products.map((p) => (
          <div key={p.id} className="nb-card p-3 flex gap-3" data-testid={`admin-product-${p.id}`}>
            <div className="w-20 h-20 nb-border rounded-md overflow-hidden bg-zinc-100 shrink-0">
              {p.image_url && <img src={p.image_url} alt={p.name} className="w-full h-full object-cover" />}
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-bold truncate">{p.name}</div>
              <div className="text-sm text-zinc-600">R$ {p.price.toFixed(2)} · {p.stock} estoque</div>
              <div className="text-xs text-zinc-500">{p.category} {p.active ? "" : "· inativo"}</div>
              <div className="flex gap-1 mt-2">
                <button onClick={() => setEditing(p)} className="nb-btn bg-white rounded-md px-2 py-1 text-xs inline-flex items-center gap-1" data-testid={`edit-${p.id}`}>
                  <Pencil className="w-3 h-3" /> Editar
                </button>
                <button onClick={() => remove(p.id)} className="nb-btn bg-red-500 text-white rounded-md px-2 py-1 text-xs inline-flex items-center gap-1" data-testid={`delete-${p.id}`}>
                  <Trash2 className="w-3 h-3" /> Remover
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ProductEditor({ initial, onClose, onSaved }) {
  const isNew = !initial?.id;
  const [form, setForm] = useState({
    name: initial?.name || "",
    description: initial?.description || "",
    price: initial?.price ?? 0,
    stock: initial?.stock ?? 0,
    category: initial?.category || "Geral",
    image_url: initial?.image_url || "",
    active: initial?.active ?? true,
  });
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);

  const save = async () => {
    if (!form.name || form.price < 0) {
      toast.error("Preencha nome e preço");
      return;
    }
    setSaving(true);
    try {
      if (isNew) {
        await axios.post(`${API}/products`, form, { withCredentials: true });
      } else {
        await axios.put(`${API}/products/${initial.id}`, form, { withCredentials: true });
      }
      toast.success("Salvo!");
      onSaved();
    } catch (e) {
      toast.error(e.response?.data?.detail || "Erro");
    } finally {
      setSaving(false);
    }
  };

  const upload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    try {
      const r = await axios.post(`${API}/products/upload-image`, fd, { withCredentials: true });
      setForm({ ...form, image_url: r.data.image_url });
      toast.success("Imagem enviada");
    } catch (err) {
      toast.error("Falha no upload");
    }
  };

  const generate = async () => {
    if (!form.name) {
      toast.error("Informe o nome do produto primeiro");
      return;
    }
    setGenerating(true);
    try {
      const r = await axios.post(`${API}/products/generate-image`, { prompt: `${form.name}. ${form.description}` }, { withCredentials: true });
      setForm({ ...form, image_url: r.data.image_url });
      toast.success("Imagem gerada!");
    } catch (e) {
      toast.error("Falha na geração de imagem");
    } finally {
      setGenerating(false);
    }
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="nb-card max-w-lg p-0 gap-0 border-2 border-zinc-900 max-h-[90vh] overflow-y-auto">
        <DialogHeader className="p-5 border-b-2 border-zinc-900">
          <DialogTitle className="font-heading font-black text-2xl">{isNew ? "Novo produto" : "Editar produto"}</DialogTitle>
        </DialogHeader>
        <div className="p-5 space-y-3">
          <Field label="Nome*"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="nb-input" data-testid="product-name" /></Field>
          <Field label="Descrição"><Textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="nb-input" data-testid="product-description" /></Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Preço (R$)*"><Input type="number" step="0.01" value={form.price} onChange={(e) => setForm({ ...form, price: parseFloat(e.target.value || 0) })} className="nb-input" data-testid="product-price" /></Field>
            <Field label="Estoque"><Input type="number" value={form.stock} onChange={(e) => setForm({ ...form, stock: parseInt(e.target.value || 0) })} className="nb-input" data-testid="product-stock" /></Field>
            <Field label="Categoria"><Input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="nb-input" data-testid="product-category" /></Field>
          </div>

          <div>
            <div className="text-xs uppercase tracking-widest font-bold mb-2">Imagem</div>
            <div className="aspect-square nb-border rounded-md bg-zinc-100 mb-2 max-h-48 overflow-hidden">
              {form.image_url ? <img src={form.image_url} alt="" className="w-full h-full object-cover" /> : <div className="flex items-center justify-center h-full text-zinc-400 text-sm">Sem imagem</div>}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="nb-btn bg-white rounded-md py-2 px-2 text-sm font-bold inline-flex items-center justify-center gap-1 cursor-pointer" data-testid="upload-image-button">
                <Upload className="w-4 h-4" /> Enviar foto
                <input type="file" accept="image/*" className="hidden" onChange={upload} />
              </label>
              <button onClick={generate} disabled={generating} className="nb-btn bg-yellow-300 rounded-md py-2 px-2 text-sm font-bold inline-flex items-center justify-center gap-1" data-testid="generate-image-button">
                <Sparkles className="w-4 h-4" /> {generating ? "Gerando..." : "Gerar c/ IA"}
              </button>
            </div>
          </div>

          <label className="flex items-center gap-2 mt-2">
            <Switch checked={form.active} onCheckedChange={(v) => setForm({ ...form, active: v })} data-testid="product-active" />
            <span className="text-sm font-bold">Ativo na loja</span>
          </label>
        </div>
        <DialogFooter className="border-t-2 border-zinc-900 p-4 flex gap-2 bg-yellow-50">
          <Button variant="ghost" onClick={onClose} className="nb-btn bg-white rounded-md flex-1" data-testid="cancel-product-button">Cancelar</Button>
          <Button onClick={save} disabled={saving} className="nb-btn bg-emerald-500 text-white rounded-md flex-1 font-bold" data-testid="save-product-button">
            <Save className="w-4 h-4 mr-1" /> {saving ? "Salvando..." : "Salvar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ============ ORDERS ============
function OrdersPanel({ orders, onChange }) {
  const setStatus = async (id, status) => {
    await axios.put(`${API}/orders/${id}/status`, { status }, { withCredentials: true });
    onChange();
  };
  return (
    <div className="space-y-3">
      <h2 className="font-heading font-black text-2xl">Pedidos ({orders.length})</h2>
      {orders.length === 0 && <div className="nb-card p-8 text-center text-zinc-500">Nenhum pedido ainda.</div>}
      {orders.map((o) => (
        <div key={o.id} className="nb-card p-4" data-testid={`order-${o.id}`}>
          <div className="flex justify-between items-start gap-3 flex-wrap">
            <div>
              <div className="font-bold">{o.customer_name} <span className="text-zinc-500 font-normal text-sm">· {o.customer_phone}</span></div>
              <div className="text-xs text-zinc-500">{new Date(o.created_at).toLocaleString("pt-BR")} · #{o.id.slice(0, 8)}</div>
              {o.customer_address && <div className="text-sm text-zinc-700">{o.customer_address}</div>}
            </div>
            <div className="text-right">
              <div className="font-heading font-black text-xl">R$ {o.total.toFixed(2).replace(".", ",")}</div>
              <div className="text-xs uppercase tracking-widest font-bold">{o.payment_method}</div>
            </div>
          </div>
          <ul className="text-sm mt-2 space-y-0.5">
            {o.items.map((i, idx) => (
              <li key={idx}>• {i.quantity}x {i.name} — R$ {(i.price * i.quantity).toFixed(2).replace(".", ",")}</li>
            ))}
          </ul>
          <div className="flex gap-2 mt-3 flex-wrap">
            {["pending", "paid", "delivered", "canceled"].map((s) => (
              <button
                key={s}
                onClick={() => setStatus(o.id, s)}
                data-testid={`status-${o.id}-${s}`}
                className={`nb-border rounded-full px-3 py-0.5 text-xs font-bold ${o.status === s ? "bg-zinc-900 text-white" : "bg-white"}`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// ============ CUSTOMERS ============
function CustomersPanel({ customers }) {
  return (
    <div className="space-y-3">
      <h2 className="font-heading font-black text-2xl">Clientes ({customers.length})</h2>
      {customers.length === 0 && <div className="nb-card p-8 text-center text-zinc-500">Nenhum cliente ainda.</div>}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {customers.map((c) => (
          <div key={c.phone} className="nb-card p-4" data-testid={`customer-${c.phone}`}>
            <div className="font-bold">{c.name}</div>
            <div className="text-sm text-zinc-600">{c.phone}</div>
            {c.address && <div className="text-xs text-zinc-500 truncate">{c.address}</div>}
            <div className="mt-2 text-sm">{c.orders_count || 0} pedido(s) · R$ {(c.total_spent || 0).toFixed(2).replace(".", ",")}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============ SETTINGS ============
function SettingsPanel({ settings, onSaved }) {
  const [s, setS] = useState(settings || {});
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    try {
      await axios.put(`${API}/settings`, s, { withCredentials: true });
      toast.success("Configurações salvas");
      onSaved();
    } catch (e) {
      toast.error(e.response?.data?.detail || "Erro");
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="grid lg:grid-cols-2 gap-4 max-w-3xl">
      <div className="nb-card p-5 space-y-3">
        <h3 className="font-heading font-black text-lg">Identidade da loja</h3>
        <Field label="Nome da loja"><Input value={s.store_name || ""} onChange={(e) => setS({ ...s, store_name: e.target.value })} className="nb-input" data-testid="setting-store-name" /></Field>
        <Field label="Slogan"><Input value={s.store_tagline || ""} onChange={(e) => setS({ ...s, store_tagline: e.target.value })} className="nb-input" data-testid="setting-store-tagline" /></Field>
        <Field label="WhatsApp (com DDI/DDD, só números)">
          <Input value={s.whatsapp_number || ""} onChange={(e) => setS({ ...s, whatsapp_number: e.target.value })} placeholder="5511999999999" className="nb-input" data-testid="setting-whatsapp" />
        </Field>
      </div>
      <div className="nb-card p-5 space-y-3">
        <h3 className="font-heading font-black text-lg">Pagamentos</h3>
        <Field label="Chave Pix"><Input value={s.pix_key || ""} onChange={(e) => setS({ ...s, pix_key: e.target.value })} className="nb-input" data-testid="setting-pix-key" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Beneficiário (até 25)"><Input maxLength={25} value={s.pix_merchant_name || ""} onChange={(e) => setS({ ...s, pix_merchant_name: e.target.value })} className="nb-input" data-testid="setting-pix-name" /></Field>
          <Field label="Cidade Pix"><Input maxLength={15} value={s.pix_city || ""} onChange={(e) => setS({ ...s, pix_city: e.target.value })} className="nb-input" data-testid="setting-pix-city" /></Field>
        </div>
        <Field label="Link de pagamento por cartão"><Input value={s.card_link || ""} onChange={(e) => setS({ ...s, card_link: e.target.value })} placeholder="https://..." className="nb-input" data-testid="setting-card-link" /></Field>
        <label className="flex items-center gap-2">
          <Switch checked={!!s.accept_cash} onCheckedChange={(v) => setS({ ...s, accept_cash: v })} data-testid="setting-accept-cash" />
          <span className="font-bold text-sm">Aceitar dinheiro na entrega</span>
        </label>
      </div>
      <div className="lg:col-span-2 flex justify-end">
        <Button onClick={save} disabled={saving} className="nb-btn bg-emerald-500 text-white rounded-md px-5 h-11 font-bold" data-testid="save-settings-button">
          <Save className="w-4 h-4 mr-1" /> {saving ? "Salvando..." : "Salvar"}
        </Button>
      </div>
    </div>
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
