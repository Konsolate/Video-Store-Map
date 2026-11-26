"use client";

import { useMemo, useState } from "react";
import {
  Search, Plus, X, MapPin, Filter, ChevronDown, ChevronRight,
} from "lucide-react";
import type { StoreDTO, Chain } from "@/lib/types/store";
import { ALL_CHAINS, CHAIN_COLORS } from "@/lib/types/store";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";

type ActiveFilter = "all" | "active" | "inactive" | "unknown";

interface Props {
  stores: StoreDTO[];
  countsPerChain: Record<string, number>;
  totalStores: number;
  visibleCount: number;
  /** Set of store ids that match the current search */
  matchedIds: Set<string>;
  selectedChainFilter: Set<Chain>;
  onSelectedChainFilterChange: (next: Set<Chain>) => void;
  activeFilter: ActiveFilter;
  onActiveFilterChange: (f: ActiveFilter) => void;
  onSearchChange: (q: string) => void;
  search: string;
  onAddStore: () => void;
  onFocusStore: (id: string) => void;
}

function activeBadge(active: boolean | null) {
  if (active === true)
    return <span className="text-[10px] text-emerald-700">● Active</span>;
  if (active === false)
    return <span className="text-[10px] text-rose-700">● Closed</span>;
  return <span className="text-[10px] text-muted-foreground">● Unknown</span>;
}

export function StoreSidebar({
  stores,
  countsPerChain,
  totalStores,
  visibleCount,
  matchedIds,
  selectedChainFilter,
  onSelectedChainFilterChange,
  activeFilter,
  onActiveFilterChange,
  onSearchChange,
  search,
  onAddStore,
  onFocusStore,
}: Props) {
  const [showChains, setShowChains] = useState(true);
  const [showResults, setShowResults] = useState(true);

  const filteredStores = useMemo(() => {
    return stores
      .filter((s) => {
        if (matchedIds.size > 0 && !matchedIds.has(s.id)) return false;
        if (selectedChainFilter.size > 0 && !selectedChainFilter.has(s.chain as Chain)) return false;
        if (activeFilter === "active" && s.active !== true) return false;
        if (activeFilter === "inactive" && s.active !== false) return false;
        if (activeFilter === "unknown" && s.active !== null) return false;
        return true;
      })
      .slice(0, 200);
  }, [stores, matchedIds, selectedChainFilter, activeFilter]);

  function toggleChain(c: Chain) {
    const next = new Set(selectedChainFilter);
    if (next.has(c)) next.delete(c);
    else next.add(c);
    onSelectedChainFilterChange(next);
  }

  function clearAll() {
    onSelectedChainFilterChange(new Set());
    onActiveFilterChange("all");
    onSearchChange("");
  }

  return (
    <div className="flex h-full flex-col bg-background">
      {/* Header */}
      <div className="px-4 py-3 border-b border-border">
        <div className="flex items-center justify-between gap-2 mb-1">
          <div>
            <h1 className="text-base font-semibold leading-tight">
              Blockbuster Worldwide Map
            </h1>
            <p className="text-[11px] text-muted-foreground">
              {totalStores.toLocaleString()} stores · {visibleCount.toLocaleString()} shown
            </p>
          </div>
          <Button size="sm" onClick={onAddStore} className="h-8">
            <Plus className="h-4 w-4 mr-1" /> Add
          </Button>
        </div>
      </div>

      {/* Search */}
      <div className="px-4 py-3 border-b border-border">
        <div className="relative">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search city, country, address, store #…"
            className="pl-8 pr-8 h-9"
          />
          {search && (
            <button
              onClick={() => onSearchChange("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              aria-label="Clear search"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        {matchedIds.size > 0 && (
          <div className="mt-1 text-[11px] text-muted-foreground">
            {matchedIds.size.toLocaleString()} matches highlighted on map
          </div>
        )}
      </div>

      <ScrollArea className="flex-1 thin-scroll">
        <div className="px-4 py-3 space-y-4">
          {/* Active filter */}
          <div>
            <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground mb-1.5">
              Status
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {([
                { v: "all", label: "All" },
                { v: "active", label: "Active" },
                { v: "inactive", label: "Closed" },
                { v: "unknown", label: "Unknown" },
              ] as { v: ActiveFilter; label: string }[]).map((opt) => (
                <Button
                  key={opt.v}
                  size="sm"
                  variant={activeFilter === opt.v ? "secondary" : "outline"}
                  className="h-7 text-[11px]"
                  onClick={() => onActiveFilterChange(opt.v)}
                >
                  {opt.label}
                </Button>
              ))}
            </div>
          </div>

          {/* Chains */}
          <div>
            <button
              onClick={() => setShowChains((v) => !v)}
              className="flex items-center justify-between w-full mb-1.5"
            >
              <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground flex items-center gap-1">
                <Filter className="h-3 w-3" /> Chains
              </span>
              {showChains ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
            </button>
            {showChains && (
              <div className="space-y-1">
                {ALL_CHAINS.map((c) => {
                  const n = countsPerChain[c] || 0;
                  const on = selectedChainFilter.size === 0 || selectedChainFilter.has(c);
                  const color = CHAIN_COLORS[c];
                  return (
                    <label
                      key={c}
                      className={cn(
                        "flex items-center gap-2 px-2 py-1.5 rounded-md cursor-pointer text-[12px] hover:bg-muted/60",
                        !on && "opacity-50",
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() => toggleChain(c)}
                        className="h-3 w-3 accent-foreground"
                      />
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ background: color }}
                        aria-hidden
                      />
                      <span className="flex-1 truncate">{c}</span>
                      <span className="text-[10px] text-muted-foreground tabular-nums">
                        {n.toLocaleString()}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {/* Search results */}
          {matchedIds.size > 0 && (
            <div>
              <button
                onClick={() => setShowResults((v) => !v)}
                className="flex items-center justify-between w-full mb-1.5"
              >
                <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground flex items-center gap-1">
                  <MapPin className="h-3 w-3" /> Matches ({matchedIds.size.toLocaleString()})
                </span>
                {showResults ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
              </button>
              {showResults && (
                <div className="space-y-1 max-h-72 overflow-y-auto thin-scroll pr-1">
                  {filteredStores.slice(0, 100).map((s) => (
                    <button
                      key={s.id}
                      onClick={() => onFocusStore(s.id)}
                      className="w-full text-left px-2 py-1.5 rounded-md hover:bg-muted/60 group"
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{ background: CHAIN_COLORS[s.chain as Chain] || "#888" }}
                          aria-hidden
                        />
                        <span className="text-[12px] font-medium truncate flex-1">
                          {s.chain} – {s.city}
                        </span>
                        {activeBadge(s.active)}
                      </div>
                      <div className="text-[10px] text-muted-foreground truncate pl-3.5">
                        {[s.address, s.state, s.country].filter(Boolean).join(", ")}
                      </div>
                    </button>
                  ))}
                  {matchedIds.size > 100 && (
                    <div className="text-[10px] text-muted-foreground text-center py-1">
                      Showing first 100 — zoom or refine search to see more.
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Reset */}
          {(selectedChainFilter.size > 0 || activeFilter !== "all" || search) && (
            <Button size="sm" variant="ghost" onClick={clearAll} className="w-full h-8 text-[11px]">
              <X className="h-3 w-3 mr-1" /> Clear filters
            </Button>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
