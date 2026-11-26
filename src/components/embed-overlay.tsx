"use client";

import { useMemo, useState } from "react";
import { Search, Plus, X, ExternalLink } from "lucide-react";
import type { StoreDTO, Chain } from "@/lib/types/store";
import { ALL_CHAINS, CHAIN_COLORS } from "@/lib/types/store";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type ActiveFilter = "all" | "active" | "inactive" | "unknown";

interface Props {
  stores: StoreDTO[];
  countsPerChain: Record<string, number>;
  totalStores: number;
  visibleCount: number;
  matchedIds: Set<string>;
  selectedChainFilter: Set<Chain>;
  onSelectedChainFilterChange: (next: Set<Chain>) => void;
  activeFilter: ActiveFilter;
  onActiveFilterChange: (f: ActiveFilter) => void;
  onSearchChange: (q: string) => void;
  search: string;
  onAddStore: () => void;
  onFocusStore: (id: string) => void;
  fullAppUrl?: string;
}

function activeBadge(active: boolean | null) {
  if (active === true) return "text-emerald-600";
  if (active === false) return "text-rose-600";
  return "text-muted-foreground";
}

/**
 * Compact floating overlay UI for iframe embedding (e.g., Fandom wiki).
 * Renders a single horizontal control bar at the top of the map.
 */
export function EmbedOverlay({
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
  fullAppUrl,
}: Props) {
  const [showResults, setShowResults] = useState(true);

  const matchedStores = useMemo(() => {
    return stores
      .filter((s) => {
        if (matchedIds.size > 0 && !matchedIds.has(s.id)) return false;
        if (selectedChainFilter.size > 0 && !selectedChainFilter.has(s.chain as Chain)) return false;
        if (activeFilter === "active" && s.active !== true) return false;
        if (activeFilter === "inactive" && s.active !== false) return false;
        if (activeFilter === "unknown" && s.active !== null) return false;
        return true;
      })
      .slice(0, 50);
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

  const hasFilters = selectedChainFilter.size > 0 || activeFilter !== "all" || search;

  // Single-chain quick select via dropdown
  function pickChain(value: string) {
    if (value === "all") {
      onSelectedChainFilterChange(new Set());
    } else {
      onSelectedChainFilterChange(new Set([value as Chain]));
    }
  }
  const currentChainValue = selectedChainFilter.size === 1
    ? Array.from(selectedChainFilter)[0]
    : selectedChainFilter.size === 0
      ? "all"
      : "multi";

  return (
    <>
      {/* Top floating control bar */}
      <div className="absolute top-2 left-2 right-2 z-[1000] flex flex-wrap items-center gap-2 bg-background/95 backdrop-blur border border-border rounded-lg shadow-sm px-2 py-1.5">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search city, country, store #…"
            className="pl-7 pr-6 h-8 text-xs"
          />
          {search && (
            <button
              onClick={() => onSearchChange("")}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <Select value={currentChainValue} onValueChange={pickChain}>
          <SelectTrigger className="h-8 w-[140px] text-xs">
            <SelectValue placeholder="All chains" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All chains ({totalStores.toLocaleString()})</SelectItem>
            {ALL_CHAINS.map((c) => (
              <SelectItem key={c} value={c}>
                {c} ({(countsPerChain[c] || 0).toLocaleString()})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={activeFilter} onValueChange={(v) => onActiveFilterChange(v as ActiveFilter)}>
          <SelectTrigger className="h-8 w-[100px] text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All status</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="inactive">Closed</SelectItem>
            <SelectItem value="unknown">Unknown</SelectItem>
          </SelectContent>
        </Select>

        {hasFilters && (
          <Button size="sm" variant="ghost" onClick={clearAll} className="h-8 px-2 text-xs">
            <X className="h-3 w-3 mr-1" /> Clear
          </Button>
        )}

        <div className="ml-auto flex items-center gap-1">
          <span className="text-[10px] text-muted-foreground tabular-nums hidden sm:inline">
            {visibleCount.toLocaleString()} / {totalStores.toLocaleString()}
          </span>
          <Button size="sm" onClick={onAddStore} className="h-8 px-2 text-xs">
            <Plus className="h-3.5 w-3.5 mr-1" /> Add
          </Button>
          {fullAppUrl && (
            <a
              href={fullAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center h-8 w-8 rounded-md border border-border hover:bg-muted"
              aria-label="Open full map in new tab"
              title="Open full map in new tab"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      </div>

      {/* Search results panel (only when there are matches) */}
      {matchedIds.size > 0 && (
        <div className="absolute top-12 left-2 z-[999] bg-background/95 backdrop-blur border border-border rounded-lg shadow-sm max-w-[280px] max-h-[60vh] overflow-hidden flex flex-col">
          <div className="flex items-center justify-between px-2 py-1 border-b border-border">
            <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              {matchedIds.size.toLocaleString()} matches
            </span>
            <button
              onClick={() => setShowResults((v) => !v)}
              className="text-[10px] text-muted-foreground hover:text-foreground"
            >
              {showResults ? "Hide" : "Show"}
            </button>
          </div>
          {showResults && (
            <div className="overflow-y-auto thin-scroll max-h-[50vh]">
              {matchedStores.map((s) => (
                <button
                  key={s.id}
                  onClick={() => onFocusStore(s.id)}
                  className="w-full text-left px-2 py-1.5 hover:bg-muted/60 border-b border-border/50"
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ background: CHAIN_COLORS[s.chain as Chain] || "#888" }}
                      aria-hidden
                    />
                    <span className="text-[11px] font-medium truncate flex-1">
                      {s.chain} – {s.city}
                    </span>
                    <span className={`text-[9px] ${activeBadge(s.active)}`}>
                      {s.active === true ? "●" : s.active === false ? "●" : "●"}
                    </span>
                  </div>
                  <div className="text-[9px] text-muted-foreground truncate pl-3.5">
                    {[s.address, s.state, s.country].filter(Boolean).join(", ")}
                  </div>
                </button>
              ))}
              {matchedIds.size > matchedStores.length && (
                <div className="text-[9px] text-muted-foreground text-center py-1">
                  + {(matchedIds.size - matchedStores.length).toLocaleString()} more — refine search
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
}
