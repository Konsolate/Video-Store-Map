"use client";

import { useEffect, useMemo, useRef } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Tooltip,
  useMap,
} from "react-leaflet";
import MarkerClusterGroup from "react-leaflet-markercluster";
import L from "leaflet";
import type { StoreDTO } from "@/lib/types/store";
import { getChainColor } from "@/lib/types/store";
import { StorePopupContent } from "@/components/store-popup";

// Build a custom divIcon for each store, colored by chain.
function makePinIcon(chain: string, opts: { active?: boolean | null; highlight?: boolean } = {}) {
  const color = getChainColor(chain);
  const cls = [
    "store-pin",
    opts.active === true ? "pin-active" : "",
    opts.highlight ? "pin-highlight" : "",
  ].filter(Boolean).join(" ");
  const icon = L.divIcon({
    className: cls,
    html: `<span class="pin-dot" style="background:${color}"></span>`,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
    popupAnchor: [0, -12],
    tooltipAnchor: [0, -14],
  });
  // Stash chain + color on the icon so cluster iconCreateFunction can read them.
  (icon as any).__chain = chain;
  (icon as any).__color = color;
  return icon;
}

function makeClusterIcon(cluster: { getAllChildMarkers: () => L.Marker[] }) {
  const markers = cluster.getAllChildMarkers();
  const n = markers.length;
  // Use the dominant chain's color
  const counts: Record<string, number> = {};
  const colors: Record<string, string> = {};
  for (const m of markers) {
    const icon = m.options.icon as any;
    const c = icon?.__chain || "other";
    counts[c] = (counts[c] || 0) + 1;
    if (icon?.__color && !colors[c]) colors[c] = icon.__color;
  }
  let top = "other";
  let topN = 0;
  for (const [k, v] of Object.entries(counts)) {
    if (v > topN) { top = k; topN = v; }
  }
  const color = colors[top] || "#888";
  let size = 36;
  let cls = "marker-cluster-small";
  if (n > 50) { size = 50; cls = "marker-cluster-large"; }
  else if (n > 10) { size = 42; cls = "marker-cluster-medium"; }
  return L.divIcon({
    html: `<div style="background-color:${color}cc; width:${size}px; height:${size}px"><span style="color:#fff;font-size:12px;font-weight:600;line-height:${size}px;text-align:center;display:block;">${n}</span></div>`,
    className: `marker-cluster ${cls}`,
    iconSize: [size, size],
  });
}

interface Props {
  stores: StoreDTO[];
  highlightedIds: Set<string>;
  onEdit: (store: StoreDTO) => void;
  onUpdated?: (store: StoreDTO) => void;
  onDelete?: (id: string) => void;
  onToggleLock?: (id: string, locked: boolean) => void;
  isAdmin?: boolean;
  focusStoreId?: string | null;
  bbox?: {
    minLat: number | null;
    maxLat: number | null;
    minLng: number | null;
    maxLng: number | null;
  } | null;
}

function FitBoundsOnLoad({ bbox }: { bbox: Props["bbox"] }) {
  const map = useMap();
  useEffect(() => {
    if (
      bbox &&
      bbox.minLat != null && bbox.maxLat != null &&
      bbox.minLng != null && bbox.maxLng != null
    ) {
      const bounds = L.latLngBounds(
        [bbox.minLat, bbox.minLng],
        [bbox.maxLat, bbox.maxLng],
      );
      // Pad so pins aren't flush against the viewport edges (and to leave
      // room for the legend bottom-right).
      map.fitBounds(bounds, { padding: [50, 50] });
    }
  }, [bbox, map]);
  return null;
}

function FocusStore({ stores, focusStoreId, onEdit }:
  { stores: StoreDTO[]; focusStoreId?: string | null; onEdit: (s: StoreDTO) => void }) {
  const map = useMap();
  const opened = useRef(false);
  useEffect(() => {
    if (!focusStoreId) {
      opened.current = false;
      return;
    }
    const s = stores.find((x) => x.id === focusStoreId);
    if (s && s.lat != null && s.lng != null) {
      map.setView([s.lat, s.lng], Math.max(map.getZoom(), 12), { animate: true });
    }
  }, [focusStoreId, stores, map]);
  // Mark onEdit stable to avoid effect re-runs
  void onEdit;
  return null;
}

export function StoreMap({
  stores,
  highlightedIds,
  onEdit,
  onUpdated,
  onDelete,
  onToggleLock,
  isAdmin,
  focusStoreId,
  bbox,
}: Props) {
  // Filter to only geocoded stores; cluster doesn't accept nulls
  const geoStores = useMemo(
    () => stores.filter((s) => s.lat != null && s.lng != null),
    [stores],
  );

  return (
    <MapContainer
      center={[20, 0]}
      zoom={2}
      minZoom={2}
      maxZoom={18}
      worldCopyJump
      preferCanvas
      className="h-full w-full"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <FitBoundsOnLoad bbox={bbox} />
      <FocusStore
        stores={stores}
        focusStoreId={focusStoreId}
        onEdit={onEdit}
      />

      <MarkerClusterGroup
        // Force re-mount when the store set changes; markercluster has
        // known refresh bugs when children are added/removed dynamically.
        key={geoStores.length + ":" + (geoStores[0]?.id ?? "") + ":" + (geoStores[geoStores.length - 1]?.id ?? "")}
        maxClusterRadius={55}
        spiderfyOnMaxZoom
        showCoverageOnHover={false}
        zoomToBoundsOnClick
        iconCreateFunction={makeClusterIcon}
      >
        {geoStores.map((s) => {
          const highlighted = highlightedIds.has(s.id);
          return (
            <Marker
              key={s.id}
              position={[s.lat as number, s.lng as number]}
              icon={makePinIcon(s.chain, {
                active: s.active,
                highlight: highlighted,
              })}
              zIndexOffset={highlighted ? 1000 : 0}
            >
              {/* Hover tooltip: Store Name, Image, Active */}
              <Tooltip
                direction="top"
                offset={[0, -10]}
                opacity={1}
                className="store-hover-tooltip"
              >
                <div className="min-w-[140px] max-w-[200px]">
                  <div className="font-semibold text-[12px] leading-tight">
                    {s.chain} – {s.city || "Unknown"}
                  </div>
                  <div className="text-[10px] opacity-80">
                    {[s.city, s.state, s.country].filter(Boolean).join(", ")}
                  </div>
                  {s.thumb && (
                    <div className="mt-1">
                      <img
                        src={s.thumb}
                        alt=""
                        className="h-10 w-auto rounded-sm object-cover"
                      />
                    </div>
                  )}
                  <div className="mt-0.5 text-[10px]">
                    {s.active === true ? (
                      <span className="text-emerald-300">● Active</span>
                    ) : s.active === false ? (
                      <span className="text-rose-300">● Closed</span>
                    ) : (
                      <span className="opacity-70">● Unknown status</span>
                    )}
                  </div>
                </div>
              </Tooltip>

              {/* Click popup */}
              <Popup>
                <StorePopupContent
                  store={s}
                  onEdit={onEdit}
                  onUpdated={onUpdated}
                  onDelete={onDelete}
                  onToggleLock={onToggleLock}
                  isAdmin={isAdmin}
                />
              </Popup>
            </Marker>
          );
        })}
      </MarkerClusterGroup>
    </MapContainer>
  );
}
