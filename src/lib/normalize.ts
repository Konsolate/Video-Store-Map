// Normalize Unicode dash characters to ASCII '-' before storing.
// Source of dashes: Google Maps / Wikipedia / Fandom wikitext all auto-convert
// hyphens to "smart" dashes (en/em/figure/minus/non-breaking hyphen).
// These look identical to ASCII '-' but compare as different code points,
// which breaks search and re-geocoding silently.

const DASHES = /[\u2010-\u2015\u2212\uFE63\uFF0D\u2043]/g;
// matches: hyphen, non-breaking hyphen, figure dash, en dash, em dash,
// horizontal bar, minus sign, small hyphen-minus, fullwidth hyphen-minus,
// hyphen bullet

// Apply to every free-text input field.
export function normalizeText(input: string | null | undefined): string {
  if (!input) return "";
  // NFKC first — collapses non-breaking hyphen (U+2011) and figure dash
  // (U+2012) to ASCII '-' automatically, and normalizes width variants.
  let s = input.normalize("NFKC");
  // Then map any remaining smart dashes (en dash, em dash, minus sign, etc.)
  s = s.replace(DASHES, "-");
  // Collapse runs of whitespace (incl. non-breaking space U+00A0 → normal space)
  s = s
    .replace(/[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return s;
}

// Apply normalizeText to an object's string fields — call on every POST/PATCH body.
export function normalizeStoreInput<T extends Record<string, unknown>>(obj: T): T {
  const FIELDS = [
    "chain", "storeName", "city", "state", "country", "countryCode",
    "address", "postalCode", "phone", "storeNumber", "renamedTo",
    "specialty", "notes", "geoSource",
  ];
  const out: Record<string, unknown> = { ...obj };
  for (const f of FIELDS) {
    if (typeof out[f] === "string") out[f] = normalizeText(out[f] as string);
  }
  if (Array.isArray(out.tags)) {
    out.tags = (out.tags as unknown[]).map((t) =>
      typeof t === "string" ? normalizeText(t) : t,
    );
  }
  return out as T;
}
