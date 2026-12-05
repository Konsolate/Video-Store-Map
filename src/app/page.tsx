"use client";

import { useCallback, useEffect, useMemo, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";
import { Loader2, AlertCircle, Shield } from "lucide-react";
import type { StoreDTO, Chain } from "@/lib/types/store";
import { ALL_CHAINS } from "@/lib/types/store";
// Note: Chain is now a plain string (88+ distinct chain names in the
// dataset). ALL_CHAINS is only used for URL param pre-validation — any
// string is accepted as a valid chain at runtime.
import {
  fetchStores,
  fetchStats,
  adminSession,
  deleteStore,
  toggleLock,
  type StatsResponse,
} from "@/lib/api";
import { StoreSidebar } from "@/components/store-sidebar";
import { EmbedOverlay } from "@/components/embed-overlay";
import { StoreFormDialog } from "@/components/store-form-dialog";
import { MapLegend } from "@/components/map-legend";
import { useToast } from "@/hooks/use-toast";
import { AdminPanel } from "@/components/admin-panel";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

// Leaflet needs the DOM, so import the map client-only.
const StoreMap = dynamic(
  () => import("@/components/store-map").then((m) => m.StoreMap),
  {
    ssr: false,
    loading: () => (
      <div className="h-full w-full flex items-center justify-center bg-muted/30">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    ),
  },
);

type ActiveFilter = "all" | "active" | "inactive" | "unknown";

function HomeInner() {
  const searchParams = useSearchParams();
  const { toast } = useToast();

  // --- URL params (read once on mount) ---
  // ?embed=true                  → use compact overlay UI instead of sidebar
  // ?chain=Blockbuster           → pre-filter to a single chain
  // ?active=true|false|unknown   → pre-filter by status
  // ?q=Ortonville                → initial search query
  // ?focus=bb-00000              → focus + zoom to a specific store id
  const embedMode = searchParams.get("embed") === "true";
  const initialChain = searchParams.get("chain") as Chain | null;
  const initialActive = searchParams.get("active") as ActiveFilter | null;
  const initialQ = searchParams.get("q") ?? "";
  const initialFocus = searchParams.get("focus");

  const [stores, setStores] = useState<StoreDTO[]>([]);
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState(initialQ);
  const [debouncedSearch, setDebouncedSearch] = useState(initialQ.trim());
  const [matchedIds, setMatchedIds] = useState<Set<string>>(new Set());
  const [selectedChainFilter, setSelectedChainFilter] = useState<Set<Chain>>(() => {
    if (initialChain) {
      // Accept any chain name as a URL param (dataset has 88+ dynamic chains)
      return new Set([initialChain]);
    }
    return new Set();
  });
  const [activeFilter, setActiveFilter] = useState<ActiveFilter>(
    initialActive === "active" || initialActive === "inactive" || initialActive === "unknown"
      ? initialActive
      : "all",
  );
  const [stateFilter, setStateFilter] = useState<string>("all");
  const [focusStoreId, setFocusStoreId] = useState<string | null>(initialFocus || null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingStore, setEditingStore] = useState<StoreDTO | null>(null);

  // Admin state
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminPanelOpen, setAdminPanelOpen] = useState(false);

  // Auto-detect iframe context (treat as embed if inside an iframe, even
  // without ?embed=true, since that's the common wiki case).
  const [inIframe, setInIframe] = useState(false);
  useEffect(() => {
    try {
      setInIframe(window.self !== window.top);
    } catch {
      // Cross-origin iframes throw on access — assume embedded.
      setInIframe(true);
    }
  }, []);
  const useEmbedLayout = embedMode || inIframe;

  // Load all stores + stats + admin session on mount
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const [s, st, admin] = await Promise.all([
          fetchStores(),
          fetchStats(),
          adminSession(),
        ]);
        if (cancelled) return;
        setStores(s);
        setStats(st);
        setIsAdmin(admin);
      } catch (e: any) {
        if (!cancelled) setError(e?.message || "Failed to load stores");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Debounce search
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 220);
    return () => clearTimeout(t);
  }, [search]);

  // Compute matched ids for highlighting
  useEffect(() => {
    if (!debouncedSearch) {
      setMatchedIds(new Set());
      return;
    }
    const q = debouncedSearch.toLowerCase();
    const ids = new Set<string>();
    for (const s of stores) {
      const haystack = [
        s.chain, s.city, s.state, s.country, s.address,
        s.postalCode, s.storeNumber, s.specialty, s.notes,
        s.renamedTo,
      ].filter(Boolean).join(" ").toLowerCase();
      if (haystack.includes(q)) ids.add(s.id);
    }
    setMatchedIds(ids);
  }, [debouncedSearch, stores]);

  // Apply all filters to compute "visible" stores for the map
  const visibleStores = useMemo(() => {
    return stores.filter((s) => {
      if (matchedIds.size > 0 && !matchedIds.has(s.id)) return false;
      if (selectedChainFilter.size > 0 && !selectedChainFilter.has(s.chain as Chain)) return false;
      if (activeFilter === "active" && s.active !== true) return false;
      if (activeFilter === "inactive" && s.active !== false) return false;
      if (activeFilter === "unknown" && s.active !== null) return false;
      if (stateFilter && stateFilter !== "all") {
        const key = s.state || s.country || "(unknown)";
        if (key !== stateFilter) return false;
      }
      return true;
    });
  }, [stores, matchedIds, selectedChainFilter, activeFilter, stateFilter]);

  const countsPerChain = useMemo(() => {
    const out: Record<string, number> = {};
    for (const s of stores) out[s.chain] = (out[s.chain] || 0) + 1;
    return out;
  }, [stores]);

  const statusCounts = useMemo(() => {
    let active = 0, closed = 0, unknown = 0;
    for (const s of stores) {
      if (s.active === true) active++;
      else if (s.active === false) closed++;
      else unknown++;
    }
    return { active, closed, unknown };
  }, [stores]);

  const handleEdit = useCallback((s: StoreDTO) => {
    setEditingStore(s);
    setFormOpen(true);
  }, []);

  const handleUpdated = useCallback((updated: StoreDTO) => {
    setStores((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
  }, []);

  const handleSaved = useCallback((s: StoreDTO, isNew: boolean) => {
    if (isNew) {
      setStores((prev) => [...prev, s]);
    } else {
      setStores((prev) => prev.map((x) => (x.id === s.id ? s : x)));
    }
  }, []);

  const handleFocusStore = useCallback((id: string) => {
    setFocusStoreId(id);
    setTimeout(() => setFocusStoreId((cur) => (cur === id ? null : cur)), 1500);
  }, []);

  const highlightIds = matchedIds;

  // Build the "open full map" URL for the embed overlay's external link.
  const fullAppUrl = typeof window !== "undefined" ? window.location.origin : "";

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-background">
      {/* Sidebar — only in full layout (desktop) */}
      {!useEmbedLayout && (
        <aside className="w-[340px] shrink-0 border-r border-border hidden md:block">
          <StoreSidebar
            stores={stores}
            countsPerChain={countsPerChain}
            totalStores={stats?.totalStores ?? stores.length}
            visibleCount={visibleStores.length}
            matchedIds={matchedIds}
            selectedChainFilter={selectedChainFilter}
            onSelectedChainFilterChange={setSelectedChainFilter}
            activeFilter={activeFilter}
            onActiveFilterChange={setActiveFilter}
            onSearchChange={setSearch}
            search={search}
            onAddStore={() => { setEditingStore(null); setFormOpen(true); }}
            onFocusStore={handleFocusStore}
            stateFilter={stateFilter}
            onStateFilterChange={setStateFilter}
          />
        </aside>
      )}

      {/* Mobile search bar — only in full layout */}
      {!useEmbedLayout && (
        <div className="md:hidden absolute top-0 left-0 right-0 z-[1100] bg-background border-b border-border p-2">
          <div className="flex gap-2">
            <input
              className="flex-1 h-9 rounded-md border border-input bg-background px-3 text-sm"
              placeholder="Search stores…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Button
              size="sm"
              onClick={() => { setEditingStore(null); setFormOpen(true); }}
              className="h-9"
            >
              Add
            </Button>
          </div>
        </div>
      )}

      {/* Map area — fills remaining space edge-to-edge. */}
      <main className="flex-1 relative">
        {error && (
          <div className="absolute inset-0 flex items-center justify-center p-6">
            <Alert variant="destructive" className="max-w-md">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Failed to load</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          </div>
        )}

        {!error && (
          <>
            {loading ? (
              <div className="absolute inset-0 flex items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                <span className="ml-2 text-sm text-muted-foreground">
                  Loading {stores.length === 0 ? "11,448" : ""} stores…
                </span>
              </div>
            ) : (
              <div className="absolute inset-0 overflow-hidden">
                <StoreMap
                  stores={visibleStores}
                  highlightedIds={highlightIds}
                  onEdit={handleEdit}
                  onUpdated={handleUpdated}
                  onDelete={async (id) => {
                    try {
                      await deleteStore(id);
                      toast({ title: "Deleted", description: id });
                      setStores((prev) => prev.filter((s) => s.id !== id));
                    } catch (e: any) {
                      toast({ title: "Delete failed", description: e?.message, variant: "destructive" });
                    }
                  }}
                  onToggleLock={async (id, locked) => {
                    try {
                      await toggleLock(id, locked);
                      setStores((prev) => prev.map((s) => s.id === id ? { ...s, locked: !locked } : s));
                    } catch {
                      // ignore
                    }
                  }}
                  isAdmin={isAdmin}
                  focusStoreId={focusStoreId}
                  bbox={stats?.bbox ?? null}
                />
              </div>
            )}

            {/* Embed overlay UI (compact floating controls) */}
            {!loading && useEmbedLayout && (
              <EmbedOverlay
                stores={stores}
                countsPerChain={countsPerChain}
                totalStores={stats?.totalStores ?? stores.length}
                visibleCount={visibleStores.length}
                matchedIds={matchedIds}
                selectedChainFilter={selectedChainFilter}
                onSelectedChainFilterChange={setSelectedChainFilter}
                activeFilter={activeFilter}
                onActiveFilterChange={setActiveFilter}
                onSearchChange={setSearch}
                search={search}
                onAddStore={() => { setEditingStore(null); setFormOpen(true); }}
                onFocusStore={handleFocusStore}
                fullAppUrl={fullAppUrl}
              />
            )}

            {/* Legend (smaller in embed mode) */}
            {!loading && stats && !useEmbedLayout && (
              <MapLegend
                countsPerChain={countsPerChain}
                activeCount={statusCounts.active}
                closedCount={statusCounts.closed}
                unknownCount={statusCounts.unknown}
              />
            )}

            {/* Admin button (top-left, floating) */}
            {!loading && (
              <Button
                size="sm"
                variant={isAdmin ? "secondary" : "outline"}
                className="absolute top-2 left-2 z-[1000] h-8 shadow-sm"
                onClick={() => setAdminPanelOpen(true)}
              >
                <Shield className={`h-3.5 w-3.5 mr-1 ${isAdmin ? "text-primary" : ""}`} />
                {isAdmin ? "Admin" : "Admin"}
              </Button>
            )}
          </>
        )}
      </main>

      {/* Add/Edit dialog */}
      <StoreFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        store={editingStore}
        onSaved={handleSaved}
      />

      {/* Admin panel */}
      <AdminPanel
        open={adminPanelOpen}
        onOpenChange={setAdminPanelOpen}
        isAdmin={isAdmin}
        onAdminChange={setIsAdmin}
        onStoresChanged={() => {
          // Reload stores after admin actions (delete, merge, lock)
          (async () => {
            try {
              const s = await fetchStores();
              setStores(s);
            } catch (e) {
              // ignore
            }
          })();
        }}
        onFocusStore={handleFocusStore}
        onEditStore={handleEdit}
      />
    </div>
  );
}

export default function Home() {
  return (
    <Suspense fallback={
      <div className="h-screen w-screen flex items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    }>
      <HomeInner />
    </Suspense>
  );
}
