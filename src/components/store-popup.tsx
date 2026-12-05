"use client";

import { useState, useEffect, type ReactNode } from "react";
import { Pencil, Star, Calendar, Tag, FileText, ImageIcon, ExternalLink, Trash2, Lock, Unlock } from "lucide-react";
import type { StoreDTO } from "@/lib/types/store";
import { getChainColor } from "@/lib/types/store";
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

/**
 * Convert text containing URLs and wiki-style <ref> tags into React nodes
 * with clickable links.
 *
 * Handles:
 *   - <ref name="X">URL</ref>  → clickable "source" link
 *   - bare URLs                → clickable links
 *   - everything else          → plain text
 */
function linkifyText(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  // Combined regex: matches <ref...>URL</ref> OR bare URLs
  const refOrUrl = /<ref\b[^>]*>(https?:\/\/[^<]+)<\/ref>|(https?:\/\/[^\s<]+)/gi;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = refOrUrl.exec(text)) !== null) {
    // Text before the match
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const url = match[1] || match[2]; // group 1 = ref URL, group 2 = bare URL
    const isRef = !!match[1];

    if (isRef) {
      // Wiki ref: render as a small "source" link icon
      nodes.push(
        <a
          key={`link-${key++}`}
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-0.5 text-blue-600 hover:text-blue-800 hover:underline"
          title={`Source: ${url}`}
        >
          <ExternalLink className="h-3 w-3" />
          <span className="text-[10px]">source</span>
        </a>,
      );
    } else {
      // Bare URL: render as clickable link with the URL as text
      nodes.push(
        <a
          key={`link-${key++}`}
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-blue-600 hover:text-blue-800 hover:underline break-all"
        >
          {url}
        </a>,
      );
    }

    lastIndex = match.index + match[0].length;
  }

  // Remaining text after last match
  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

interface Props {
  store: StoreDTO;
  onEdit: (store: StoreDTO) => void;
  onUpdated?: (store: StoreDTO) => void;
  onDelete?: (id: string) => void;
  onToggleLock?: (id: string, locked: boolean) => void;
  isAdmin?: boolean;
}

export function StorePopupContent({ store, onEdit, onUpdated, onDelete, onToggleLock, isAdmin }: Props) {
  const [active, setActive] = useState<boolean | null>(store.active);
  const [saving, setSaving] = useState(false);
  const [lightbox, setLightbox] = useState<number | null>(null);

  // Sync local state when the store prop changes (e.g., after an edit save).
  useEffect(() => {
    setActive(store.active);
  }, [store.active, store.id]);

  const color = getChainColor(store.chain);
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
        <div className="flex flex-col items-end gap-0.5">
          <Badge variant="outline" className={`text-[10px] px-1.5 py-0 ${act.cls}`}>
            {act.text}
          </Badge>
          {store.locked && (
            <Badge variant="outline" className="text-[9px] px-1 py-0 bg-amber-100 text-amber-700 border-amber-200">
              🔒 Locked
            </Badge>
          )}
          {store.pending && (
            <Badge variant="outline" className="text-[9px] px-1 py-0 bg-blue-100 text-blue-700 border-blue-200">
              ⏳ Pending
            </Badge>
          )}
        </div>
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
          <div className="whitespace-pre-wrap break-words">{linkifyText(store.notes)}</div>
        </div>
      )}

      {/* Tags (clickable to toggle "independent") */}
      {store.tags && store.tags.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1">
          {store.tags.map((t) => (
            <Badge
              key={t}
              variant="outline"
              className="text-[9px] px-1.5 py-0 bg-muted/50 cursor-default"
            >
              {t}
            </Badge>
          ))}
          <Button
            size="sm"
            variant="ghost"
            className="h-4 text-[9px] px-1"
            onClick={async () => {
              const hasInd = store.tags.includes("independent");
              const newTags = hasInd
                ? store.tags.filter((t) => t !== "independent")
                : [...store.tags, "independent"];
              try {
                const updated = await patchStore(store.id, { tags: newTags });
                onUpdated?.(updated);
              } catch {
                // ignore
              }
            }}
            title="Toggle 'independent' tag"
          >
            <Tag className="h-2.5 w-2.5 mr-0.5" />
            {store.tags.includes("independent") ? "remove independent" : "add independent"}
          </Button>
        </div>
      )}
      {!store.tags?.length && (
        <Button
          size="sm"
          variant="ghost"
          className="h-4 text-[9px] px-1 mb-2"
          onClick={async () => {
            try {
              const updated = await patchStore(store.id, { tags: ["independent"] });
              onUpdated?.(updated);
            } catch {
              // ignore
            }
          }}
          title="Add 'independent' tag"
        >
          <Tag className="h-2.5 w-2.5 mr-0.5" /> add independent tag
        </Button>
      )}

      {/* Footer */}
      <div className="flex items-center justify-between gap-2 pt-1 border-t border-border">
        <div className="text-[10px] text-muted-foreground truncate">
          ID: <span className="font-mono">{store.id}</span>
          {store.storeNumber && <> · #{store.storeNumber}</>}
        </div>
        <div className="flex items-center gap-1">
          {/* Lock/unlock (admin only) */}
          {isAdmin && onToggleLock && (
            <Button
              size="sm"
              variant="ghost"
              className="h-6 text-[11px] px-1.5"
              onClick={() => onToggleLock(store.id, store.locked ?? false)}
              title={store.locked ? "Unlock entry" : "Lock entry"}
            >
              {store.locked ? <Lock className="h-3 w-3 text-amber-600" /> : <Unlock className="h-3 w-3" />}
            </Button>
          )}
          {/* Delete (admin only) */}
          {isAdmin && onDelete && (
            <Button
              size="sm"
              variant="ghost"
              className="h-6 text-[11px] px-1.5 text-destructive"
              onClick={() => {
                if (confirm(`Delete ${store.chain} – ${store.city} (${store.id})?\n\nThis cannot be undone.`)) {
                  onDelete(store.id);
                }
              }}
              title="Delete entry"
            >
              <Trash2 className="h-3 w-3" />
            </Button>
          )}
          {/* Edit (everyone) */}
          <Button
            size="sm"
            variant="secondary"
            className="h-6 text-[11px] px-2"
            onClick={() => onEdit(store)}
          >
            <Pencil className="h-3 w-3 mr-1" /> Edit
          </Button>
        </div>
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
