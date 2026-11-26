"""
Extract all video rental store locations from the Excel workbook,
geocode them at city-level using the local geonamescache DB (no external API),
and emit:
  - download/stores.json         (app-ready, all fields)
  - download/stores.geojson      (GeoJSON FeatureCollection for wiki import)
  - download/map-stats.json      (counts per chain, bbox, totals)
"""

import json
import unicodedata
from pathlib import Path

import openpyxl
import geonamescache

# --------------------------------------------------------------------------- #
# Paths
# --------------------------------------------------------------------------- #
XLSX = Path("/home/z/my-project/upload/Blockbuster Locations (Worldwide).xlsx")
OUT_DIR = Path("/home/z/my-project/download")
OUT_DIR.mkdir(parents=True, exist_ok=True)

# --------------------------------------------------------------------------- #
# GeonamesCache setup
# --------------------------------------------------------------------------- #
gc = geonamescache.GeonamesCache()
_cities_by_country = {}  # country_code -> { lower_name -> [city_dict, ...] }
for city in gc.get_cities().values():
    key = city["countrycode"].upper()
    name_key = strip_accents(city["name"]).lower() if False else \
        "".join(c for c in unicodedata.normalize("NFKD", city["name"])
                if not unicodedata.combining(c)).lower()
    _cities_by_country.setdefault(key, {}).setdefault(name_key, []).append(city)

# Hand-rolled country centroid table for fallback (ISO-2 -> (lat, lng))
COUNTRY_CENTROIDS = {
    "US": (39.8283, -98.5795), "AU": (-25.2744, 133.7751), "AR": (-38.4161, -63.6167),
    "BR": (-14.2350, -51.9253), "IE": (53.4129, -8.2439), "GB": (55.3781, -3.4360),
    "CA": (56.1304, -106.3468), "MX": (23.6345, -102.5528), "NZ": (-40.9006, 174.8860),
    "ZA": (-30.5595, 22.9375), "ES": (40.4637, -3.7492), "PT": (39.3999, -8.2245),
    "DE": (51.1657, 10.4515), "FR": (46.2276, 2.2137), "IT": (41.8719, 12.5674),
    "NL": (52.1326, 5.2913), "BE": (50.5039, 4.4699), "CH": (46.8182, 8.2275),
    "AT": (47.5162, 14.5501), "SE": (60.1282, 18.6435), "NO": (60.4720, 8.4689),
    "DK": (56.2639, 9.5018), "FI": (61.9241, 25.7482), "PL": (51.9194, 19.1451),
    "JP": (36.2048, 138.2529), "KR": (35.9078, 127.7669), "CN": (35.8617, 104.1954),
    "IN": (20.5937, 78.9629), "RU": (61.5240, 105.3188), "TR": (38.9637, 35.2433),
    "GR": (39.0742, 21.8243), "CZ": (49.8175, 15.4730), "HU": (47.1625, 19.5033),
    "RO": (45.9432, 24.9668), "BG": (42.7339, 25.4858), "HR": (45.1000, 15.2000),
    "SK": (48.6690, 19.6990), "SI": (46.1512, 14.9955), "EE": (58.5953, 25.0136),
    "LV": (56.8796, 24.6032), "LT": (55.1694, 23.8813), "IL": (31.0461, 34.8516),
    "AE": (23.4241, 53.8478), "SA": (23.8859, 45.0792), "EG": (26.8206, 30.8025),
    "CL": (-35.6751, -71.5430), "CO": (4.5709, -74.2973), "PE": (-9.1900, -75.0152),
    "VE": (6.4238, -66.5897), "UY": (-32.5228, -55.7658), "PY": (-23.4425, -58.4438),
    "BO": (-16.2902, -63.5887), "EC": (-1.8312, -78.1834),
}

# Map various country spellings to ISO-2 codes
COUNTRY_NAME_TO_CODE = {
    "USA": "US", "U.S.A.": "US", "United States": "US", "United States of America": "US",
    "U.S.": "US", "America": "US", "Unite": "US", "US": "US",
    "Australia": "AU", "AU": "AU", "AUS": "AU",
    "Argentina": "AR", "AR": "AR", "ARG": "AR",
    "Brazil": "BR", "Brasil": "BR", "BR": "BR", "BRA": "BR",
    "Ireland": "IE", "IE": "IE", "IRL": "IE", "Republic of Ireland": "IE",
    "United Kingdom": "GB", "UK": "GB", "GB": "GB", "England": "GB",
    "Great Britain": "GB", "Scotland": "GB", "Wales": "GB", "Northern Ireland": "GB",
    "Canada": "CA", "CA": "CA", "CAN": "CA",
    "Mexico": "MX", "MX": "MX", "MEX": "MX",
    "New Zealand": "NZ", "NZ": "NZ", "NZL": "NZ",
    "South Africa": "ZA", "ZA": "ZA", "ZAF": "ZA",
    "Spain": "ES", "ES": "ES", "ESP": "ES",
    "Portugal": "PT", "PT": "PT", "PRT": "PT",
    "Germany": "DE", "DE": "DE", "DEU": "DE", "Deutschland": "DE",
    "France": "FR", "FR": "FR", "FRA": "FR",
    "Italy": "IT", "IT": "IT", "ITA": "IT", "Italia": "IT",
    "Netherlands": "NL", "NL": "NL", "NLD": "NL", "Holland": "NL",
    "Belgium": "BE", "BE": "BE", "BEL": "BE",
    "Switzerland": "CH", "CH": "CH", "CHE": "CH",
    "Austria": "AT", "AT": "AT", "AUT": "AT",
    "Sweden": "SE", "SE": "SE", "SWE": "SE",
    "Norway": "NO", "NO": "NO", "NOR": "NO",
    "Denmark": "DK", "DK": "DK", "DNK": "DK",
    "Finland": "FI", "FI": "FI", "FIN": "FI",
    "Poland": "PL", "PL": "PL", "POL": "PL",
    "Japan": "JP", "JP": "JP", "JPN": "JP",
    "South Korea": "KR", "Korea": "KR", "KR": "KR", "KOR": "KR",
    "China": "CN", "CN": "CN", "CHN": "CN",
    "India": "IN", "IN": "IN", "IND": "IN",
    "Russia": "RU", "RU": "RU", "RUS": "RU",
    "Turkey": "TR", "TR": "TR", "TUR": "TR",
    "Greece": "GR", "GR": "GR", "GRC": "GR",
    "Czech Republic": "CZ", "Czechia": "CZ", "CZ": "CZ", "CZE": "CZ",
    "Hungary": "HU", "HU": "HU", "HUN": "HU",
    "Romania": "RO", "RO": "RO", "ROU": "RO",
    "Bulgaria": "BG", "BG": "BG", "BGR": "BG",
    "Croatia": "HR", "HR": "HR", "HRV": "HR",
    "Slovakia": "SK", "SK": "SK", "SVK": "SK",
    "Slovenia": "SI", "SI": "SI", "SVN": "SI",
    "Estonia": "EE", "EE": "EE", "EST": "EE",
    "Latvia": "LV", "LV": "LV", "LVA": "LV",
    "Lithuania": "LT", "LT": "LT", "LTU": "LT",
    "Israel": "IL", "IL": "IL", "ISR": "IL",
    "United Arab Emirates": "AE", "UAE": "AE", "AE": "AE", "ARE": "AE",
    "Saudi Arabia": "SA", "SA": "SA", "SAU": "SA",
    "Egypt": "EG", "EG": "EG", "EGY": "EG",
    "Chile": "CL", "CL": "CL", "CHL": "CL",
    "Colombia": "CO", "CO": "CO", "COL": "CO",
    "Peru": "PE", "PE": "PE", "PER": "PE",
    "Venezuela": "VE", "VE": "VE", "VEN": "VE",
    "Uruguay": "UY", "UY": "UY", "URY": "UY",
    "Paraguay": "PY", "PY": "PY", "PRY": "PY",
    "Bolivia": "BO", "BO": "BO", "BOL": "BO",
    "Ecuador": "EC", "EC": "EC", "ECU": "EC",
}


def strip_accents(s):
    if not s:
        return ""
    return "".join(c for c in unicodedata.normalize("NFKD", str(s))
                   if not unicodedata.combining(c))


def norm_country(raw):
    if raw is None:
        return ""
    s = str(raw).strip()
    if not s:
        return ""
    if s in COUNTRY_NAME_TO_CODE:
        return COUNTRY_NAME_TO_CODE[s]
    up = s.upper()
    if up in COUNTRY_NAME_TO_CODE:
        return COUNTRY_NAME_TO_CODE[up]
    return up


def norm_city(raw):
    if raw is None:
        return ""
    return strip_accents(raw).strip().lower()


def geocode(city, state, country_code):
    """Return (lat, lng, source) where source is 'city' or 'country' or None."""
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
# Read the workbook
# --------------------------------------------------------------------------- #
wb = openpyxl.load_workbook(XLSX, read_only=True, data_only=True)

CHAIN_SHEETS = [
    ("Blockbuster", "Blockbuster"),
    ("Hollywood Video", "Hollywood Video"),
    ("Video Ezy", "Video Ezy"),
    ("Family Video", "Family Video"),
    ("Xtra-Vision", "Xtra-Vision"),
    ("Erols", "Erols"),
    ("Errols (South America)", "Errols (South America)"),
    ("Movie Gallery", "Movie Gallery"),
    ("Mammoth Video", "Mammoth Video"),
]

COLS = ["id", "city", "state", "country", "state_country_code",
        "address", "postalcode", "phone", "store_number"]


def clean_str(v):
    if v is None:
        return ""
    if isinstance(v, str):
        return v.strip()
    return str(v).strip()


def read_chain_sheet(sheet_name):
    ws = wb[sheet_name]
    rows = list(ws.iter_rows(values_only=True))
    if not rows:
        return []
    header = rows[0]
    idx = {}
    for i, h in enumerate(header):
        if h and str(h).strip().lower() in COLS:
            idx[str(h).strip().lower()] = i
    out = []
    for r in rows[1:]:
        if not r or not r[0]:
            continue
        rec = {}
        for col in COLS:
            i = idx.get(col)
            rec[col] = r[i] if i is not None and i < len(r) else None
        if not any(v for k, v in rec.items() if k != "id"):
            continue
        out.append(rec)
    return out


all_stores = []
counts = {}
for chain_name, sheet_name in CHAIN_SHEETS:
    rows = read_chain_sheet(sheet_name)
    counts[chain_name] = 0
    for r in rows:
        country_code = norm_country(r.get("country")) or norm_country(r.get("state_country_code"))
        lat, lng, src = geocode(r.get("city"), r.get("state"), country_code)
        store_obj = {
            "id": clean_str(r.get("id")),
            "chain": chain_name,
            "city": clean_str(r.get("city")),
            "state": clean_str(r.get("state")),
            "country": clean_str(r.get("country")),
            "countryCode": country_code,
            "address": clean_str(r.get("address")),
            "postalCode": clean_str(r.get("postalcode")),
            "phone": clean_str(r.get("phone")),
            "storeNumber": clean_str(r.get("store_number")),
            "lat": lat,
            "lng": lng,
            "geoSource": src,
            "active": None,
            "openedDate": None,
            "renamedDate": None,
            "renamedTo": "",
            "closedDate": None,
            "specialty": "",
            "notes": "",
            "images": [],
        }
        all_stores.append(store_obj)
        counts[chain_name] += 1

# --------------------------------------------------------------------------- #
# Compute bounding box of geocoded points
# --------------------------------------------------------------------------- #
lats = [s["lat"] for s in all_stores if s["lat"] is not None]
lngs = [s["lng"] for s in all_stores if s["lng"] is not None]
bbox = {
    "minLat": min(lats) if lats else None,
    "maxLat": max(lats) if lats else None,
    "minLng": min(lngs) if lngs else None,
    "maxLng": max(lngs) if lngs else None,
}

map_borders = {"left": 76, "top": 69, "right": 86, "bottom": 89}

stats = {
    "totalStores": len(all_stores),
    "geocoded": sum(1 for s in all_stores if s["lat"] is not None),
    "cityMatched": sum(1 for s in all_stores if s["geoSource"] == "city"),
    "countryMatched": sum(1 for s in all_stores if s["geoSource"] == "country"),
    "failed": sum(1 for s in all_stores if s["lat"] is None),
    "countsPerChain": counts,
    "bbox": bbox,
    "mapBordersPx": map_borders,
}

with open(OUT_DIR / "stores.json", "w", encoding="utf-8") as f:
    json.dump(all_stores, f, ensure_ascii=False, indent=2)

with open(OUT_DIR / "map-stats.json", "w", encoding="utf-8") as f:
    json.dump(stats, f, ensure_ascii=False, indent=2)

features = []
for s in all_stores:
    if s["lat"] is None:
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
            "postalCode": s["postalCode"],
            "phone": s["phone"],
            "storeNumber": s["storeNumber"],
            "active": s["active"],
            "openedDate": s["openedDate"],
            "renamedDate": s["renamedDate"],
            "renamedTo": s["renamedTo"],
            "closedDate": s["closedDate"],
            "specialty": s["specialty"],
            "notes": s["notes"],
            "images": s["images"],
            "geoSource": s["geoSource"],
        },
    })

geojson = {
    "type": "FeatureCollection",
    "features": features,
    "bbox": [bbox["minLng"], bbox["minLat"], bbox["maxLng"], bbox["maxLat"]],
}
with open(OUT_DIR / "stores.geojson", "w", encoding="utf-8") as f:
    json.dump(geojson, f, ensure_ascii=False, indent=2)

print("=" * 60)
print("EXTRACTION + GEOCODE SUMMARY")
print("=" * 60)
print(f"Total stores extracted : {stats['totalStores']}")
print(f"Geocoded (any)         : {stats['geocoded']}")
print(f"  via city match       : {stats['cityMatched']}")
print(f"  via country fallback : {stats['countryMatched']}")
print(f"Failed                 : {stats['failed']}")
print()
print("Counts per chain:")
for chain, n in counts.items():
    print(f"  {chain:25s} {n}")
print()
print("Bounding box (lat/lng):")
print(f"  SW = ({bbox['minLat']:.4f}, {bbox['minLng']:.4f})")
print(f"  NE = ({bbox['maxLat']:.4f}, {bbox['maxLng']:.4f})")
print()
print(f"Map borders (px)       : L={map_borders['left']} T={map_borders['top']} "
      f"R={map_borders['right']} B={map_borders['bottom']}")
print()
print("Files written:")
for p in ["stores.json", "stores.geojson", "map-stats.json"]:
    fp = OUT_DIR / p
    print(f"  {fp}  ({fp.stat().st_size:,} bytes)")
