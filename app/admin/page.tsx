
"use client";

import BackButton from "@/app/components/BackButton";

import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";

const ADMIN_EMAIL = "ashuraza456@gmail.com";

type AdminOrder = { id:string; customer_name:string; phone:string; address:string; city:string; pincode:string; items:any[]; total_amount:number; total:number; payment_method:string; payment_status:string; order_status:string; delivery_partner_id:string|null; delivery_partner_name?:string|null; delivery_partner_phone?:string|null; maps_link?:string; created_at:string };

type Partner = {
  id: string;
  user_id: string;
  name: string;
  phone: string | null;
  active: boolean;
  created_at: string | null;
};

function billNumber(id: string) { return "AD-" + id.replace(/-/g, "").slice(0, 10).toUpperCase(); }
function printCustomerBill(order: AdminOrder) {
  const escapeHtml = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch] || ch));
  const number = billNumber(order.id);
  const rows = (order.items || []).map((item:any) => `<tr><td>${escapeHtml(item.name)}</td><td>${escapeHtml(item.quantity)}</td><td>₹${Number(item.subtotal || 0).toLocaleString("en-IN")}</td></tr>`).join("");
  const total = Number(order.total_amount ?? order.total ?? 0).toLocaleString("en-IN");
  const qrPayload = { store: "Apna Dukan", bill_number: number, order_id: order.id, date: new Date(order.created_at).toISOString(), customer: { name: order.customer_name, phone: order.phone, address: order.address, city: order.city, pincode: order.pincode }, items: (order.items || []).map((item:any) => ({ name: String(item.name || ""), quantity: Number(item.quantity || 0), unit: String(item.unit || "piece"), amount: Number(item.subtotal || 0) })), total: Number(order.total_amount ?? order.total ?? 0), payment_method: order.payment_method, payment_status: order.payment_status, order_status: order.order_status };
  const qr = "https://api.qrserver.com/v1/create-qr-code/?size=280x280&margin=8&data=" + encodeURIComponent(JSON.stringify(qrPayload));
  const win = window.open("", "_blank", "width=760,height=900");
  if (!win) { window.alert("Bill print karne ke liye browser mein pop-ups allow karein."); return; }
  win.document.write(`<!doctype html><html><head><title>Apna Dukan Bill ${number}</title><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font-family:Arial,sans-serif;color:#172033;margin:24px}.bill{max-width:680px;margin:auto;border:1px solid #ddd;border-radius:14px;padding:24px}.head{text-align:center;border-bottom:2px solid #087443;padding-bottom:14px}.head h1{color:#087443;margin:0}.meta{display:flex;justify-content:space-between;gap:16px;margin:18px 0}.qr{text-align:center;margin:18px auto}.qr img{width:150px;height:150px}table{width:100%;border-collapse:collapse;margin-top:18px}th,td{padding:10px;border-bottom:1px solid #ddd;text-align:left}th:last-child,td:last-child{text-align:right}.total{text-align:right;font-size:22px;font-weight:bold;margin-top:18px}.foot{text-align:center;margin-top:28px;color:#666;font-size:12px}.print{display:block;margin:18px auto;padding:12px 24px;background:#087443;color:#fff;border:0;border-radius:8px;font-weight:bold}@media print{.print{display:none}body{margin:0}.bill{border:0}}</style></head><body><main class="bill"><header class="head"><h1>APNA DUKAN</h1><p>Customer Tax / Order Bill</p><b>Bill No: ${number}</b></header><section class="meta"><div><b>Customer</b><br>${escapeHtml(order.customer_name)}<br>${escapeHtml(order.phone)}<br>${escapeHtml(order.address)}, ${escapeHtml(order.city)} - ${escapeHtml(order.pincode)}</div><div><b>Date</b><br>${escapeHtml(new Date(order.created_at).toLocaleString("en-IN"))}<br><b>Payment</b><br>${escapeHtml(order.payment_method)} / ${escapeHtml(order.payment_status)}</div></section><div class="qr"><img src="${qr}" alt="Bill QR"><p>Delivery verification QR</p></div><table><thead><tr><th>Item</th><th>Qty</th><th>Amount</th></tr></thead><tbody>${rows}</tbody></table><div class="total">Total: ₹${total}</div><p>Order Status: <b>${escapeHtml(order.order_status)}</b></p><footer class="foot">Thank you for shopping with Apna Dukan</footer><button class="print" onclick="window.print()">Print / Save as PDF</button></main></body></html>`);
  win.document.close();
}
export default function AdminPage() {
  const [token, setToken] = useState("");
  const [email, setEmail] = useState(ADMIN_EMAIL);
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [cashSummary, setCashSummary] = useState<any[]>([]);
  const [cashAmounts, setCashAmounts] = useState<Record<string, string>>({});
  const [cashBusy, setCashBusy] = useState("");
  const [partners, setPartners] = useState<Partner[]>([]);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const latestOrderIds = useRef<Set<string>>(new Set());
  const [orderBusy, setOrderBusy] = useState("");
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | "unsupported">("default");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [customerQuery, setCustomerQuery] = useState("");
  const [reportRange, setReportRange] = useState<"all" | "today" | "7" | "30" | "month">("all");
  const [businessMonth, setBusinessMonth] = useState(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`; });
  const [orderQuery, setOrderQuery] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState("all");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [orderView, setOrderView] = useState<"active" | "archived" | "cancelled">("active");

  const [mode, setMode] = useState<"login" | "forgot" | "reset">("login");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  function playNewOrderAlert() {
    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) return;
      const context = new AudioContextClass();
      const playTone = (frequency: number, start: number) => {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = "sine";
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0.0001, context.currentTime + start);
        gain.gain.exponentialRampToValueAtTime(0.16, context.currentTime + start + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + start + 0.24);
        oscillator.connect(gain); gain.connect(context.destination);
        oscillator.start(context.currentTime + start); oscillator.stop(context.currentTime + start + 0.25);
      };
      playTone(880, 0); playTone(1175, 0.28);
      window.setTimeout(() => { void context.close(); }, 900);
    } catch { /* Sound may be blocked by browser settings. */ }
  }

  async function enableOrderNotifications() {
    if (!("Notification" in window)) { setNotificationPermission("unsupported"); return; }
    const permission = await Notification.requestPermission();
    setNotificationPermission(permission);
    if (permission === "granted") {
      new Notification("Apna Dukan notifications on", { body: "Ab naye order aane par yahan alert milega." });
      setMessage("New order browser notifications ON ho gaye.");
    } else {
      setError("Browser notification permission allow nahi hui. Admin page khula rakhein; naye order ka alert dashboard mein dikhega.");
    }
  }

  async function loadPartners(currentToken: string) {
    const response = await fetch("/api/admin/delivery-partners", {
      headers: {
        Authorization: `Bearer ${currentToken}`,
      },
      cache: "no-store",
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Delivery Partners load nahi hue");
    }

    setPartners(data.partners || []);
  }

  async function loadCashSummary(currentToken: string) {
    const response = await fetch("/api/admin/delivery-cash", { headers: { Authorization: `Bearer ${currentToken}` }, cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "COD hisaab load nahi hua");
    setCashSummary(data.summary || []);
  }
  async function recordCashDeposit(partnerUserId: string) {
    const amount = Number(cashAmounts[partnerUserId] || 0);
    if (!Number.isFinite(amount) || amount <= 0) { setError("Jama ki gayi valid COD rakam likhein."); return; }
    setCashBusy(partnerUserId); setError(""); setMessage("");
    try {
      const refreshed = await supabase.auth.refreshSession();
      const currentToken = refreshed.data.session?.access_token || token;
      const response = await fetch("/api/admin/delivery-cash", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${currentToken}` }, body: JSON.stringify({ partner_user_id: partnerUserId, amount }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "COD deposit save nahi hua");
      setCashAmounts(prev => ({ ...prev, [partnerUserId]: "" }));
      await loadCashSummary(currentToken);
      setMessage("Delivery Boy ka COD jama record save ho gaya.");
    } catch (err: any) { setError(err.message || "Deposit save nahi hua."); }
    finally { setCashBusy(""); }
  }

  async function loadOrders(currentToken: string) {
    const response = await fetch("/api/admin/orders", { headers: { Authorization: `Bearer ${currentToken}` }, cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Orders load nahi hue");
    setOrders(data.orders || []);
  }
  async function updateOrder(orderId: string, patch: Record<string, string | null>) {
    setOrderBusy(orderId); setError(""); setMessage("");
    try {
      // Always use the latest Supabase session token; the token captured at login
      // can expire while the admin dashboard stays open.
      let { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      let session = sessionData.session;
      if (!session) throw new Error("Admin session expire ho gayi. Dobara login karein.");
      // Refresh before every protected write so a long-open dashboard never
      // sends an expired/stale access token while assigning a delivery partner.
      const refreshed = await supabase.auth.refreshSession();
      if (refreshed.error || !refreshed.data.session) throw new Error("Admin session refresh nahi hui. Dobara login karein.");
      session = refreshed.data.session;
      const currentToken = session.access_token;
      setToken(currentToken);
      const response = await fetch("/api/admin/orders", { method: "PATCH", headers: { "Content-Type": "application/json", Authorization: `Bearer ${currentToken}` }, body: JSON.stringify({ orderId, ...patch }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Order update failed");
      await loadOrders(currentToken); setMessage("Order update ho gaya.");
    } catch (err: any) { setError(err.message || "Update failed"); }
    finally { setOrderBusy(""); }
  }

  async function checkSession() {
    try {
      const params = new URLSearchParams(window.location.search);
      const isRecovery = params.get("reset") === "1";

      const { data } = await supabase.auth.getSession();
      const session = data.session;

      if (isRecovery && session) {
        setMode("reset");
        setLoading(false);
        return;
      }

      if (!session) {
        setMode("login");
        setLoading(false);
        return;
      }

      if (session.user.email?.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
        await supabase.auth.signOut();
        setError("Sirf Admin account ko access hai.");
        setLoading(false);
        return;
      }

      setToken(session.access_token);
      await Promise.all([loadPartners(session.access_token), loadOrders(session.access_token), loadCashSummary(session.access_token)]);
    } catch (err: any) {
      setError(err.message || "Error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    checkSession();

    const { data } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (event === "PASSWORD_RECOVERY") {
          setMode("reset");
        }
      }
    );

    return () => {
      data.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!token) return;
    let active = true;
    const poll = async () => {
      try {
        const response = await fetch("/api/admin/orders", { headers: { Authorization: "Bearer " + token }, cache: "no-store" });
        if (!response.ok) return;
        const data = await response.json();
        if (!active) return;
        const nextOrders: AdminOrder[] = data.orders || [];
        const nextIds = new Set(nextOrders.map(order => order.id));
        const hasBaseline = latestOrderIds.current.size > 0;
        const newOrder = hasBaseline ? nextOrders.find(order => !latestOrderIds.current.has(order.id)) : undefined;
        const hasNewOrder = Boolean(newOrder);
        latestOrderIds.current = nextIds;
        setOrders(nextOrders);
        if (hasNewOrder) {
          const newest = newOrder;
          setMessage("Naya customer order receive hua hai" + (newest?.customer_name ? " — " + newest.customer_name : "") + ".");
          playNewOrderAlert();
          if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
            new Notification("Apna Dukan: New Order", { body: (newest?.customer_name || "Naya customer") + " ka order receive hua hai. Admin Orders check karein." });
          }
        }
      } catch { /* Keep the last successfully loaded order list. */ }
    };
    latestOrderIds.current = new Set(orders.map(order => order.id));
    poll();
    const timer = window.setInterval(poll, 10000);
    return () => { active = false; window.clearInterval(timer); };
  }, [token]);

  const monthlyOrders = orders.filter(order => {
    const d = new Date(order.created_at);
    return !Number.isNaN(d.getTime()) && `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}` === businessMonth;
  });
  const monthlyCancelled = monthlyOrders.filter(order => String(order.order_status || "").toLowerCase() === "cancelled");
  const monthlyValid = monthlyOrders.filter(order => String(order.order_status || "").toLowerCase() !== "cancelled");
  const orderAmount = (order: AdminOrder) => Number(order.total_amount ?? order.total ?? 0);
  const monthlyGross = monthlyOrders.reduce((sum, order) => sum + orderAmount(order), 0);
  const monthlyCancelledAmount = monthlyCancelled.reduce((sum, order) => sum + orderAmount(order), 0);
  const monthlyNet = monthlyValid.reduce((sum, order) => sum + orderAmount(order), 0);
  const monthlyPaid = monthlyValid.filter(order => String(order.payment_status || "").toLowerCase() === "paid").reduce((sum, order) => sum + orderAmount(order), 0);
  const monthlyPending = monthlyValid.filter(order => String(order.payment_status || "").toLowerCase() !== "paid");
  const validSalesOrders = orders.filter(order => String(order.order_status || "").toLowerCase() !== "cancelled");
  const totalSales = validSalesOrders.reduce((sum, order) => sum + Number(order.total_amount ?? order.total ?? 0), 0);
  const paidSales = validSalesOrders.filter(order => order.payment_status?.toLowerCase() === "paid").reduce((sum, order) => sum + Number(order.total_amount ?? order.total ?? 0), 0);
  const pendingPayments = validSalesOrders.filter(order => order.payment_status?.toLowerCase() !== "paid").length;
  const deliveredOrders = orders.filter(order => order.order_status?.toLowerCase() === "delivered").length;
  const customerMap = new Map<string, AdminOrder & { order_count: number; lifetime_spend: number; last_order_at: string }>();
  for (const order of validSalesOrders) {
    const key = String(order.phone || order.customer_name || order.id);
    const existing = customerMap.get(key);
    if (existing) {
      existing.order_count += 1;
      existing.lifetime_spend += Number(order.total_amount ?? order.total ?? 0);
      if (new Date(order.created_at).getTime() > new Date(existing.last_order_at).getTime()) existing.last_order_at = order.created_at;
    } else {
      customerMap.set(key, { ...order, order_count: 1, lifetime_spend: Number(order.total_amount ?? order.total ?? 0), last_order_at: order.created_at });
    }
  }
  const customers = Array.from(customerMap.values());

  const isArchivedOrder = (order: AdminOrder) => String(order.order_status || "").toLowerCase() === "delivered" && String(order.payment_status || "").toLowerCase() === "paid";
  const archivedOrders = orders.filter(isArchivedOrder);
  const cancelledOrders = orders.filter(order => String(order.order_status || "").toLowerCase() === "cancelled");
  const activeOrders = orders.filter(order => !isArchivedOrder(order) && String(order.order_status || "").toLowerCase() !== "cancelled");
  const visibleOrders = orderView === "active" ? activeOrders : orderView === "archived" ? archivedOrders : cancelledOrders;

  const filteredOrders = visibleOrders.filter(order => {
    const q = orderQuery.trim().toLowerCase();
    const matchesQuery = !q || [order.id, order.customer_name, order.phone, order.address, order.city, order.pincode]
      .some(value => String(value || "").toLowerCase().includes(q));
    const status = String(order.order_status || "pending").toLowerCase();
    const payment = String(order.payment_status || "pending").toLowerCase();
    return matchesQuery && (orderStatusFilter === "all" || status === orderStatusFilter.toLowerCase())
      && (paymentFilter === "all" || payment === paymentFilter);
  });

  const filteredCustomers = customers.filter((customer:any) =>
    [customer.customer_name, customer.phone, customer.address, customer.city]
      .some(value => String(value || "").toLowerCase().includes(customerQuery.toLowerCase()))
  );
  const reportOrders = orders.filter(order => {
    if (reportRange === "all") return true;
    const date = new Date(order.created_at);
    if (Number.isNaN(date.getTime())) return false;
    const now = new Date();
    if (reportRange === "today") return date.toDateString() === now.toDateString();
    if (reportRange === "month") return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
    return date.getTime() >= now.getTime() - Number(reportRange) * 86400000;
  });
  const validReportOrders = reportOrders.filter(order => String(order.order_status || "").toLowerCase() !== "cancelled");
  const reportSales = validReportOrders.reduce((sum, order) => sum + Number(order.total_amount ?? order.total ?? 0), 0);
  const reportPaid = validReportOrders.filter(order => order.payment_status?.toLowerCase() === "paid")
    .reduce((sum, order) => sum + Number(order.total_amount ?? order.total ?? 0), 0);
  const reportPending = validReportOrders.filter(order => order.payment_status?.toLowerCase() !== "paid").length;
  const reportDelivered = validReportOrders.filter(order => order.order_status?.toLowerCase() === "delivered").length;

  function exportReport() {
    const headers = ["Order ID","Date","Customer","Phone","City","Amount","Payment Method","Payment Status","Order Status"];
    const rows = reportOrders.map(order => [order.id, order.created_at, order.customer_name, order.phone, order.city, Number(order.total_amount ?? order.total ?? 0), order.payment_method, order.payment_status, order.order_status]);
    const csv = [headers, ...rows].map(row => row.map(value => '"' + String(value ?? "").replace(/"/g, '""') + '"').join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "apna-dukan-orders-report.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  function exportOrders() {
    const headers = ["Order ID","Date","Customer","Phone","Address","City","Pincode","Amount","Payment Method","Payment Status","Order Status"];
    const rows = filteredOrders.map(order => [order.id, order.created_at, order.customer_name, order.phone, order.address, order.city, order.pincode, Number(order.total_amount ?? order.total ?? 0), order.payment_method, order.payment_status, order.order_status]);
    const csv = [headers, ...rows].map(row => row.map(value => '"' + String(value ?? "").replace(/"/g, '""') + '"').join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" }));
    const link = document.createElement("a"); link.href = url; link.download = "apna-dukan-filtered-orders.csv"; link.click(); URL.revokeObjectURL(url);
  }

  async function adminLogin(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) throw error;

      if (data.user?.email?.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
        await supabase.auth.signOut();
        throw new Error("Yeh Admin account nahi hai.");
      }

      setToken(data.session.access_token);
      await Promise.all([loadPartners(data.session.access_token), loadOrders(data.session.access_token)]);
      setPassword("");
    } catch (err: any) {
      setError(err.message || "Login failed");
    } finally {
      setSaving(false);
    }
  }

  async function forgotPassword(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    try {
      if (email.trim().toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
        throw new Error("Sahi Admin Email daalein.");
      }

      const { error } = await supabase.auth.resetPasswordForEmail(
        ADMIN_EMAIL,
        {
          redirectTo: `${window.location.origin}/admin?reset=1`,
        }
      );

      if (error) throw error;

      setMessage(
        "Password Reset link aapke Admin Email par bhej diya gaya hai. Inbox aur Spam folder check karein."
      );
    } catch (err: any) {
      setError(err.message || "Reset link nahi bheja ja saka.");
    } finally {
      setSaving(false);
    }
  }

  async function updatePassword(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setMessage("");

    if (newPassword.length < 8) {
      setError("Password kam se kam 8 characters ka rakhein.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("Dono Password match nahi kar rahe.");
      return;
    }

    setSaving(true);

    try {
      const { data } = await supabase.auth.getSession();

      if (!data.session) {
        throw new Error("Reset link expire ho gaya. Dobara reset link mangwayein.");
      }

      if (data.session.user.email?.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
        throw new Error("Admin account verify nahi hua.");
      }

      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (error) throw error;

      setNewPassword("");
      setConfirmPassword("");
      setMessage("Password successfully update ho gaya. Aap Dashboard par ja sakte hain.");
      setMode("login");
    } catch (err: any) {
      setError(err.message || "Password update nahi hua.");
    } finally {
      setSaving(false);
    }
  }

  async function addPartner(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/admin/delivery-partners", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          password: newPassword,
        }),
      });

      const data = await response.json();

      if (!response.ok) throw new Error(data.error || "Add failed");

      setName("");
      setPhone("");
      setNewPassword("");
      setMessage("Delivery Partner successfully add ho gaya.");
      await loadPartners(token);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function togglePartner(partner: Partner) {
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/admin/delivery-partners", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          id: partner.id,
          active: !partner.active,
        }),
      });

      const data = await response.json();

      if (!response.ok) throw new Error(data.error || "Status update failed");

      await loadPartners(token);
      setMessage("Delivery Partner status update ho gaya.");
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function changePartnerPassword(partner: Partner) {
    const value = window.prompt(
      `${partner.name} ka naya password (minimum 8 characters)`
    );

    if (!value) return;

    if (value.length < 8) {
      setError("Password kam se kam 8 characters ka rakhein.");
      return;
    }

    try {
      const response = await fetch("/api/admin/delivery-partners", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          id: partner.id,
          password: value,
        }),
      });

      const data = await response.json();

      if (!response.ok) throw new Error(data.error || "Password update failed");

      setMessage("Delivery Partner password update ho gaya.");
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function logout() {
    await supabase.auth.signOut();
    setToken("");
    setPartners([]);
    setOrders([]);
    setPassword("");
    setMessage("");
    setError("");
    setMode("login");
  }

  if (loading) {
    return (
      <main className="min-h-screen grid place-items-center">
        Loading Admin...
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f4f7f5] p-3 pb-24 text-slate-800 md:p-6">
      <div className="mx-auto max-w-[1500px]">
        <BackButton fallback="/" label="Store पर वापस जाएँ" />

        {!token && (
          <div className="max-w-md mx-auto mt-10 bg-white rounded-2xl shadow p-6">

            <h1 className="text-3xl font-black text-center text-green-700">
              Apna Dukan
            </h1>

            <p className="text-center text-gray-500 mt-2">
              Admin Control Panel
            </p>

            {error && (
              <p className="mt-4 bg-red-100 text-red-700 p-3 rounded-lg">
                {error}
              </p>
            )}

            {message && (
              <p className="mt-4 bg-green-100 text-green-700 p-3 rounded-lg">
                {message}
              </p>
            )}

            {mode === "login" && (
              <form onSubmit={adminLogin} className="mt-6 space-y-4">

                <label className="block font-bold">Admin User ID / Email</label>

                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full border rounded-xl p-3"
                  required
                />

                <label className="block font-bold">Password</label>

                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Admin Password"
                  className="w-full border rounded-xl p-3"
                  required
                />

                <button
                  disabled={saving}
                  className="w-full bg-green-700 text-white p-3 rounded-xl font-bold"
                >
                  {saving ? "Please wait..." : "Admin Login"}
                </button>

                <div className="flex justify-between text-sm gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setError("");
                      setMessage("");
                      setMode("forgot");
                    }}
                    className="text-green-700 font-bold"
                  >
                    Forgot Password?
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setEmail(ADMIN_EMAIL);
                      setMessage("Aapka Admin User ID: " + ADMIN_EMAIL);
                      setError("");
                    }}
                    className="text-green-700 font-bold"
                  >
                    Forgot User ID?
                  </button>
                </div>
              </form>
            )}

            {mode === "forgot" && (
              <form onSubmit={forgotPassword} className="mt-6 space-y-4">

                <h2 className="text-xl font-bold">Reset Admin Password</h2>

                <p className="text-sm text-gray-600">
                  Reset link aapke registered Admin Email par bheja jayega.
                </p>

                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full border rounded-xl p-3"
                  required
                />

                <button
                  disabled={saving}
                  className="w-full bg-green-700 text-white p-3 rounded-xl font-bold"
                >
                  {saving ? "Sending..." : "Send Reset Link"}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMode("login");
                    setError("");
                    setMessage("");
                  }}
                  className="w-full border p-3 rounded-xl font-bold"
                >
                  Back to Login
                </button>
              </form>
            )}

            {mode === "reset" && (
              <form onSubmit={updatePassword} className="mt-6 space-y-4">

                <h2 className="text-xl font-bold">Create New Password</h2>

                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New Password"
                  minLength={8}
                  className="w-full border rounded-xl p-3"
                  required
                />

                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm New Password"
                  minLength={8}
                  className="w-full border rounded-xl p-3"
                  required
                />

                <button
                  disabled={saving}
                  className="w-full bg-green-700 text-white p-3 rounded-xl font-bold"
                >
                  {saving ? "Updating..." : "Update Password"}
                </button>
              </form>
            )}

          </div>
        )}

        {token && (
          <>
            <header className="relative overflow-hidden rounded-[28px] border border-emerald-100 bg-gradient-to-br from-[#063f32] via-[#08734f] to-[#12a36b] p-6 text-white shadow-xl shadow-emerald-900/10 md:p-8">
              <div>
                <h1 className="text-2xl font-black tracking-tight text-white md:text-3xl">
                  Apna Dukan Admin Dashboard
                </h1>
                <p className="mt-1 text-sm text-emerald-100">{ADMIN_EMAIL} · Store Management Workspace</p>
                <a href="/admin/catalog" className="mt-4 inline-flex items-center rounded-xl border border-white/20 bg-white/15 px-4 py-2.5 text-sm font-bold text-white backdrop-blur hover:bg-white/25">Manage Products, Trending & Banners →</a>
                <button type="button" onClick={enableOrderNotifications} className="ml-2 mt-4 inline-flex items-center rounded-xl border border-white/20 bg-white/15 px-4 py-2.5 text-sm font-bold text-white backdrop-blur hover:bg-white/25">{notificationPermission==="granted"?"✓ Order Alerts ON":notificationPermission==="unsupported"?"Browser Alerts Unsupported":"🔔 Enable Order Alerts"}</button>
              </div>

              <button
                onClick={logout}
                className="rounded-xl bg-white px-5 py-3 font-bold text-red-700 shadow-sm transition hover:bg-red-50"
              >
                Logout
              </button>
            </header>

<nav className="sticky top-2 z-30 mt-5 flex gap-2 overflow-x-auto rounded-2xl border border-slate-200/80 bg-white/95 p-2.5 shadow-lg shadow-slate-900/5 backdrop-blur md:static md:flex-wrap">{[{id:"overview",label:"Overview"},{id:"reports",label:"Reports"},{id:"customers",label:"Customers"},{id:"delivery",label:"Delivery"},{id:"orders",label:"Orders"}].map(item=><a key={item.id} href={"#"+item.id} className="shrink-0 rounded-xl bg-slate-50 px-5 py-3 text-sm font-bold text-slate-700 transition hover:bg-emerald-50 hover:text-emerald-800">{item.label}</a>)}</nav>

            {error && <p className="mt-5 bg-red-100 text-red-700 p-3 rounded">{error}</p>}
            {message && <p className="mt-5 bg-green-100 text-green-700 p-3 rounded">{message}</p>}

            <section className="mt-6 rounded-[26px] border border-slate-100 bg-white p-5 shadow-lg shadow-slate-900/[0.04] md:p-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div><h2 className="text-xl font-black">Monthly Business Report</h2><p className="text-sm text-slate-500">Selected month ka order aur payment summary</p></div>
                <input type="month" value={businessMonth} onChange={e=>setBusinessMonth(e.target.value)} className="rounded-lg border px-3 py-2 font-semibold" aria-label="Select report month" />
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
                <div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Total Orders</p><p className="text-2xl font-black">{monthlyOrders.length}</p><p className="text-xs text-slate-500">₹{monthlyGross.toLocaleString("en-IN")} total value</p></div>
                <div className="rounded-xl bg-red-50 p-4"><p className="text-xs text-red-700">Cancelled Orders</p><p className="text-2xl font-black text-red-800">{monthlyCancelled.length}</p><p className="text-xs text-red-700">₹{monthlyCancelledAmount.toLocaleString("en-IN")} cancelled value</p></div>
                <div className="rounded-xl bg-green-50 p-4"><p className="text-xs text-green-700">Successful Orders</p><p className="text-2xl font-black text-green-800">{monthlyValid.length}</p><p className="text-xs text-green-700">₹{monthlyNet.toLocaleString("en-IN")} valid order value</p></div>
                <div className="rounded-xl bg-emerald-50 p-4"><p className="text-xs text-emerald-700">Paid Amount</p><p className="text-2xl font-black text-emerald-800">₹{monthlyPaid.toLocaleString("en-IN")}</p><p className="text-xs text-emerald-700">{monthlyPending.length} payment(s) pending</p></div>
              </div>
              <p className="mt-3 text-xs text-slate-500">Cancelled orders ko valid sales aur paid amount se exclude kiya gaya hai. Yeh report selected month ke sabhi available orders par based hai.</p>
            </section>

            <section id="overview" className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
              <div className="rounded-[22px] border border-slate-100 bg-white p-5 shadow-lg shadow-slate-900/[0.04] transition hover:-translate-y-0.5 hover:shadow-xl"><p className="text-sm text-gray-500">Total Orders (All Orders)</p><p className="text-2xl font-black">{orders.length}</p></div>
              <div className="rounded-2xl bg-white p-4 shadow"><p className="text-sm text-gray-500">Total Sales (Loaded Orders)</p><p className="text-2xl font-black">₹{totalSales.toLocaleString("en-IN")}</p></div>
              <div className="rounded-2xl bg-white p-4 shadow"><p className="text-sm text-gray-500">Paid Amount</p><p className="text-2xl font-black text-green-700">₹{paidSales.toLocaleString("en-IN")}</p></div>
              <div className="rounded-2xl bg-white p-4 shadow"><p className="text-sm text-gray-500">Pending Payments</p><p className="text-2xl font-black text-orange-600">{pendingPayments}</p></div>
              <div className="rounded-2xl bg-white p-4 shadow"><p className="text-sm text-gray-500">Delivered Orders</p><p className="text-2xl font-black">{deliveredOrders}</p></div>
            </section>

            <section id="reports" className="mt-6 rounded-[26px] border border-slate-100 bg-white p-5 shadow-lg shadow-slate-900/[0.04] md:p-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div><h2 className="text-xl font-black">Sales & Orders Report</h2><p className="text-sm text-gray-500">Complete order history</p></div>
                <div className="flex flex-wrap gap-2">
                  <select value={reportRange} onChange={e=>setReportRange(e.target.value as "all"|"today"|"7"|"30"|"month")} className="rounded-lg border px-3 py-2 text-sm font-semibold" aria-label="Report date range">
                    <option value="all">All loaded orders</option><option value="today">Today</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="month">This month</option>
                  </select>
                  <button onClick={exportReport} className="rounded-lg bg-green-700 px-4 py-2 text-sm font-bold text-white">Download Excel (CSV)</button>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
                <div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Orders</p><p className="text-2xl font-black">{reportOrders.length}</p></div>
                <div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Order Value</p><p className="text-2xl font-black">₹{reportSales.toLocaleString("en-IN")}</p></div>
                <div className="rounded-xl bg-green-50 p-4"><p className="text-xs text-green-700">Paid Amount</p><p className="text-2xl font-black text-green-800">₹{reportPaid.toLocaleString("en-IN")}</p></div>
                <div className="rounded-xl bg-orange-50 p-4"><p className="text-xs text-orange-700">Pending Payments</p><p className="text-2xl font-black text-orange-800">{reportPending}</p></div>
              </div>
              <p className="mt-3 text-sm text-slate-600">Delivered orders: <b>{reportDelivered}</b> · Unpaid / pending: <b>{reportPending}</b></p>
              <p className="mt-1 text-xs text-slate-400">यह रिपोर्ट पूरे उपलब्ध order history पर आधारित है। Download CSV file Microsoft Excel में खुल जाएगी।</p>
            </section>

            <section id="customers" className="mt-6 rounded-[26px] border border-slate-100 bg-white p-5 shadow-lg shadow-slate-900/[0.04] md:p-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div><h2 className="text-xl font-black">Customer Directory ({filteredCustomers.length}/{customers.length})</h2><p className="text-sm text-gray-500">Har customer ke total orders, lifetime spend aur last order ki details</p></div>
                <input value={customerQuery} onChange={e=>setCustomerQuery(e.target.value)} placeholder="Search name, phone, city..." className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10 sm:max-w-xs" />
              </div>
              {filteredCustomers.length === 0 ? <p className="py-5 text-gray-500">Koi customer match nahi mila.</p> : <div className="mt-4 space-y-3">{filteredCustomers.map((customer:any) => <div key={customer.phone || customer.customer_name} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition focus:border-emerald-500 focus:outline-none focus:ring-4 focus:ring-emerald-500/10"><div className="flex flex-wrap justify-between gap-2"><b>{customer.customer_name || "Customer"}</b><a className="font-bold text-green-700" href={customer.phone ? "tel:"+customer.phone : "#"}>{customer.phone || "No phone"}</a></div><p className="mt-1 text-sm text-gray-600">{customer.address}, {customer.city} - {customer.pincode}</p><div className="mt-2 flex flex-wrap gap-2 text-xs font-bold"><span className="rounded-full bg-blue-50 px-3 py-1 text-blue-800">{customer.order_count} Orders</span><span className="rounded-full bg-green-50 px-3 py-1 text-green-800">Lifetime Spend: ₹{customer.lifetime_spend.toFixed(2)}</span><span className="rounded-full bg-slate-100 px-3 py-1 text-slate-700">Last Order: {new Date(customer.last_order_at).toLocaleDateString("en-IN")}</span>{customer.order_count > 1 && <span className="rounded-full bg-amber-100 px-3 py-1 text-amber-800">Repeat Customer</span>}</div></div>)}</div>}
            </section>

            <section id="delivery" className="mt-6 rounded-[26px] border border-slate-100 bg-white p-5 shadow-lg shadow-slate-900/[0.04] md:p-7">
              <h2 className="text-xl font-black mb-4">+ Add Delivery Partner</h2>

              <form onSubmit={addPartner} className="grid gap-3 md:grid-cols-2">
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Delivery Partner Name"
                  className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10"
                  required
                />

                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                  placeholder="10 Digit Mobile Number"
                  className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10"
                  required
                />

                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Login Password (8 characters minimum)"
                  className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10"
                  minLength={8}
                  required
                />

                <button
                  disabled={saving}
                  className="rounded-xl bg-gradient-to-r from-emerald-700 to-green-600 p-3 font-bold text-white shadow-md shadow-emerald-900/15 transition hover:-translate-y-0.5 hover:shadow-lg disabled:opacity-50"
                >
                  {saving ? "Adding..." : "Add Delivery Partner"}
                </button>
              </form>
            </section>

            <section id="delivery-cash" className="mt-6 rounded-[26px] border border-amber-100 bg-white p-5 shadow-lg shadow-slate-900/[0.04] md:p-7">
              <h2 className="text-xl font-black">Delivery COD Jama / Reconciliation</h2>
              <p className="mt-1 text-sm text-gray-500">Delivered + Paid COD ko jama rakam se milayein. Online payment cash due mein include nahi hota.</p>
              {cashSummary.length === 0 ? <p className="mt-4 text-sm text-gray-500">Abhi delivery partner ka hisaab nahi hai.</p> : <div className="mt-4 space-y-3">
                {cashSummary.map((p:any) => <div key={p.user_id || p.id} className="rounded-2xl border border-slate-200 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2"><div><b>{p.name}</b><p className="text-xs text-gray-500">{p.phone || "Phone nahi"}</p></div><span className={Number(p.balance)>0?"rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800":"rounded-full bg-green-100 px-3 py-1 text-xs font-bold text-green-800"}>{Number(p.balance)>0?"COD jama baaki":"Hisaab barabar"}</span></div>
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
                    <div className="rounded-lg bg-blue-50 p-2"><b className="block text-sm text-blue-800">₹{Number(p.cod_due).toLocaleString("en-IN")}</b><span className="text-[10px] text-gray-500">COD Collected</span></div>
                    <div className="rounded-lg bg-indigo-50 p-2"><b className="block text-sm text-indigo-800">₹{Number(p.online_paid || 0).toLocaleString("en-IN")}</b><span className="text-[10px] text-gray-500">Online Paid</span></div><div className="rounded-lg bg-green-50 p-2"><b className="block text-sm text-green-800">₹{Number(p.deposited).toLocaleString("en-IN")}</b><span className="text-[10px] text-gray-500">Admin ko Jama</span></div>
                    <div className="rounded-lg bg-amber-50 p-2"><b className="block text-sm text-amber-800">₹{Number(p.balance).toLocaleString("en-IN")}</b><span className="text-[10px] text-gray-500">Baaki COD</span></div>
                    <div className="rounded-lg bg-red-50 p-2"><b className="block text-sm text-red-800">{p.cancelled}</b><span className="text-[10px] text-gray-500">Cancelled Orders</span></div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2"><input type="number" min="0.01" step="0.01" value={cashAmounts[p.user_id] || ""} onChange={e=>setCashAmounts(prev=>({...prev,[p.user_id]:e.target.value}))} placeholder="Jama COD amount ₹" className="min-w-0 flex-1 rounded-lg border p-3 text-sm"/><button disabled={cashBusy===p.user_id} onClick={()=>recordCashDeposit(p.user_id)} className="rounded-lg bg-emerald-700 px-4 py-3 text-sm font-bold text-white disabled:opacity-50">{cashBusy===p.user_id?"Saving...":"Jama Save Karein"}</button></div>
                  {p.daily?.length>0&&<details className="mt-3"><summary className="cursor-pointer text-sm font-bold text-slate-700">Daily COD / Delivered / Cancelled report</summary><div className="mt-2 space-y-2">{p.daily.map((d:any)=><div key={d.date} className="flex flex-wrap justify-between gap-2 rounded-lg bg-slate-50 p-2 text-xs"><b>{d.date}</b><span>COD ₹{Number(d.cod).toLocaleString("en-IN")}</span><span>Online ₹{Number(d.online || 0).toLocaleString("en-IN")}</span><span>Delivered {d.delivered}</span><span>Cancelled {d.cancelled}</span></div>)}</div></details>}
                </div>)}
              </div>}
            </section>

            <section className="mt-6 rounded-[26px] border border-slate-100 bg-white p-5 shadow-lg shadow-slate-900/[0.04] md:p-7">
              <h2 className="text-xl font-black">
                Delivery Partners ({partners.length})
              </h2>

              <div id="orders" className="mt-6 border-t border-slate-100 pt-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div><h2 className="text-xl font-black">Order Management</h2><p className="text-sm text-gray-500">Active: {activeOrders.length} · Completed & paid: {archivedOrders.length} · Cancelled: {cancelledOrders.length} · Auto-check every 10 seconds</p></div>
                  <div className="flex flex-wrap gap-2"><button onClick={enableOrderNotifications} className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-bold text-amber-900">{notificationPermission === "granted" ? "🔔 Notifications ON" : "🔔 Enable Notifications"}</button><button onClick={exportOrders} disabled={!filteredOrders.length} className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-bold text-white disabled:opacity-40">Export Excel (CSV)</button><button onClick={() => loadOrders(token)} className="rounded-lg border bg-white px-3 py-2 text-sm font-bold">↻ Refresh</button></div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2"><button onClick={()=>setOrderView("active")} className={`rounded-lg px-4 py-2 text-sm font-bold ${orderView==="active"?"bg-green-700 text-white":"border bg-white"}`}>Active Orders ({activeOrders.length})</button><button onClick={()=>setOrderView("archived")} className={`rounded-lg px-4 py-2 text-sm font-bold ${orderView==="archived"?"bg-slate-800 text-white":"border bg-white"}`}>Completed & Paid ({archivedOrders.length})</button><button onClick={()=>setOrderView("cancelled")} className={`rounded-lg px-4 py-2 text-sm font-bold ${orderView==="cancelled"?"bg-red-700 text-white":"border bg-white"}`}>Cancelled ({cancelledOrders.length})</button></div><p className="mt-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Delivered + Paid orders Completed & Paid mein aur Cancelled orders Cancelled section mein chale jayenge. Dono Active list se hatkar record mein safe rahenge.</p><div className="mt-4 grid gap-3 rounded-2xl bg-slate-50 p-3 sm:grid-cols-3">
                  <input value={orderQuery} onChange={e=>setOrderQuery(e.target.value)} placeholder="Search order, customer, mobile, address..." className="rounded-xl border border-slate-200 bg-white p-3 text-sm outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 sm:col-span-1"/>
                  <select value={orderStatusFilter} onChange={e=>setOrderStatusFilter(e.target.value)} className="rounded-xl border border-slate-200 bg-white p-3 text-sm outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"><option value="all">All order statuses</option>{["pending","Accepted","Delivered","Cancelled"].map(s=><option key={s} value={s}>{s}</option>)}</select>
                  <select value={paymentFilter} onChange={e=>setPaymentFilter(e.target.value)} className="rounded-xl border border-slate-200 bg-white p-3 text-sm outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"><option value="all">All payment statuses</option><option value="pending">Payment pending</option><option value="paid">Paid</option><option value="failed">Failed</option></select>
                </div>
                {filteredOrders.length===0 ? <div className="mt-4 rounded-xl border border-dashed bg-white p-8 text-center text-sm text-gray-500">{orderView==="archived"?"Abhi koi Delivered + Paid order archive mein nahi hai.":orderView==="cancelled"?"Abhi koi cancelled order nahi hai.":"Koi active order nahi hai."}</div> : filteredOrders.map(order => <article key={order.id} className="mt-3 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-md shadow-slate-900/[0.04] transition hover:shadow-lg">
                  <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-xs font-semibold text-gray-500">ORDER · {new Date(order.created_at).toLocaleString("en-IN")}</p><b>AD-{order.id.replace(/-/g,"").slice(0,10).toUpperCase()}</b></div><b className="text-lg text-green-800">₹{Number(order.total_amount ?? order.total ?? 0).toLocaleString("en-IN")}</b></div>
                  <p className="mt-2 font-bold">{order.customer_name} · {order.phone}</p>
                  <button onClick={()=>printCustomerBill(order)} className="mt-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-800">🧾 Customer Bill / QR Print</button><p className="text-sm text-gray-600">{order.address}, {order.city} - {order.pincode}</p>
                  <div className="mt-3 rounded-xl border border-slate-100 bg-slate-50/80 p-4">{(order.items||[]).map((item:any,i:number)=><div key={i} className="flex justify-between gap-3 py-1 text-sm"><span>{item.name} × {item.quantity}</span><b>₹{Number(item.subtotal||0).toLocaleString("en-IN")}</b></div>)}</div>
                  <div className="mt-3 flex flex-wrap gap-2 text-sm"><span className={`rounded-full px-3 py-1 font-bold ${String(order.order_status).toLowerCase()==="delivered"?"bg-green-100 text-green-800":String(order.order_status).toLowerCase()==="cancelled"?"bg-red-100 text-red-800":"bg-blue-100 text-blue-800"}`}>Order: {order.order_status || "Pending"}</span><span className={`rounded-full px-3 py-1 font-bold ${String(order.payment_status).toLowerCase()==="paid"?"bg-green-100 text-green-800":"bg-orange-100 text-orange-800"}`}>Payment: {String(order.payment_status || "pending").toLowerCase()==="paid"?"PAID ✓":"PAYMENT DUE"} · {order.payment_method || "—"}</span></div>
                  <select value={order.delivery_partner_id||""} disabled={orderBusy===order.id} onChange={e=>updateOrder(order.id,{delivery_partner_id:e.target.value||null})} className="mt-3 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"><option value="">Assign Delivery Partner</option>{partners.filter(p=>p.active).map(p=><option key={p.id} value={p.user_id || p.id}>{p.name} - {p.phone}</option>)}</select>{order.delivery_partner_id&&<p className="mt-2 text-sm font-semibold text-emerald-700">Delivery Boy: {order.delivery_partner_name || partners.find((p:any)=>(p.user_id)===order.delivery_partner_id)?.name || "Assigned"}{order.delivery_partner_phone ? " · "+order.delivery_partner_phone : ""}</p>}
                  <div className="mt-3 flex flex-wrap gap-2">{String(order.order_status||"pending").toLowerCase()==="pending"&&<button disabled={orderBusy===order.id} onClick={()=>updateOrder(order.id,{order_status:"Accepted"})} className="rounded-lg bg-green-700 px-4 py-2 text-xs font-bold text-white">Accept Order</button>}{String(order.order_status||"").toLowerCase()==="accepted"&&<button disabled={orderBusy===order.id} onClick={()=>{const choice=window.prompt("Payment confirm karein:\\nCOD = Cash mila\\nOnline = Online Payment mila");const method=String(choice||"").trim().toLowerCase();if(method==="1"||method==="cod")updateOrder(order.id,{order_status:"Delivered",payment_status:"paid",payment_method:"COD"});else if(method==="2"||method==="online")updateOrder(order.id,{order_status:"Delivered",payment_status:"paid",payment_method:"Online"});else if(choice!==null)window.alert("COD ya Online likhein.");}} className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white">Delivered · Confirm Payment</button>}{!["Delivered","Cancelled"].includes(order.order_status)&&<button disabled={orderBusy===order.id} onClick={()=>{if(window.confirm("Is order ko cancel karna hai?"))updateOrder(order.id,{order_status:"Cancelled"});}} className="rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-700 disabled:opacity-40">Cancel Order</button>}</div>
                </article>)}
              </div>

              {partners.map((partner) => (
                <div key={partner.id} className="mt-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-5">
                  <div className="flex justify-between flex-wrap gap-2">
                    <div>
                      <h3 className="font-bold">{partner.name}</h3>
                      <p className="text-gray-500">{partner.phone}</p>
                    </div>

                    <span className={partner.active ? "text-green-700 font-bold" : "text-red-600 font-bold"}>
                      {partner.active ? "Active" : "Disabled"}
                    </span>
                  </div>

                  <div className="flex gap-2 flex-wrap mt-3">
                    <button
                      onClick={() => togglePartner(partner)}
                      className="bg-blue-600 text-white rounded-lg px-4 py-2"
                    >
                      {partner.active ? "Disable" : "Enable"}
                    </button>

                    <button
                      onClick={() => changePartnerPassword(partner)}
                      className="bg-orange-600 text-white rounded-lg px-4 py-2"
                    >
                      Change Password
                    </button>
                  </div>
                </div>
              ))}
            </section>
          </>
        )}

      </div>
    </main>
  );
}
