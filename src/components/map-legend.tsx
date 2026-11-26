"use client";

import type { Chain } from "@/lib/types/store";
import { ALL_CHAINS, CHAIN_COLORS } from "@/lib/types/store";

interface Props {
  countsPerChain: Record<string, number>;
  activeCount: number;
  closedCount: number;
  unknownCount: number;
}

export function MapLegend({ countsPerChain, activeCount, closedCount, unknownCount }: Props) {
  return (
    <div className="absolute bottom-3 right-3 z-[1000] bg-background/95 backdrop-blur border border-border rounded-lg shadow-lg p-3 max-w-[230px]">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground mb-2">
        Chains
      </div>
      <div className="space-y-1">
        {ALL_CHAINS.map((c) => {
          const n = countsPerChain[c] || 0;
          if (n === 0) return null;
          return (
            <div key={c} className="flex items-center gap-2 text-[11px]">
              <span
                className="h-2.5 w-2.5 rounded-full shrink-0"
                style={{ background: CHAIN_COLORS[c as Chain] }}
                aria-hidden
              />
              <span className="flex-1 truncate">{c}</span>
              <span className="tabular-nums text-muted-foreground">{n.toLocaleString()}</span>
            </div>
          );
        })}
      </div>
      <div className="mt-2 pt-2 border-t border-border text-[10px] text-muted-foreground space-y-0.5">
        <div className="flex justify-between">
          <span className="text-emerald-700">● Active</span>
          <span className="tabular-nums">{activeCount.toLocaleString()}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-rose-700">● Closed</span>
          <span className="tabular-nums">{closedCount.toLocaleString()}</span>
        </div>
        <div className="flex justify-between">
          <span>● Unknown</span>
          <span className="tabular-nums">{unknownCount.toLocaleString()}</span>
        </div>
      </div>
    </div>
  );
}
