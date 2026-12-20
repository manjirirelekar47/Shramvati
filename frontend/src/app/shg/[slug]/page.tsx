"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { apiRequest } from "@/lib/api";
import { useRole } from "@/lib/role-context";
import { QRCodeSVG } from "qrcode.react";

type CatalogItem = { id: string; title: string; category: string; moq: number; approx_price_min: string; approx_price_max: string; sample_photos: string[] };
type Storefront = { id: string; name: string; slug: string; catalog: CatalogItem[] };

function StorefrontContent() {
  const params = useParams<{ slug: string }>();
  const { role, isAuthenticated } = useRole();
  const [shop, setShop] = useState<Storefront | null>(null);
  const [selected, setSelected] = useState<CatalogItem | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [buyerName, setBuyerName] = useState("");
  const [contact, setContact] = useState("");
  const [deadline, setDeadline] = useState("");
  const [notes, setNotes] = useState("");
  const [budget, setBudget] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { apiRequest<Storefront>(`/storefronts/${params.slug}`).then(setShop).catch(() => setMessage("This SHG storefront could not be found.")); }, [params.slug]);

  async function placeOrder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!shop || !selected) return;
    setBusy(true); setMessage("");
    try {
      await apiRequest("/orders/incoming", { method: "POST", role: isAuthenticated ? role : undefined, body: { order_source: isAuthenticated ? "direct_app" : "storefront_link", item: selected.title, category: selected.category, quantity, target_deadline: deadline, delivery_notes: notes, buyer_contact: contact, buyer_name: buyerName, budget: budget || undefined, reference_photo_url: photoUrl || undefined, shg_slug: shop.slug, buyer_actor_role: isAuthenticated ? (role === "quality_checker" ? "quality_checker" : role) : "buyer" } });
      setMessage("Order request sent. The SHG will review its capacity and fair-cost quote."); setSelected(null);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not send the order request."); }
    finally { setBusy(false); }
  }

  if (!shop) return <main className="mx-auto max-w-5xl p-8"><p>{message || "Loading SHG storefront…"}</p></main>;
  return <main className="mx-auto max-w-5xl space-y-8 px-5 py-10">
    <header className="flex flex-wrap items-center justify-between gap-6 rounded-3xl bg-canvas-peach p-8"><div><p className="text-sm font-semibold uppercase tracking-wide text-accent-terracotta">Public SHG Storefront</p><h1 className="mt-2 text-4xl font-bold text-ink-plum">{shop.name}</h1><p className="mt-2 text-ink-body">Browse the catalog and send an order request. A request is confirmed after the SHG reviews capacity and sends a fair-cost quote.</p><button className="mt-4 rounded-lg border px-4 py-2" onClick={() => navigator.clipboard?.writeText(location.href)}>Copy storefront link</button></div><div className="rounded-xl bg-white p-3 text-center"><QRCodeSVG value={typeof location === "undefined" ? `/shg/${shop.slug}` : location.href} size={112} /><p className="mt-1 text-xs">Scan to open</p></div></header>
    <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{shop.catalog.map((item) => <article key={item.id} className="rounded-2xl border bg-white p-5"><div className="flex gap-2 overflow-auto">{item.sample_photos.map((photo) => <img key={photo} src={photo} alt={item.title} className="h-24 w-24 rounded-xl object-cover" />)}</div><h2 className="mt-4 text-xl font-bold">{item.title}</h2><p className="text-sm text-ink-body">{item.category} · MOQ {item.moq}</p><p className="mt-2 font-semibold">₹{item.approx_price_min} – ₹{item.approx_price_max} per unit</p><button className="mt-4 rounded-xl bg-accent-terracotta px-4 py-2 text-white" onClick={() => { setSelected(item); setQuantity(item.moq); }}>Order</button></article>)}</section>
    {shop.catalog.length === 0 && <p className="rounded-xl border p-6">This SHG has not added catalog items yet.</p>}
    {selected && <form onSubmit={placeOrder} className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"><section className="w-full max-w-lg space-y-3 rounded-2xl bg-white p-6"><h2 className="text-2xl font-bold">Order {selected.title}</h2><label className="block">Quantity<input className="mt-1 w-full rounded-lg border p-2" type="number" min={selected.moq} value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} required /></label><label className="block">Buyer name<input className="mt-1 w-full rounded-lg border p-2" value={buyerName} onChange={(e) => setBuyerName(e.target.value)} required /></label><label className="block">Phone or email<input className="mt-1 w-full rounded-lg border p-2" value={contact} onChange={(e) => setContact(e.target.value)} required /></label><label className="block">Target deadline<input className="mt-1 w-full rounded-lg border p-2" type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} required /></label><label className="block">Approximate budget in INR<input className="mt-1 w-full rounded-lg border p-2" type="number" min="0.01" step="0.01" value={budget} onChange={(e) => setBudget(e.target.value)} /></label><label className="block">Reference photo URL<input className="mt-1 w-full rounded-lg border p-2" type="url" value={photoUrl} onChange={(e) => setPhotoUrl(e.target.value)} /></label><label className="block">Delivery notes<textarea className="mt-1 w-full rounded-lg border p-2" value={notes} onChange={(e) => setNotes(e.target.value)} /></label><div className="flex gap-2"><button disabled={busy} className="rounded-xl bg-accent-terracotta px-4 py-2 text-white">{busy ? "Sending…" : "Send order request"}</button><button type="button" className="rounded-xl border px-4 py-2" onClick={() => setSelected(null)}>Cancel</button></div></section></form>}
    {message && <p role="status" className="rounded-xl bg-white p-4">{message}</p>}
  </main>;
}

export default function ShgStorefrontPage() {
  return <Suspense fallback={<main className="mx-auto max-w-5xl p-8">Loading SHG storefront…</main>}><StorefrontContent /></Suspense>;
}
