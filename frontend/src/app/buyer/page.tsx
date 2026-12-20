"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { apiRequest } from "@/lib/api";
import { useRole } from "@/lib/role-context";

type PublicShg = { id: string; name: string; slug: string };
export default function BuyerWorkspacePage() {
  const { role, setRole } = useRole(); const [groups, setGroups] = useState<PublicShg[]>([]); const [error, setError] = useState("");
  useEffect(() => { apiRequest<PublicShg[]>("/storefronts").then(setGroups).catch((e) => setError(e.message)); }, []);
  return <main className="mx-auto max-w-5xl space-y-6 p-6"><header className="rounded-3xl bg-canvas-peach p-7"><p className="text-sm uppercase tracking-wide text-accent-terracotta">Shramvati buyer workspace</p><h1 className="mt-2 text-3xl font-bold">Discover SHG storefronts</h1><p className="mt-2">Browse products and order as a buyer. Your existing account session stays active.</p>{role !== "buyer" && <button className="mt-4 rounded-lg border px-3 py-2" onClick={() => setRole("buyer")}>Buy / Order as Buyer</button>}</header>{error && <p role="alert">{error}</p>}<section className="grid gap-4 sm:grid-cols-2">{groups.map((group) => <article key={group.id} className="rounded-2xl border bg-white p-5"><h2 className="text-xl font-semibold">{group.name}</h2><p className="mt-1 text-sm text-ink-body">Public catalog and direct order form</p><Link className="mt-4 inline-block rounded-lg bg-accent-terracotta px-4 py-2 text-white" href={`/shg/${group.slug}`}>Browse storefront</Link></article>)}</section>{!groups.length && !error && <p className="rounded-xl border p-5">Loading SHG storefronts…</p>}</main>;
}
