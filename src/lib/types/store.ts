// Shared types between client and server.

// Chain is now a plain string — the dataset has 88+ distinct chain names
// (the user split "Independent" into individual store names like
// "Front Row Seat", "Tower Video", etc.). We keep ALL_CHAINS as the
// "well-known" list for color assignment, but any string is valid.
export type Chain = string;

// Well-known chains with fixed brand colors.
export const ALL_CHAINS: string[] = [
  "Blockbuster",
  "Hollywood Video",
  "Video Ezy",
  "Family Video",
  "Xtra-Vision",
  "Erols",
  "Errols (South America)",
  "Movie Gallery",
  "Mammoth Video",
  "Jumbo Video",
  "Rogers Plus",
  "West Coast Video",
  "Independent",
];

// Brand color per well-known chain — used for pin styling.
// (No blue/indigo as primary per the project UI rules; using
//  Blockbuster's trademark gold/yellow and varied warm tones.)
export const CHAIN_COLORS: Record<string, string> = {
  "Blockbuster": "#F2C94C",            // iconic gold-yellow
  "Hollywood Video": "#E07A5F",        // warm terracotta
  "Video Ezy": "#81B29A",              // eucalyptus green
  "Family Video": "#F4845F",           // coral
  "Xtra-Vision": "#9D7E4F",            // amber-brown
  "Erols": "#B5651D",                  // sienna
  "Errols (South America)": "#C44536", // red-clay
  "Movie Gallery": "#6B8E23",          // olive
  "Mammoth Video": "#3D5A40",          // forest green
  "Jumbo Video": "#D4A017",            // dark gold
  "Rogers Plus": "#5B7553",            // muted green
  "West Coast Video": "#A0522D",       // rust
  "Independent": "#7B3F00",            // brown
};

// Fallback color palette for chains not in CHAIN_COLORS.
// Used when the dataset has dynamic chain names (e.g., independent stores
// split into their own chain names). Colors are assigned deterministically
// by hashing the chain name, so the same chain always gets the same color.
const FALLBACK_PALETTE = [
  "#6B8E23", "#8B7355", "#7B6D8D", "#5B7553", "#A67B5B",
  "#7BA3B0", "#B5828C", "#8B6F47", "#9C7B5A", "#6D8B74",
  "#A0826D", "#8B7D6B", "#7D8B6D", "#8B6D7D", "#6D7D8B",
  "#B58E6C", "#9C8B7A", "#7A8B9C", "#8B9C7A", "#9C7A8B",
];

export function getChainColor(chain: string): string {
  if (CHAIN_COLORS[chain]) return CHAIN_COLORS[chain];
  // Hash the chain name to a palette index
  let hash = 0;
  for (let i = 0; i < chain.length; i++) {
    hash = ((hash << 5) - hash) + chain.charCodeAt(i);
    hash |= 0; // Convert to 32-bit int
  }
  return FALLBACK_PALETTE[Math.abs(hash) % FALLBACK_PALETTE.length];
}

export interface StoreImage {
  url: string;
  caption?: string;
  id?: string;
  sortOrder?: number;
}

export interface Store {
  id: string;
  chain: Chain;
  storeName: string;
  city: string;
  state: string;
  country: string;
  countryCode: string;
  address: string;
  postalCode: string;
  phone: string;
  storeNumber: string;
  lat: number | null;
  lng: number | null;
  geoSource: string | null;

  active: boolean | null;
  openedDate: string | null;
  renamedDate: string | null;
  renamedTo: string | null;
  closedDate: string | null;
  specialty: string | null;
  notes: string | null;
  images: StoreImage[];
  tags: string[];

  // Admin fields
  locked: boolean;
  pending: boolean;
  source: string;
  lockedBy?: string;

  createdAt: string;
  updatedAt: string;
}

// Frontend-friendly store shape (dates already ISO strings, images parsed).
export interface StoreDTO {
  id: string;
  chain: Chain;
  storeName: string;
  city: string;
  state: string;
  country: string;
  countryCode: string;
  address: string;
  postalCode: string;
  phone: string;
  storeNumber: string;
  lat: number | null;
  lng: number | null;
  geoSource: string | null;
  active: boolean | null;
  openedDate: string | null;
  renamedDate: string | null;
  renamedTo: string | null;
  closedDate: string | null;
  specialty: string | null;
  notes: string | null;
  images: StoreImage[];
  tags: string[];
  locked: boolean;
  pending: boolean;
  source: string;
  thumb?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MapStats {
  totalStores: number;
  geocoded: number;
  cityMatched: number;
  countryMatched: number;
  failed: number;
  countsPerChain: Record<string, number>;
  bbox: {
    minLat: number | null;
    maxLat: number | null;
    minLng: number | null;
    maxLng: number | null;
  };
  mapBordersPx: { left: number; top: number; right: number; bottom: number };
}
