"use client";

import { useState, useEffect, useRef } from "react";
import { Plus, Upload, Loader2, X } from "lucide-react";
import type { StoreDTO, Chain, StoreImage } from "@/lib/types/store";
import { ALL_CHAINS } from "@/lib/types/store";
import {
  createStore,
  patchStore,
  uploadImage,
  deleteImage,
} from "@/lib/api";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** If set, we're editing. If null, we're creating. */
  store?: StoreDTO | null;
  onSaved: (store: StoreDTO, isNew: boolean) => void;
}

const EMPTY_FORM = {
  chain: "Blockbuster" as Chain,
  city: "",
  state: "",
  country: "",
  countryCode: "",
  address: "",
  postalCode: "",
  phone: "",
  storeNumber: "",
  lat: "",
  lng: "",
  active: null as boolean | null,
  openedDate: "",
  renamedDate: "",
  renamedTo: "",
  closedDate: "",
  specialty: "",
  notes: "",
  tags: [] as string[],
};

function toDateInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

export function StoreFormDialog({ open, onOpenChange, store, onSaved }: Props) {
  const isEdit = !!store;
  const { toast } = useToast();
  const [form, setForm] = useState(EMPTY_FORM);
  const [images, setImages] = useState<StoreImage[]>([]);
  const [saving, setSaving] = useState(false);
  const [uploadingIdx, setUploadingIdx] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      if (store) {
        setForm({
          chain: store.chain,
          city: store.city,
          state: store.state,
          country: store.country,
          countryCode: store.countryCode,
          address: store.address,
          postalCode: store.postalCode,
          phone: store.phone,
          storeNumber: store.storeNumber,
          lat: store.lat != null ? String(store.lat) : "",
          lng: store.lng != null ? String(store.lng) : "",
          active: store.active,
          openedDate: toDateInput(store.openedDate),
          renamedDate: toDateInput(store.renamedDate),
          renamedTo: store.renamedTo || "",
          closedDate: toDateInput(store.closedDate),
          specialty: store.specialty || "",
          notes: store.notes || "",
          tags: store.tags || [],
        });
        setImages(store.images);
      } else {
        setForm(EMPTY_FORM);
        setImages([]);
      }
    }
  }, [open, store]);

  function set<K extends keyof typeof form>(k: K, v: (typeof form)[K]) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!isEdit || !store) {
      toast({
        title: "Save first",
        description: "Save the new store before uploading images.",
        variant: "destructive",
      });
      return;
    }
    setUploadingIdx(images.length);
    try {
      const { images: next } = await uploadImage(store.id, file);
      setImages(next);
    } catch (err: any) {
      toast({
        title: "Upload failed",
        description: err?.message || "Unknown error",
        variant: "destructive",
      });
    } finally {
      setUploadingIdx(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleDeleteImage(idx: number) {
    if (!store) return;
    const img = images[idx];
    if (!img) return;
    try {
      // Use imageId if available (StoreImage table), else fall back to index
      const imageId = img.id || String(idx);
      const next = await deleteImage(store.id, imageId);
      setImages(next);
    } catch (err: any) {
      toast({
        title: "Delete failed",
        description: err?.message,
        variant: "destructive",
      });
    }
  }

  async function handleSave() {
    if (!form.city.trim()) {
      toast({
        title: "City is required",
        variant: "destructive",
      });
      return;
    }
    setSaving(true);
    try {
      const latNum = form.lat ? parseFloat(form.lat) : null;
      const lngNum = form.lng ? parseFloat(form.lng) : null;
      const payload = {
        chain: form.chain,
        city: form.city,
        state: form.state,
        country: form.country,
        countryCode: form.countryCode,
        address: form.address,
        postalCode: form.postalCode,
        phone: form.phone,
        storeNumber: form.storeNumber,
        lat: latNum,
        lng: lngNum,
        active: form.active,
        openedDate: form.openedDate || null,
        renamedDate: form.renamedDate || null,
        renamedTo: form.renamedTo || null,
        closedDate: form.closedDate || null,
        specialty: form.specialty || null,
        notes: form.notes || null,
        tags: form.tags || [],
      };

      if (isEdit && store) {
        const updated = await patchStore(store.id, payload);
        onSaved(updated, false);
        toast({ title: "Store updated" });
      } else {
        const created = await createStore(payload);
        onSaved(created, true);
        toast({ title: "Store added" });
      }
      onOpenChange(false);
    } catch (err: any) {
      toast({
        title: "Save failed",
        description: err?.message,
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto thin-scroll">
        <DialogHeader>
          <DialogTitle>
            {isEdit ? `Edit ${store?.chain} – ${store?.city}` : "Add a new store"}
          </DialogTitle>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-3 py-1">
          <div className="col-span-2 sm:col-span-1">
            <Label>Chain</Label>
            <Input
              value={form.chain}
              onChange={(e) => set("chain", e.target.value)}
              list="chain-list"
              placeholder="e.g. Blockbuster, Tower Video…"
            />
            <datalist id="chain-list">
              {ALL_CHAINS.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>

          <div className="col-span-2 sm:col-span-1">
            <Label>City *</Label>
            <Input value={form.city} onChange={(e) => set("city", e.target.value)} />
          </div>

          <div>
            <Label>State / Region</Label>
            <Input value={form.state} onChange={(e) => set("state", e.target.value)} />
          </div>
          <div>
            <Label>Country</Label>
            <Input value={form.country} onChange={(e) => set("country", e.target.value)} />
          </div>

          <div>
            <Label>Country code</Label>
            <Input
              value={form.countryCode}
              onChange={(e) => set("countryCode", e.target.value.toUpperCase())}
              maxLength={3}
              placeholder="US, AU, IE…"
            />
          </div>
          <div>
            <Label>Postal code</Label>
            <Input value={form.postalCode} onChange={(e) => set("postalCode", e.target.value)} />
          </div>

          <div className="col-span-2">
            <Label>Address</Label>
            <Input value={form.address} onChange={(e) => set("address", e.target.value)} />
          </div>

          <div>
            <Label>Phone</Label>
            <Input value={form.phone} onChange={(e) => set("phone", e.target.value)} />
          </div>
          <div>
            <Label>Store number</Label>
            <Input value={form.storeNumber} onChange={(e) => set("storeNumber", e.target.value)} />
          </div>

          <div>
            <Label>Latitude</Label>
            <Input
              value={form.lat}
              onChange={(e) => set("lat", e.target.value)}
              placeholder="e.g. 41.8781"
              inputMode="decimal"
            />
          </div>
          <div>
            <Label>Longitude</Label>
            <Input
              value={form.lng}
              onChange={(e) => set("lng", e.target.value)}
              placeholder="e.g. -87.6298"
              inputMode="decimal"
            />
          </div>

          {/* Active toggle */}
          <div className="col-span-2 flex items-center justify-between gap-3 rounded-md border border-border bg-muted/30 p-3">
            <div>
              <div className="text-sm font-medium">Active</div>
              <div className="text-[11px] text-muted-foreground">
                Toggle on if the store is currently open. Leave off if unknown.
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant={form.active === false ? "secondary" : "outline"}
                onClick={() => set("active", false)}
                className="h-7 text-[11px]"
              >
                Closed
              </Button>
              <Button
                size="sm"
                variant={form.active === true ? "secondary" : "outline"}
                onClick={() => set("active", true)}
                className="h-7 text-[11px]"
              >
                Open
              </Button>
              <Button
                size="sm"
                variant={form.active === null ? "secondary" : "outline"}
                onClick={() => set("active", null)}
                className="h-7 text-[11px]"
              >
                Unknown
              </Button>
            </div>
          </div>

          <div>
            <Label>Opened date</Label>
            <Input
              type="date"
              value={form.openedDate}
              onChange={(e) => set("openedDate", e.target.value)}
            />
          </div>
          <div>
            <Label>Closed date</Label>
            <Input
              type="date"
              value={form.closedDate}
              onChange={(e) => set("closedDate", e.target.value)}
            />
          </div>

          <div>
            <Label>Renamed date</Label>
            <Input
              type="date"
              value={form.renamedDate}
              onChange={(e) => set("renamedDate", e.target.value)}
            />
          </div>
          <div>
            <Label>Renamed to</Label>
            <Input
              value={form.renamedTo}
              onChange={(e) => set("renamedTo", e.target.value)}
              placeholder="New store name"
            />
          </div>

          <div className="col-span-2">
            <Label>Specialty</Label>
            <Input
              value={form.specialty}
              onChange={(e) => set("specialty", e.target.value)}
              placeholder="e.g. Games, Adult, Concessions"
            />
          </div>

          {/* Tags editor */}
          <div className="col-span-2">
            <Label>Tags</Label>
            <div className="flex flex-wrap gap-1.5 mb-1.5">
              {form.tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-muted text-[11px]"
                >
                  {tag}
                  <button
                    type="button"
                    onClick={() => set("tags", form.tags.filter((t) => t !== tag))}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    ×
                  </button>
                </span>
              ))}
              {form.tags.length === 0 && (
                <span className="text-[11px] text-muted-foreground">No tags</span>
              )}
            </div>
            <div className="flex gap-1.5">
              <Input
                placeholder="Type a tag name (e.g. independent, former)"
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    const val = (e.target as HTMLInputElement).value.trim();
                    if (val && !form.tags.includes(val)) {
                      set("tags", [...form.tags, val]);
                    }
                    (e.target as HTMLInputElement).value = "";
                  }
                }}
                className="h-8 text-xs"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8"
                onClick={(e) => {
                  const input = e.currentTarget.previousElementSibling as HTMLInputElement;
                  const val = input.value.trim();
                  if (val && !form.tags.includes(val)) {
                    set("tags", [...form.tags, val]);
                  }
                  input.value = "";
                }}
              >
                Add
              </Button>
            </div>
            <p className="text-[10px] text-muted-foreground mt-1">
              Press Enter or click Add. Tags like "independent" group stores in the sidebar filter.
            </p>
          </div>

          <div className="col-span-2">
            <Label>Additional notes</Label>
            <Textarea
              value={form.notes}
              onChange={(e) => set("notes", e.target.value)}
              rows={3}
              placeholder="Free text — history, anecdotes, etc."
            />
          </div>

          {/* Images */}
          <div className="col-span-2">
            <Label>Images</Label>
            {isEdit ? (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-2">
                  {images.map((img, i) => (
                    <div
                      key={i}
                      className="relative group h-20 w-28 rounded-md overflow-hidden border border-border"
                    >
                      <img
                        src={img.url}
                        alt={img.caption || ""}
                        className="h-full w-full object-cover"
                      />
                      <button
                        onClick={() => handleDeleteImage(i)}
                        className="absolute top-0.5 right-0.5 bg-black/60 text-white rounded p-0.5 opacity-0 group-hover:opacity-100"
                        aria-label="Delete image"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                  {uploadingIdx !== null && (
                    <div className="h-20 w-28 rounded-md border border-dashed flex items-center justify-center">
                      <Loader2 className="h-4 w-4 animate-spin" />
                    </div>
                  )}
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="h-20 w-28 rounded-md border border-dashed border-border flex flex-col items-center justify-center text-[11px] text-muted-foreground hover:bg-muted/50"
                  >
                    <Upload className="h-4 w-4 mb-1" />
                    Upload
                  </button>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="hidden"
                  onChange={handleFile}
                />
                <p className="text-[10px] text-muted-foreground mt-1">
                  JPG, PNG, WebP, or GIF. Max 4 MB.
                </p>
              </div>
            ) : (
              <p className="text-[11px] text-muted-foreground">
                Save the store first, then reopen to upload images.
              </p>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : isEdit ? (
              <Plus className="h-4 w-4 mr-2" />
            ) : null}
            {isEdit ? "Save changes" : "Add store"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
