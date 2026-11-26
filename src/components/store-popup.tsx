"use client";

import { useState, useEffect } from "react";
import { Pencil, Star, Calendar, Tag, FileText, ImageIcon } from "lucide-react";
import type { StoreDTO } from "@/lib/types/store";
import { CHAIN_COLORS } from "@/lib/types/store";
import { patchStore } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

function fmtDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function activeLabel(active: boolean | null): { text: string; cls: string } {
  if (active === true) return { text: "Active", cls: "bg-emerald-100 text-emerald-700 border-emerald-200" };
  if (active === false) return { text: "Closed", cls: "bg-rose-100 text-rose-700 border-rose-200" };
  return { text: "Unknown", cls: "bg-muted text-muted-foreground border-border" };
}

interface Props {
  store: StoreDTO;
  onEdit: (store: StoreDTO) => void;
  onUpdated?: (store: StoreDTO) => void;
}

export function StorePopupContent({ store, onEdit, onUpdated }: Props) {
  const [active, setActive] = useState<boolean | null>(store.active);
  const [saving, setSaving] = useState(false);
  const [lightbox, setLightbox] = useState<number | null>(null);

  // Sync local state when the store prop changes (e.g., after an edit save).
  useEffect(() => {
    setActive(store.active);
  }, [store.active, store.id]);

  const color = CHAIN_COLORS[store.chain] || "#888";
  const act = activeLabel(active);

  async function toggleActive() {
    const next = active === true ? false : true;
    setActive(next);
    setSaving(true);
    try {
      const updated = await patchStore(store.id, { active: next });
      onUpdated?.(updated);
    } finally {
      setSaving(false);
    }
  }

  const loc = [store.city, store.state, store.country].filter(Boolean).join(", ");

  return (
    <div className="popup-body">
      {/* Header band */}
      <div className="flex items-start gap-2 mb-2">
        <div
          className="mt-1 h-3 w-3 shrink-0 rounded-full"
          style={{ background: color }}
          aria-hidden
        />
        <div className="min-w-0 flex-1">
          <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
            {store.chain}
          </div>
          <div className="font-semibold text-sm leading-tight break-words">
            {store.city || "Unknown city"}
          </div>
          {loc && (
            <div className="text-[11px] text-muted-foreground truncate">{loc}</div>
          )}
        </div>
        <Badge variant="outline" className={`text-[10px] px-1.5 py-0 ${act.cls}`}>
          {act.text}
        </Badge>
      </div>

      {/* Active toggle */}
      <div className="flex items-center justify-between gap-2 mb-2 py-1 px-2 rounded-md bg-muted/50">
        <span className="text-[11px] font-medium flex items-center gap-1">
          <Star className="h-3 w-3" /> Active
        </span>
        <div className="flex items-center gap-1">
          {saving && <span className="text-[10px] text-muted-foreground">saving…</span>}
          <Switch
            checked={active === true}
            onCheckedChange={toggleActive}
            aria-label="Toggle store active state"
          />
        </div>
      </div>

      {/* Image gallery */}
      {store.images.length > 0 && (
        <div className="mb-2">
          <div className="text-[11px] font-medium flex items-center gap-1 mb-1 text-muted-foreground">
            <ImageIcon className="h-3 w-3" /> Images ({store.images.length})
          </div>
          <div className="flex gap-1 overflow-x-auto thin-scroll pb-1">
            {store.images.map((img, i) => (
              <button
                key={i}
                onClick={() => setLightbox(i)}
                className="relative shrink-0 h-14 w-20 rounded-md overflow-hidden border border-border hover:ring-2 hover:ring-primary/40"
              >
                <img
                  src={img.url}
                  alt={img.caption || `Image ${i + 1}`}
                  className="h-full w-full object-cover"
                />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Dates */}
      <div className="space-y-0.5 text-[11px] mb-2">
        {store.openedDate && (
          <div className="flex items-center gap-1.5">
            <Calendar className="h-3 w-3 text-muted-foreground" />
            <span className="text-muted-foreground">Opened:</span>
            <span>{fmtDate(store.openedDate)}</span>
          </div>
        )}
        {store.renamedDate && (
          <div className="flex items-center gap-1.5">
            <Tag className="h-3 w-3 text-muted-foreground" />
            <span className="text-muted-foreground">Renamed:</span>
            <span>{fmtDate(store.renamedDate)}</span>
            {store.renamedTo && <span className="italic">→ {store.renamedTo}</span>}
          </div>
        )}
        {store.closedDate && (
          <div className="flex items-center gap-1.5">
            <Calendar className="h-3 w-3 text-muted-foreground" />
            <span className="text-muted-foreground">Closed:</span>
            <span>{fmtDate(store.closedDate)}</span>
          </div>
        )}
        {store.specialty && (
          <div className="flex items-start gap-1.5">
            <Star className="h-3 w-3 text-muted-foreground mt-0.5" />
            <span className="text-muted-foreground">Specialty:</span>
            <span>{store.specialty}</span>
          </div>
        )}
      </div>

      {/* Address */}
      {(store.address || store.postalCode || store.phone) && (
        <div className="text-[11px] mb-2 text-muted-foreground space-y-0.5">
          {store.address && <div>{store.address}</div>}
          {(store.city || store.state || store.postalCode) && (
            <div>
              {[store.city, store.state, store.postalCode].filter(Boolean).join(", ")}
            </div>
          )}
          {store.phone && <div>{store.phone}</div>}
        </div>
      )}

      {/* Notes */}
      {store.notes && (
        <div className="mb-2 text-[11px]">
          <div className="font-medium flex items-center gap-1 text-muted-foreground mb-0.5">
            <FileText className="h-3 w-3" /> Notes
          </div>
          <div className="whitespace-pre-wrap break-words">{store.notes}</div>
        </div>
      )}

      {/* Footer */}
      <div className="flex items-center justify-between gap-2 pt-1 border-t border-border">
        <div className="text-[10px] text-muted-foreground truncate">
          ID: <span className="font-mono">{store.id}</span>
          {store.storeNumber && <> · #{store.storeNumber}</>}
        </div>
        <Button
          size="sm"
          variant="secondary"
          className="h-6 text-[11px] px-2"
          onClick={() => onEdit(store)}
        >
          <Pencil className="h-3 w-3 mr-1" /> Edit
        </Button>
      </div>

      {/* Lightbox dialog */}
      {lightbox !== null && store.images[lightbox] && (
        <Dialog open onOpenChange={(o) => !o && setLightbox(null)}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle className="text-sm">
                {store.chain} – {store.city}
              </DialogTitle>
            </DialogHeader>
            <img
              src={store.images[lightbox].url}
              alt={store.images[lightbox].caption || "Store image"}
              className="rounded-md max-h-[60vh] mx-auto object-contain"
            />
            {store.images[lightbox].caption && (
              <p className="text-xs text-muted-foreground text-center">
                {store.images[lightbox].caption}
              </p>
            )}
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
