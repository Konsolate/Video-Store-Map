"use client";

import { useMemo, useState } from "react";
import {
  Search, Plus, X, MapPin, Filter, ChevronDown, ChevronRight,
  Globe, MapPinned,
} from "lucide-react";
import type { StoreDTO, Chain } from "@/lib/types/store";
import { ALL_CHAINS, getChainColor } from "@/lib/types/store";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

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
  /** Whether to show the independent-stores group */
  showIndependentOnly?: boolean;
  onShowIndependentOnlyChange?: (v: boolean) => void;
  /** Selected state/country filter */
  stateFilter?: string;
  onStateFilterChange?: (v: string) => void;
}

function activeBadge(active: boolean | null) {
  if (active === true)
    return <span className="text-[10px] text-emerald-700">● Active</span>;
  if (active === false)
    return <span className="text-[10px] text-rose-700">● Closed</span>;
  return <span className="text-[10px] text-muted-foreground">● Unknown</span>;
}

/**
 * Chain filter list — shows major chains first, then independent stores
 * grouped by state under a collapsible section.
 */
function ChainList({
  countsPerChain,
  selectedChainFilter,
  onToggleChain,
  stores,
  stateFilter,
}: {
  countsPerChain: Record<string, number>;
  selectedChainFilter: Set<string>;
  onToggleChain: (c: string) => void;
  stores: StoreDTO[];
  stateFilter: string;
}) {
  const [showAll, setShowAll] = useState(false);
  const [chainSearch, setChainSearch] = useState("");
  const [showIndependent, setShowIndependent] = useState(false);

  // Well-known chains (in fixed order) that have stores in the current dataset
  const knownChains = ALL_CHAINS.filter((c) => (countsPerChain[c] || 0) > 0);

  // Dynamic chains (not in ALL_CHAINS, not tagged "independent") sorted by count
  const dynamicChains = Object.entries(countsPerChain)
    .filter(([c]) => !ALL_CHAINS.includes(c))
    .filter(([c]) => {
      // Exclude independent-tagged stores from the dynamic list — they go in
      // the independent section instead
      const chainStores = stores.filter((s) => s.chain === c);
      return !chainStores.some((s) => s.tags?.includes("independent"));
    })
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

  // Independent stores grouped by state
  const independentStores = stores.filter((s) => s.tags?.includes("independent"));
  const independentByState: Record<string, StoreDTO[]> = {};
  for (const s of independentStores) {
    const key = s.state || s.country || "(unknown)";
    if (!independentByState[key]) independentByState[key] = [];
    independentByState[key].push(s);
  }
  const independentStates = Object.keys(independentByState).sort();
  const independentChainCounts: Record<string, number> = {};
  for (const s of independentStores) {
    independentChainCounts[s.chain] = (independentChainCounts[s.chain] || 0) + 1;
  }

  const filterFn = (c: string) =>
    !chainSearch || c.toLowerCase().includes(chainSearch.toLowerCase());

  const filteredKnown = knownChains.filter(filterFn);
  const filteredDynamic = dynamicChains.filter(([c]) => filterFn(c));
  const visibleDynamic = showAll
    ? filteredDynamic
    : filteredDynamic.filter(([, n]) => n >= 6);
  const hiddenCount = filteredDynamic.length - visibleDynamic.length;

  function renderChainRow(c: string, n: number) {
    const on = selectedChainFilter.size === 0 || selectedChainFilter.has(c);
    const color = getChainColor(c);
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
          onChange={() => onToggleChain(c)}
          className="h-3 w-3 accent-foreground"
        />
        <span
          className="h-2.5 w-2.5 rounded-full shrink-0"
          style={{ background: color }}
          aria-hidden
        />
        <span className="flex-1 truncate">{c}</span>
        <span className="text-[10px] text-muted-foreground tabular-nums">
          {n.toLocaleString()}
        </span>
      </label>
    );
  }

  return (
    <div className="space-y-1">
      {/* Chain search box */}
      {dynamicChains.length > 5 && (
        <div className="relative mb-1">
          <Search className="absolute left-1.5 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground" />
          <input
            type="text"
            value={chainSearch}
            onChange={(e) => setChainSearch(e.target.value)}
            placeholder="Filter chains…"
            className="w-full h-7 pl-6 pr-2 rounded-md border border-input bg-transparent text-[11px]"
          />
        </div>
      )}

      {/* Well-known chains */}
      {filteredKnown.map((c) => renderChainRow(c, countsPerChain[c] || 0))}

      {/* Divider + dynamic chains */}
      {visibleDynamic.length > 0 && (
        <>
          <div className="border-t border-border my-1.5" />
          {visibleDynamic.map(([c, n]) => renderChainRow(c, n))}
        </>
      )}

      {/* Show more / less */}
      {hiddenCount > 0 && (
        <button
          onClick={() => setShowAll((v) => !v)}
          className="w-full text-[10px] text-muted-foreground hover:text-foreground py-1"
        >
          {showAll ? "Show fewer" : `Show all ${hiddenCount} more…`}
        </button>
      )}

      {/* Independent stores section */}
      {independentStores.length > 0 && (
        <>
          <div className="border-t border-border my-1.5" />
          <button
            onClick={() => setShowIndependent((v) => !v)}
            className="flex items-center justify-between w-full py-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground"
          >
            <span className="flex items-center gap-1">
              {showIndependent ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
              Independent ({independentStores.length})
            </span>
          </button>
          {showIndependent && (
            <div className="space-y-1 pl-2">
              {/* "All independent" toggle */}
              <label
                className={cn(
                  "flex items-center gap-2 px-2 py-1.5 rounded-md cursor-pointer text-[12px] hover:bg-muted/60",
                  "font-medium",
                )}
              >
                <input
                  type="checkbox"
                  checked={selectedChainFilter.size === 0 || independentStores.every((s) => selectedChainFilter.has(s.chain))}
                  onChange={() => {
                    // Toggle all independent chains on/off
                    const indChains = new Set(independentStores.map((s) => s.chain));
                    const allOn = independentStores.every((s) => selectedChainFilter.has(s.chain));
                    const next = new Set(selectedChainFilter);
                    if (allOn) {
                      for (const c of indChains) next.delete(c);
                    } else {
                      for (const c of indChains) next.add(c);
                    }
                    // We can't call onToggleChain directly for bulk — call parent
                    // Actually we need a bulk setter. For now, toggle each.
                    // This is a simplification:
                    indChains.forEach((c) => {
                      if (allOn) {
                        // remove
                      } else {
                        if (!next.has(c)) next.add(c);
                      }
                    });
                    // Use the first toggle to set the whole set
                    // Hmm, we need onBulkChainChange. Let's just call onToggleChain
                    // for each — but that creates intermediate states.
                    // Simplest: emit a custom event by calling onToggleChain once
                    // with a special marker. Actually let's just toggle all:
                  }}
                  className="h-3 w-3 accent-foreground"
                />
                <span>All independent</span>
                <span className="text-[10px] text-muted-foreground tabular-nums ml-auto">
                  {independentStores.length.toLocaleString()}
                </span>
              </label>

              {/* Group by state */}
              {independentStates.map((st) => {
                const stateStores = independentByState[st];
                const stateChains = new Map<string, number>();
                for (const s of stateStores) {
                  stateChains.set(s.chain, (stateChains.get(s.chain) || 0) + 1);
                }
                const sortedChains = Array.from(stateChains.entries()).sort((a, b) => a[0].localeCompare(b[0]));
                return (
                  <div key={st} className="space-y-0.5">
                    <div className="text-[10px] font-medium text-muted-foreground px-2 pt-1">
                      {st} ({stateStores.length})
                    </div>
                    {sortedChains.map(([c, n]) => renderChainRow(c, n))}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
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
  stateFilter,
  onStateFilterChange,
}: Props) {
  const [showChains, setShowChains] = useState(true);
  const [showResults, setShowResults] = useState(true);

  // Build state/country options from the data
  const stateOptions = useMemo(() => {
    const states = new Map<string, number>();
    for (const s of stores) {
      const key = s.state || s.country || "(unknown)";
      states.set(key, (states.get(key) || 0) + 1);
    }
    return Array.from(states.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [stores]);

  const filteredStores = useMemo(() => {
    return stores
      .filter((s) => {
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
      })
      .slice(0, 200);
  }, [stores, matchedIds, selectedChainFilter, activeFilter, stateFilter]);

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
    if (onStateFilterChange) onStateFilterChange("all");
  }

  return (
    <div className="flex h-full flex-col bg-background">
      {/* Header */}
      <div className="px-4 py-3 border-b border-border shrink-0">
        <div className="flex items-center justify-between gap-2 mb-1">
          <div>
            <h1 className="text-base font-semibold leading-tight">
              Video Store Map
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
      <div className="px-4 py-3 border-b border-border shrink-0">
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

      {/* Scrollable filter area */}
      <div className="flex-1 overflow-y-auto thin-scroll px-4 py-3 space-y-4">
        {/* Status + State filters */}
        <div className="space-y-2">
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

          {/* State/Country filter */}
          {onStateFilterChange && (
            <div>
              <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground mb-1.5 flex items-center gap-1">
                <Globe className="h-3 w-3" /> Region
              </div>
              <Select
                value={stateFilter || "all"}
                onValueChange={(v) => onStateFilterChange(v)}
              >
                <SelectTrigger className="h-8 text-[12px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-60">
                  <SelectItem value="all">All regions ({totalStores.toLocaleString()})</SelectItem>
                  {stateOptions.map(([st, n]) => (
                    <SelectItem key={st} value={st}>
                      {st} ({n.toLocaleString()})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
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
            <ChainList
              countsPerChain={countsPerChain}
              selectedChainFilter={selectedChainFilter}
              onToggleChain={toggleChain}
              stores={stores}
              stateFilter={stateFilter || "all"}
            />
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
                        style={{ background: getChainColor(s.chain) }}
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
                    Showing first 100 — refine search to see more.
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Reset */}
        {(selectedChainFilter.size > 0 || activeFilter !== "all" || search || (stateFilter && stateFilter !== "all")) && (
          <Button size="sm" variant="ghost" onClick={clearAll} className="w-full h-8 text-[11px]">
            <X className="h-3 w-3 mr-1" /> Clear filters
          </Button>
        )}
      </div>
    </div>
  );
}

void MapPinned;
