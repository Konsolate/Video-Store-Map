"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Shield, LogOut, Trash2, AlertTriangle, MapPin,
  Loader2, ChevronDown, ChevronRight, Lock, Unlock,
  Pencil, Crosshair, GitMerge,
} from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  adminLogin, adminLogout,
  fetchDuplicates, fetchBroken,
  deleteStore, mergeStores, toggleLock,
} from "@/lib/api";
import { useToast } from "@/hooks/use-toast";
import type { StoreDTO } from "@/lib/types/store";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isAdmin: boolean;
  onAdminChange: (isAdmin: boolean) => void;
  onStoresChanged: () => void;
  onFocusStore: (id: string) => void;
  onEditStore: (store: StoreDTO) => void;
}

/** A single store row in the admin panel — with focus, edit, lock, delete, merge buttons */
function StoreRow({
  s,
  showMergeInto,
  onMergeInto,
  onFocus,
  onEdit,
  onDelete,
  onToggleLock,
}: {
  s: any;
  showMergeInto?: string;
  onMergeInto?: (loserId: string, targetId: string) => void;
  onFocus: (id: string) => void;
  onEdit: (store: any) => void;
  onDelete: (id: string) => void;
  onToggleLock: (id: string, locked: boolean) => void;
}) {
  return (
    <div className="flex items-center gap-1 text-[11px] py-0.5">
      {/* Focus on map */}
      <Button
        size="sm" variant="ghost" className="h-5 w-5 p-0"
        onClick={() => onFocus(s.id)}
        title="Focus on map"
      >
        <Crosshair className="h-3 w-3" />
      </Button>

      {/* Edit */}
      <Button
        size="sm" variant="ghost" className="h-5 w-5 p-0"
        onClick={() => onEdit(s)}
        title="Edit"
      >
        <Pencil className="h-3 w-3" />
      </Button>

      {/* Store ID + location */}
      <span className="font-mono text-[10px] truncate flex-1">
        {s.id}
      </span>
      <span className="text-[10px] text-muted-foreground truncate max-w-[120px]">
        {s.city}, {s.state}
      </span>

      {/* Coordinates (if available) */}
      {s.lat != null && (
        <span className="text-[9px] text-muted-foreground font-mono tabular-nums">
          {s.lat.toFixed(3)},{s.lng.toFixed(3)}
        </span>
      )}

      {/* Merge into target */}
      {showMergeInto && onMergeInto && (
        <Button
          size="sm" variant="ghost" className="h-5 text-[9px] px-1"
          onClick={() => onMergeInto(s.id, showMergeInto)}
          title={`Merge into ${showMergeInto}`}
        >
          <GitMerge className="h-3 w-3" />
        </Button>
      )}

      {/* Lock toggle */}
      <Button
        size="sm" variant="ghost" className="h-5 w-5 p-0"
        onClick={() => onToggleLock(s.id, s.locked)}
        title={s.locked ? "Unlock" : "Lock"}
      >
        {s.locked ? <Lock className="h-3 w-3 text-amber-600" /> : <Unlock className="h-3 w-3" />}
      </Button>

      {/* Delete */}
      <Button
        size="sm" variant="ghost" className="h-5 w-5 p-0 text-destructive"
        onClick={() => onDelete(s.id)}
        title="Delete"
      >
        <Trash2 className="h-3 w-3" />
      </Button>
    </div>
  );
}

export function AdminPanel({
  open, onOpenChange, isAdmin, onAdminChange, onStoresChanged,
  onFocusStore, onEditStore,
}: Props) {
  const [password, setPassword] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);
  const { toast } = useToast();

  const [duplicates, setDuplicates] = useState<any>(null);
  const [broken, setBroken] = useState<any>(null);
  const [loadingData, setLoadingData] = useState(false);

  // Track which duplicate group the user wants to "keep" (default: first store)
  const [keepChoice, setKeepChoice] = useState<Record<number, number>>({});

  // Track expanded stacked groups
  const [expandedStacks, setExpandedStacks] = useState<Set<number>>(new Set());

  const handleLogin = async () => {
    setLoggingIn(true);
    const ok = await adminLogin(password);
    setLoggingIn(false);
    if (ok) {
      onAdminChange(true);
      setPassword("");
      toast({ title: "Logged in as admin" });
    } else {
      toast({ title: "Wrong password", variant: "destructive" });
    }
  };

  const handleLogout = async () => {
    await adminLogout();
    onAdminChange(false);
    toast({ title: "Logged out" });
  };

  const loadData = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingData(true);
    try {
      const [d, b] = await Promise.all([fetchDuplicates(), fetchBroken()]);
      setDuplicates(d);
      setBroken(b);
    } catch (e: any) {
      toast({ title: "Failed to load admin data", description: e?.message, variant: "destructive" });
    } finally {
      setLoadingData(false);
    }
  }, [isAdmin, toast]);

  useEffect(() => {
    if (open && isAdmin && !duplicates) {
      loadData();
    }
  }, [open, isAdmin, duplicates, loadData]);

  const handleDelete = async (id: string) => {
    if (!confirm(`Delete store ${id}? This cannot be undone.`)) return;
    try {
      await deleteStore(id);
      toast({ title: "Deleted", description: id });
      onStoresChanged();
      loadData();
    } catch (e: any) {
      toast({ title: "Delete failed", description: e?.message, variant: "destructive" });
    }
  };

  const handleMerge = async (loserId: string, targetId: string) => {
    if (!confirm(`Merge ${loserId} into ${targetId}?\n\nThe loser will be deleted. Images and notes will be carried over.`)) return;
    try {
      await mergeStores(loserId, targetId, { carryImages: true, carryNotes: true });
      toast({ title: "Merged", description: `${loserId} → ${targetId}` });
      onStoresChanged();
      loadData();
    } catch (e: any) {
      toast({ title: "Merge failed", description: e?.message, variant: "destructive" });
    }
  };

  const handleToggleLock = async (id: string, locked: boolean) => {
    try {
      await toggleLock(id, !locked);
      toast({ title: locked ? "Unlocked" : "Locked", description: id });
      onStoresChanged();
    } catch (e: any) {
      toast({ title: "Lock toggle failed", description: e?.message, variant: "destructive" });
    }
  };

  const handleFocus = (id: string) => {
    onFocusStore(id);
    // Keep panel open — map is on the left, panel is on the right, both visible
  };

  const handleEdit = (s: any) => {
    // Convert the admin data shape to StoreDTO shape for the form dialog
    onEditStore({
      ...s,
      storeName: s.storeName || `${s.chain} - ${s.city}`,
      images: [],
      tags: [],
      locked: s.locked ?? false,
      pending: s.pending ?? false,
      source: s.source ?? "import",
      createdAt: s.createdAt || new Date().toISOString(),
      updatedAt: s.updatedAt || new Date().toISOString(),
      postalCode: s.postalCode || "",
      phone: s.phone || "",
      storeNumber: s.storeNumber || "",
      renamedTo: s.renamedTo || null,
      specialty: s.specialty || null,
      notes: s.notes || null,
    } as StoreDTO);
    // Keep panel open — the edit dialog appears on top (z-[2000])
  };

  const toggleStack = (idx: number) => {
    setExpandedStacks((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-[450px] sm:w-[540px] z-[2000]">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <Shield className="h-4 w-4" />
            Admin Panel
            {isAdmin && (
              <Button size="sm" variant="ghost" onClick={handleLogout} className="ml-auto h-7 text-xs">
                <LogOut className="h-3 w-3 mr-1" /> Log out
              </Button>
            )}
          </SheetTitle>
        </SheetHeader>

        {!isAdmin ? (
          <div className="px-4 py-8">
            <p className="text-sm text-muted-foreground mb-4">
              Enter the admin password to access duplicate detection, broken entries,
              and store management tools.
            </p>
            <div className="flex gap-2">
              <Input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleLogin()}
                placeholder="Admin password"
                className="flex-1"
              />
              <Button onClick={handleLogin} disabled={loggingIn || !password}>
                {loggingIn ? <Loader2 className="h-4 w-4 animate-spin" /> : "Log in"}
              </Button>
            </div>
          </div>
        ) : (
          <Tabs defaultValue="duplicates" className="w-full mt-4">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="duplicates">Duplicates</TabsTrigger>
              <TabsTrigger value="broken">Broken</TabsTrigger>
              <TabsTrigger value="stacked">Stacked</TabsTrigger>
            </TabsList>

            {/* Duplicates tab */}
            <TabsContent value="duplicates" className="mt-2">
              <ScrollArea className="h-[calc(100vh-200px)] thin-scroll">
                {loadingData && <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin" /></div>}
                {duplicates && (
                  <div className="space-y-3 px-1">
                    <div className="text-xs text-muted-foreground">
                      {duplicates.totals.addressGroupCount} address duplicate groups.
                      Click <Crosshair className="inline h-3 w-3" /> to focus on map,
                      <Pencil className="inline h-3 w-3 ml-1" /> to edit,
                      <GitMerge className="inline h-3 w-3 ml-1" /> to merge into the highlighted store.
                    </div>
                    {duplicates.addressGroups?.map((group: any, gi: number) => {
                      const keepIdx = keepChoice[gi] ?? 0;
                      const keepId = group.stores[keepIdx]?.id;
                      return (
                        <div key={gi} className="border border-border rounded-md p-2 space-y-1">
                          <div className="text-xs font-medium truncate">
                            {group.stores[0].chain} — {group.stores[0].city}
                          </div>
                          <div className="text-[10px] text-muted-foreground truncate">
                            {group.stores[0].address}
                          </div>
                          <div className="flex flex-col gap-0.5 mt-1">
                            {group.stores.map((s: any, si: number) => (
                              <div
                                key={s.id}
                                className={`flex items-center gap-1 text-[11px] py-0.5 rounded-sm px-1 ${
                                  si === keepIdx ? "bg-primary/10 ring-1 ring-primary/30" : ""
                                }`}
                              >
                                {/* Click row to select as "keep" */}
                                <button
                                  className="flex items-center gap-1 flex-1 text-left"
                                  onClick={() => setKeepChoice((p) => ({ ...p, [gi]: si }))}
                                  title="Click to set as 'keep' (merge target)"
                                >
                                  <span className="font-mono text-[10px]">{s.id}</span>
                                  {si === keepIdx && (
                                    <Badge variant="secondary" className="text-[9px] h-4">keep</Badge>
                                  )}
                                  <span className="text-[10px] text-muted-foreground truncate">
                                    {s.city}, {s.state}
                                  </span>
                                  {s.lat != null && (
                                    <span className="text-[9px] text-muted-foreground font-mono">
                                      {s.lat.toFixed(3)},{s.lng.toFixed(3)}
                                    </span>
                                  )}
                                </button>

                                {/* Action buttons */}
                                <Button size="sm" variant="ghost" className="h-5 w-5 p-0"
                                  onClick={() => handleFocus(s.id)} title="Focus on map">
                                  <Crosshair className="h-3 w-3" />
                                </Button>
                                <Button size="sm" variant="ghost" className="h-5 w-5 p-0"
                                  onClick={() => handleEdit(s)} title="Edit">
                                  <Pencil className="h-3 w-3" />
                                </Button>
                                {si !== keepIdx && (
                                  <Button size="sm" variant="ghost" className="h-5 w-5 p-0"
                                    onClick={() => handleMerge(s.id, keepId)} title={`Merge into ${keepId}`}>
                                    <GitMerge className="h-3 w-3" />
                                  </Button>
                                )}
                                <Button size="sm" variant="ghost" className="h-5 w-5 p-0"
                                  onClick={() => handleToggleLock(s.id, s.locked)}
                                  title={s.locked ? "Unlock" : "Lock"}>
                                  {s.locked ? <Lock className="h-3 w-3 text-amber-600" /> : <Unlock className="h-3 w-3" />}
                                </Button>
                                <Button size="sm" variant="ghost" className="h-5 w-5 p-0 text-destructive"
                                  onClick={() => handleDelete(s.id)} title="Delete">
                                  <Trash2 className="h-3 w-3" />
                                </Button>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </ScrollArea>
            </TabsContent>

            {/* Broken tab */}
            <TabsContent value="broken" className="mt-2">
              <ScrollArea className="h-[calc(100vh-200px)] thin-scroll">
                {loadingData && <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin" /></div>}
                {broken && (
                  <div className="space-y-2 px-1">
                    <div className="text-xs text-muted-foreground">
                      {broken.count} broken entries. Click <Crosshair className="inline h-3 w-3" /> to focus,
                      <Pencil className="inline h-3 w-3 ml-1" /> to edit and fix.
                    </div>
                    {broken.entries?.map((s: any) => (
                      <div key={s.id} className="border border-border rounded-md p-2 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-medium">{s.chain}</span>
                          <span className="text-[10px] text-muted-foreground">{s.city}, {s.state}</span>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {s.issues.map((issue: string) => (
                            <Badge key={issue} variant="outline" className="text-[9px] text-destructive border-destructive/30">
                              <AlertTriangle className="h-2 w-2 mr-0.5" />
                              {issue}
                            </Badge>
                          ))}
                        </div>
                        <div className="text-[10px] text-muted-foreground font-mono">{s.id}</div>
                        <div className="flex items-center gap-1 mt-1">
                          <Button size="sm" variant="ghost" className="h-5 text-[9px] px-1"
                            onClick={() => handleFocus(s.id)} title="Focus on map">
                            <Crosshair className="h-3 w-3 mr-0.5" /> Focus
                          </Button>
                          <Button size="sm" variant="ghost" className="h-5 text-[9px] px-1"
                            onClick={() => handleEdit(s)} title="Edit">
                            <Pencil className="h-3 w-3 mr-0.5" /> Edit
                          </Button>
                          <Button size="sm" variant="ghost" className="h-5 text-[9px] px-1 text-destructive ml-auto"
                            onClick={() => handleDelete(s.id)} title="Delete">
                            <Trash2 className="h-3 w-3 mr-0.5" /> Delete
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </ScrollArea>
            </TabsContent>

            {/* Stacked tab — expandable groups */}
            <TabsContent value="stacked" className="mt-2">
              <ScrollArea className="h-[calc(100vh-200px)] thin-scroll">
                {loadingData && <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin" /></div>}
                {duplicates && (
                  <div className="space-y-2 px-1">
                    <div className="text-xs text-muted-foreground">
                      {duplicates.totals.coordGroupCount} coordinate groups. Click a group to expand and see all stores.
                    </div>
                    {duplicates.coordGroups?.map((group: any, gi: number) => {
                      const expanded = expandedStacks.has(gi);
                      return (
                        <div key={gi} className="border border-border rounded-md p-2 space-y-1">
                          <button
                            className="flex items-center justify-between w-full"
                            onClick={() => toggleStack(gi)}
                          >
                            <div className="text-left">
                              <div className="text-xs font-medium">
                                {group.stores[0].chain} — {group.stores.length} stores
                              </div>
                              <div className="text-[10px] text-muted-foreground font-mono">
                                {group.stores[0].lat?.toFixed(4)}, {group.stores[0].lng?.toFixed(4)}
                              </div>
                            </div>
                            {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                          </button>
                          {expanded && (
                            <div className="space-y-0.5 mt-1">
                              {group.stores.map((s: any) => (
                                <StoreRow
                                  key={s.id}
                                  s={s}
                                  onFocus={handleFocus}
                                  onEdit={handleEdit}
                                  onDelete={handleDelete}
                                  onToggleLock={handleToggleLock}
                                />
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </ScrollArea>
            </TabsContent>
          </Tabs>
        )}
      </SheetContent>
    </Sheet>
  );
}
