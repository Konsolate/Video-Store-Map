// Shared types between client and server.

export type Chain =
  | "Blockbuster"
  | "Hollywood Video"
  | "Video Ezy"
  | "Family Video"
  | "Xtra-Vision"
  | "Erols"
  | "Errols (South America)"
  | "Movie Gallery"
  | "Mammoth Video"
  | "Jumbo Video"
  | "Rogers Plus"
  | "West Coast Video"
  | "Independent"
  | "Custom";

export const ALL_CHAINS: Chain[] = [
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

// Brand color per chain — used for pin styling.
// (No blue/indigo as primary per the project UI rules; using
//  Blockbuster's trademark gold/yellow and varied warm tones.)
export const CHAIN_COLORS: Record<Chain, string> = {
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
  "Custom": "#7B3F00",                 // user-added
};

export interface StoreImage {
  url: string;
  caption?: string;
}

export interface Store {
  id: string;
  chain: Chain;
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

  createdAt: string;
  updatedAt: string;
}

// Frontend-friendly store shape (dates already ISO strings, images parsed).
export interface StoreDTO {
  id: string;
  chain: Chain;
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
