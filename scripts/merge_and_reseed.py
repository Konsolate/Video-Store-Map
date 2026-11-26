"""
Merge the new txt + PDF entries into the existing stores.json dataset.

Strategy:
  1. Load existing stores.json (11,448 entries)
  2. Load new entries from download/_new_txt_raw.json + download/_new_pdf_raw.json
  3. For each new entry, try to find a match in the existing set:
       a. Primary: chain + store_number (both sides must have a store number)
       b. Fallback: chain + normalized city + first 20 chars of normalized address
  4. If matched: UPDATE the existing entry by filling in any NULL/empty fields
     from the new entry. Existing data wins; new data only fills gaps.
  5. If not matched: ADD as a new entry with a fresh id like bb-wiki-NNNN
     or bb-pdf-NNNN (or mg-wiki-NNNN, etc.).
  6. Geocode any new entries (and any existing entries that lack lat/lng).
  7. Re-compute the bounding box.
  8. Write updated stores.json, stores.geojson, map-stats.json.
"""
import json
import re
import unicodedata
from pathlib import Path
from datetime import datetime

import geonamescache

BASE = Path("/home/z/my-project")
EXISTING = BASE / "download" / "stores.json"
NEW_TXT = BASE / "download" / "_new_txt_raw.json"
NEW_PDF = BASE / "download" / "_new_pdf_raw.json"
OUT_STORES = BASE / "download" / "stores.json"
OUT_GEOJSON = BASE / "download" / "stores.geojson"
OUT_STATS = BASE / "download" / "map-stats.json"


# --------------------------------------------------------------------------- #
# Geocoding (same logic as the original extract_and_geocode.py)
# --------------------------------------------------------------------------- #
gc = geonamescache.GeonamesCache()
_cities_by_country = {}
for city in gc.get_cities().values():
    cc = city["countrycode"].upper()
    name_key = "".join(c for c in unicodedata.normalize("NFKD", city["name"])
                       if not unicodedata.combining(c)).lower()
    _cities_by_country.setdefault(cc, {}).setdefault(name_key, []).append(city)

COUNTRY_CENTROIDS = {
    "US": (39.8283, -98.5795), "AU": (-25.2744, 133.7751), "AR": (-38.4161, -63.6167),
    "BR": (-14.2350, -51.9253), "IE": (53.4129, -8.2439), "GB": (55.3781, -3.4360),
    "CA": (56.1304, -106.3468), "MX": (23.6345, -102.5528), "NZ": (-40.9006, 174.8860),
    "ZA": (-30.5595, 22.9375), "ES": (40.4637, -3.7492), "PT": (39.3999, -8.2245),
}

COUNTRY_NAME_TO_CODE = {
    "USA": "US", "United States": "US", "US": "US", "United States of America": "US",
    "U.S.": "US", "America": "US", "Unite": "US",
    "Australia": "AU", "AU": "AU",
    "Argentina": "AR", "AR": "AR",
    "Brazil": "BR", "Brasil": "BR", "BR": "BR",
    "Ireland": "IE", "IE": "IE", "Republic of Ireland": "IE",
    "United Kingdom": "GB", "UK": "GB", "GB": "GB",
    "Canada": "CA", "CA": "CA",
    "Mexico": "MX", "MX": "MX",
    "New Zealand": "NZ", "NZ": "NZ",
}

# Map US state name → abbreviation for normalization
US_STATE_NAME_TO_ABBR = {
    "Alabama": "AL", "Alaska": "AK", "Arizona": "AZ", "Arkansas": "AR", "California": "CA",
    "Colorado": "CO", "Connecticut": "CT", "Delaware": "DE", "Florida": "FL", "Georgia": "GA",
    "Hawaii": "HI", "Idaho": "ID", "Illinois": "IL", "Indiana": "IN", "Iowa": "IA",
    "Kansas": "KS", "Kentucky": "KY", "Louisiana": "LA", "Maine": "ME", "Maryland": "MD",
    "Massachusetts": "MA", "Michigan": "MI", "Minnesota": "MN", "Mississippi": "MS",
    "Missouri": "MO", "Montana": "MT", "Nebraska": "NE", "Nevada": "NV", "New Hampshire": "NH",
    "New Jersey": "NJ", "New Mexico": "NM", "New York": "NY", "North Carolina": "NC",
    "North Dakota": "ND", "Ohio": "OH", "Oklahoma": "OK", "Oregon": "OR", "Pennsylvania": "PA",
    "Rhode Island": "RI", "South Carolina": "SC", "South Dakota": "SD", "Tennessee": "TN",
    "Texas": "TX", "Utah": "UT", "Vermont": "VT", "Virginia": "VA", "Washington": "WA",
    "West Virginia": "WV", "Wisconsin": "WI", "Wyoming": "WY", "District of Columbia": "DC",
    "Washington DC": "DC", "Puerto Rico": "PR", "Guam": "GU",
}


def strip_accents(s):
    if not s:
        return ""
    return "".join(c for c in unicodedata.normalize("NFKD", str(s))
                   if not unicodedata.combining(c))


def norm_country(raw):
    if not raw:
        return ""
    s = str(raw).strip()
    if s in COUNTRY_NAME_TO_CODE:
        return COUNTRY_NAME_TO_CODE[s]
    up = s.upper()
    if up in COUNTRY_NAME_TO_CODE:
        return COUNTRY_NAME_TO_CODE[up]
    return up[:3]


def norm_state(raw):
    """Return canonical 2-letter state abbr when possible."""
    if not raw:
        return ""
    s = str(raw).strip()
    if not s:
        return ""
    # Already 2-letter
    if len(s) == 2 and s.isupper():
        return s
    # Map full name → abbr
    return US_STATE_NAME_TO_ABBR.get(s.title(), s)


def norm_city(raw):
    if not raw:
        return ""
    return strip_accents(raw).strip().lower()


def norm_addr(raw):
    if not raw:
        return ""
    s = strip_accents(str(raw)).lower()
    # Drop common suffixes/punctuation
    s = re.sub(r"[.,#]", " ", s)
    s = re.sub(r"\b(ste|suite|st|street|ave|avenue|rd|road|dr|drive|blvd|boulevard|hwy|highway|n|s|e|w|nw|ne|sw|se)\b", "", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def geocode(city, state, country_code):
    cc = country_code.upper()
    candidates = []
    if city:
        ckey = norm_city(city)
        bucket = _cities_by_country.get(cc, {})
        if ckey in bucket:
            candidates = bucket[ckey]
    if not candidates and state:
        skey = norm_city(state)
        bucket = _cities_by_country.get(cc, {})
        if skey in bucket:
            candidates = bucket[skey]

    if candidates:
        state_norm = norm_city(state)
        ranked = sorted(
            candidates,
            key=lambda c: (
                0 if strip_accents(c.get("admin1code", "")).lower() == state_norm else 1,
                -(c.get("population", 0) or 0),
            ),
        )
        best = ranked[0]
        return best["latitude"], best["longitude"], "city"

    if cc in COUNTRY_CENTROIDS:
        return COUNTRY_CENTROIDS[cc][0], COUNTRY_CENTROIDS[cc][1], "country"
    return None, None, None


# --------------------------------------------------------------------------- #
# Matching / merging
# --------------------------------------------------------------------------- #
def match_key_by_store_number(store):
    if store.get("storeNumber"):
        return (store.get("chain"), str(store["storeNumber"]).strip())
    return None


def match_key_by_city_addr(store):
    city = norm_city(store.get("city"))
    addr = norm_addr(store.get("address"))[:20]
    if city and addr:
        return (store.get("chain"), city, addr)
    if city:
        # Independent stores have no address — match by chain + city + state
        return (store.get("chain"), city, norm_state(store.get("state")))
    return None


def first_nonempty(*vals):
    for v in vals:
        if v not in (None, "", [], {}):
            return v
    return None


def merge_into_existing(existing, new):
    """Update 'existing' in place by filling NULL/empty fields from 'new'."""
    changed = False

    # If existing has no storeNumber but new does, copy it
    if not existing.get("storeNumber") and new.get("storeNumber"):
        existing["storeNumber"] = str(new["storeNumber"])
        changed = True

    # Fill missing location fields
    for field in ("city", "state", "country", "address", "postalCode", "phone"):
        if not existing.get(field) and new.get(field):
            existing[field] = new[field]
            changed = True

    # countryCode: prefer existing, else use new
    if not existing.get("countryCode") and new.get("countryCode"):
        existing["countryCode"] = new["countryCode"]
        changed = True

    # Dates: only fill if existing is null
    for field in ("openedDate", "closedDate", "renamedDate"):
        if not existing.get(field) and new.get(field):
            existing[field] = new[field]
            changed = True

    # Active status: if existing is null and new is set, take new
    if existing.get("active") is None and new.get("active") is not None:
        existing["active"] = new["active"]
        changed = True

    # renamedTo, specialty, notes: append rather than overwrite
    if new.get("renamedTo") and new["renamedTo"] not in (existing.get("renamedTo") or ""):
        existing["renamedTo"] = (existing.get("renamedTo") or "") + (" | " if existing.get("renamedTo") else "") + new["renamedTo"]
        changed = True
    if new.get("specialty") and new["specialty"] not in (existing.get("specialty") or ""):
        existing["specialty"] = (existing.get("specialty") or "") + (" | " if existing.get("specialty") else "") + new["specialty"]
        changed = True
    if new.get("notes") and new["notes"] not in (existing.get("notes") or ""):
        existing["notes"] = (existing.get("notes") or "") + (" | " if existing.get("notes") else "") + f"[{new.get('source', '')}] " + new["notes"]
        changed = True

    return changed


def main():
    existing = json.loads(EXISTING.read_text(encoding="utf-8"))
    new_entries = []
    if NEW_TXT.exists():
        new_entries.extend(json.loads(NEW_TXT.read_text(encoding="utf-8")))
    if NEW_PDF.exists():
        new_entries.extend(json.loads(NEW_PDF.read_text(encoding="utf-8")))

    print(f"Existing stores: {len(existing)}")
    print(f"New entries to merge: {len(new_entries)} "
          f"(txt: {sum(1 for e in new_entries if e.get('source') == 'txt')}, "
          f"pdf: {sum(1 for e in new_entries if e.get('source') == 'pdf')})")

    # Build match indexes for existing stores
    by_store_num = {}
    by_city_addr = {}
    for s in existing:
        k = match_key_by_store_number(s)
        if k:
            by_store_num.setdefault(k, []).append(s)
        k2 = match_key_by_city_addr(s)
        if k2:
            by_city_addr.setdefault(k2, []).append(s)

    # Counters
    updated = 0
    added = 0
    no_match_added = 0
    new_id_counter = {}  # chain -> next int

    def next_id(chain, source):
        prefix_chain = {
            "Blockbuster": "bb",
            "Movie Gallery": "mg",
            "Hollywood Video": "hv",
            "Video Ezy": "ve",
            "Family Video": "fv",
            "Xtra-Vision": "xv",
            "Erols": "er",
            "Errols (South America)": "err",
            "Mammoth Video": "mv",
            "Jumbo Video": "jv",
            "Rogers Plus": "rp",
            "West Coast Video": "wcv",
            "Independent": "ind",
        }.get(chain, "xx")
        prefix_src = source[:1]  # 't' for txt, 'p' for pdf
        key = (prefix_chain, prefix_src)
        new_id_counter[key] = new_id_counter.get(key, 0) + 1
        return f"{prefix_chain}-{prefix_src}{new_id_counter[key]:05d}"

    # Geocode cache (city, state, country) → (lat, lng, src)
    geocode_cache = {}

    def geocode_with_cache(s):
        key = (s.get("city", "").lower(), norm_state(s.get("state")), norm_country(s.get("country")))
        if key in geocode_cache:
            return geocode_cache[key]
        lat, lng, src = geocode(s.get("city"), s.get("state"), norm_country(s.get("country")))
        geocode_cache[key] = (lat, lng, src)
        return lat, lng, src

    # Pre-populate geocode cache from existing entries
    for s in existing:
        if s.get("lat") is not None:
            key = (s.get("city", "").lower(), norm_state(s.get("state")), norm_country(s.get("country")))
            geocode_cache[key] = (s.get("lat"), s.get("lng"), s.get("geoSource"))

    for new in new_entries:
        # Try matching by store number first
        match = None
        k = match_key_by_store_number(new)
        if k and k in by_store_num:
            # Prefer the existing entry whose storeNumber matches exactly
            for cand in by_store_num[k]:
                if str(cand.get("storeNumber", "")).strip() == str(new["storeNumber"]).strip():
                    match = cand
                    break
            if not match:
                match = by_store_num[k][0]

        # Fallback: match by city + address
        if not match:
            k2 = match_key_by_city_addr(new)
            if k2 and k2 in by_city_addr:
                match = by_city_addr[k2][0]

        if match:
            changed = merge_into_existing(match, new)
            if changed:
                updated += 1
        else:
            # Add as new entry
            sid = next_id(new.get("chain", "Custom"), new.get("source", "t"))
            store_obj = {
                "id": sid,
                "chain": new.get("chain", "Custom"),
                "city": new.get("city", ""),
                "state": new.get("state", ""),
                "country": new.get("country", ""),
                "countryCode": norm_country(new.get("country")),
                "address": new.get("address", ""),
                "postalCode": "",
                "phone": "",
                "storeNumber": str(new.get("storeNumber", "") or ""),
                "lat": None,
                "lng": None,
                "geoSource": None,
                "active": new.get("active"),
                "openedDate": new.get("openedDate"),
                "renamedDate": None,
                "renamedTo": new.get("renamedTo", ""),
                "closedDate": new.get("closedDate"),
                "specialty": new.get("specialty", ""),
                "notes": new.get("notes", ""),
                "images": [],
            }
            # Geocode
            lat, lng, src = geocode_with_cache(store_obj)
            store_obj["lat"] = lat
            store_obj["lng"] = lng
            store_obj["geoSource"] = src
            existing.append(store_obj)
            added += 1
            no_match_added += 1
            # Add to indexes so future new entries can match this one too
            k = match_key_by_store_number(store_obj)
            if k:
                by_store_num.setdefault(k, []).append(store_obj)
            k2 = match_key_by_city_addr(store_obj)
            if k2:
                by_city_addr.setdefault(k2, []).append(store_obj)

    # Also re-geocode any existing entries that lack lat/lng
    re_geocoded = 0
    for s in existing:
        if s.get("lat") is None:
            lat, lng, src = geocode_with_cache(s)
            if lat is not None:
                s["lat"] = lat
                s["lng"] = lng
                s["geoSource"] = src
                re_geocoded += 1

    # Compute new bounding box
    lats = [s["lat"] for s in existing if s.get("lat") is not None]
    lngs = [s["lng"] for s in existing if s.get("lng") is not None]
    bbox = {
        "minLat": min(lats) if lats else None,
        "maxLat": max(lats) if lats else None,
        "minLng": min(lngs) if lngs else None,
        "maxLng": max(lngs) if lngs else None,
    }

    # Counts per chain
    counts_per_chain = {}
    for s in existing:
        counts_per_chain[s["chain"]] = counts_per_chain.get(s["chain"], 0) + 1

    stats = {
        "totalStores": len(existing),
        "geocoded": sum(1 for s in existing if s.get("lat") is not None),
        "cityMatched": sum(1 for s in existing if s.get("geoSource") == "city"),
        "countryMatched": sum(1 for s in existing if s.get("geoSource") == "country"),
        "failed": sum(1 for s in existing if s.get("lat") is None),
        "countsPerChain": counts_per_chain,
        "bbox": bbox,
        "mapBordersPx": {"left": 76, "top": 69, "right": 86, "bottom": 89},  # legacy
        "mergeStats": {
            "updated": updated,
            "added": added,
            "reGeocoded": re_geocoded,
        },
    }

    # Write outputs
    OUT_STORES.write_text(json.dumps(existing, ensure_ascii=False, indent=2), encoding="utf-8")
    OUT_STATS.write_text(json.dumps(stats, ensure_ascii=False, indent=2), encoding="utf-8")

    # GeoJSON
    features = []
    for s in existing:
        if s.get("lat") is None:
            continue
        features.append({
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [s["lng"], s["lat"]]},
            "properties": {
                "id": s["id"],
                "chain": s["chain"],
                "storeName": f"{s['chain']} - {s['city']}",
                "city": s["city"],
                "state": s["state"],
                "country": s["country"],
                "countryCode": s["countryCode"],
                "address": s["address"],
                "postalCode": s.get("postalCode", ""),
                "phone": s.get("phone", ""),
                "storeNumber": s.get("storeNumber", ""),
                "active": s.get("active"),
                "openedDate": s.get("openedDate"),
                "renamedDate": s.get("renamedDate"),
                "renamedTo": s.get("renamedTo"),
                "closedDate": s.get("closedDate"),
                "specialty": s.get("specialty"),
                "notes": s.get("notes"),
                "images": s.get("images", []),
                "geoSource": s.get("geoSource"),
            },
        })
    geojson = {
        "type": "FeatureCollection",
        "features": features,
        "bbox": [bbox["minLng"], bbox["minLat"], bbox["maxLng"], bbox["maxLat"]],
    }
    OUT_GEOJSON.write_text(json.dumps(geojson, ensure_ascii=False, indent=2), encoding="utf-8")

    # Summary
    print()
    print("=" * 60)
    print("MERGE SUMMARY")
    print("=" * 60)
    print(f"Existing entries (before): {len(existing) - added}")
    print(f"New entries processed:     {len(new_entries)}")
    print(f"  → matched + updated:     {updated}")
    print(f"  → no match → added:      {added}")
    print(f"Re-geocoded existing:      {re_geocoded}")
    print(f"Final total stores:        {len(existing)}")
    print()
    print("Counts per chain (final):")
    for chain, n in sorted(counts_per_chain.items(), key=lambda x: -x[1]):
        print(f"  {chain:25s} {n}")
    print()
    print(f"Bounding box (lat/lng):")
    print(f"  SW = ({bbox['minLat']:.4f}, {bbox['minLng']:.4f})")
    print(f"  NE = ({bbox['maxLat']:.4f}, {bbox['maxLng']:.4f})")
    print()
    print("Files updated:")
    for p in [OUT_STORES, OUT_GEOJSON, OUT_STATS]:
        print(f"  {p}  ({p.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
