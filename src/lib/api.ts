// Client-side API helpers for stores.
import type { StoreDTO, StoreImage, Chain } from "@/lib/types/store";

export interface StatsResponse {
  totalStores: number;
  countsPerChain: Record<string, number>;
  bbox: {
    minLat: number | null;
    maxLat: number | null;
    minLng: number | null;
    maxLng: number | null;
  };
  mapBordersPx: { left: number; top: number; right: number; bottom: number };
}

export async function fetchStores(opts?: {
  chain?: Chain | "all";
  active?: "true" | "false";
  q?: string;
  limit?: number;
}): Promise<StoreDTO[]> {
  const params = new URLSearchParams();
  if (opts?.chain && opts.chain !== "all") params.set("chain", opts.chain);
  if (opts?.active) params.set("active", opts.active);
  if (opts?.q) params.set("q", opts.q);
  if (opts?.limit) params.set("limit", String(opts.limit));
  const res = await fetch(`/api/stores?${params.toString()}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`fetchStores: ${res.status}`);
  const data = await res.json();
  return data.stores as StoreDTO[];
}

export async function fetchStats(): Promise<StatsResponse> {
  const res = await fetch("/api/stats", { cache: "no-store" });
  if (!res.ok) throw new Error(`fetchStats: ${res.status}`);
  return res.json();
}

export interface StorePatch {
  chain?: Chain;
  city?: string;
  state?: string;
  country?: string;
  countryCode?: string;
  address?: string;
  postalCode?: string;
  phone?: string;
  storeNumber?: string;
  lat?: number | null;
  lng?: number | null;
  active?: boolean | null;
  openedDate?: string | null;
  renamedDate?: string | null;
  renamedTo?: string | null;
  closedDate?: string | null;
  specialty?: string | null;
  notes?: string | null;
  images?: StoreImage[];
}

export async function patchStore(id: string, patch: StorePatch): Promise<StoreDTO> {
  const res = await fetch(`/api/stores/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  if (!res.ok) throw new Error(`patchStore: ${res.status}`);
  const data = await res.json();
  return data.store;
}

export async function createStore(body: Partial<StoreDTO> & {
  chain: Chain; city: string;
}): Promise<StoreDTO> {
  const res = await fetch("/api/stores", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`createStore: ${res.status}`);
  const data = await res.json();
  return data.store;
}

export async function deleteStore(id: string): Promise<void> {
  const res = await fetch(`/api/stores/${id}`, { method: "DELETE" });
  if (!res.ok) throw new Error(`deleteStore: ${res.status}`);
}

export async function uploadImage(
  id: string,
  file: File,
  caption?: string,
): Promise<{ image: StoreImage; images: StoreImage[] }> {
  const form = new FormData();
  form.append("file", file);
  if (caption) form.append("caption", caption);
  const res = await fetch(`/api/stores/${id}/images`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `uploadImage: ${res.status}`);
  }
  return res.json();
}

export async function deleteImage(storeId: string, imageId: string): Promise<StoreImage[]> {
  const res = await fetch(`/api/stores/${storeId}/images/${imageId}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error(`deleteImage: ${res.status}`);
  const data = await res.json();
  return data.images;
}

// --- Admin API helpers ---

export async function adminLogin(password: string): Promise<boolean> {
  const res = await fetch("/api/admin/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password }),
  });
  return res.ok;
}

export async function adminLogout(): Promise<void> {
  await fetch("/api/admin/logout", { method: "POST" });
}

export async function adminSession(): Promise<boolean> {
  const res = await fetch("/api/admin/session", { cache: "no-store" });
  if (!res.ok) return false;
  const data = await res.json();
  return data.isAdmin === true;
}

export async function fetchDuplicates(): Promise<any> {
  const res = await fetch("/api/admin/duplicates", { cache: "no-store" });
  if (!res.ok) throw new Error(`fetchDuplicates: ${res.status}`);
  return res.json();
}

export async function fetchBroken(): Promise<any> {
  const res = await fetch("/api/admin/broken", { cache: "no-store" });
  if (!res.ok) throw new Error(`fetchBroken: ${res.status}`);
  return res.json();
}

export async function toggleLock(id: string, locked: boolean): Promise<boolean> {
  const res = await fetch(`/api/stores/${id}/lock`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ locked }),
  });
  return res.ok;
}

export async function mergeStores(
  loserId: string,
  targetId: string,
  opts: { carryImages?: boolean; carryNotes?: boolean },
): Promise<any> {
  const res = await fetch(`/api/stores/${loserId}/merge`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      targetId,
      carryImages: opts.carryImages ?? true,
      carryNotes: opts.carryNotes ?? true,
    }),
  });
  if (!res.ok) throw new Error(`mergeStores: ${res.status}`);
  return res.json();
}
