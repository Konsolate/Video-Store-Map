"""
Split remaining "Independent" chain stores into individual chain names.

For each store with chain="Independent":
  1. Read the store name from the `specialty` field
  2. If the name contains " | " (multiple stores on one wiki line),
     split into separate stores — one per name
  3. Move the name to the `chain` field, clear `specialty`
  4. Add tags: ["independent"] to the store
  5. Also tag existing dynamically-named stores (that were previously split
     from Independent by the user) with tags: ["independent"]

Also tags all stores that were previously split from "Independent" (those
with id starting with "ind-" and chain != "Independent") with the
"independent" tag, so they show up in the Independent filter group.

Updates download/stores.json + download/stores.geojson in place.
"""
import json
import re
from pathlib import Path

STORES_JSON = Path("/home/z/my-project/download/stores.json")
GEOJSON = Path("/home/z/my-project/download/stores.geojson")
STATS = Path("/home/z/my-project/download/map-stats.json")


def clean_name(name: str) -> str:
    """Strip parenthetical aliases and whitespace from a store name."""
    name = name.strip()
    # Remove parenthetical notes like "Bizarro World (Four Star Movies)" → "Bizarro World"
    name = re.sub(r"\s*\([^)]*\)\s*", "", name)
    return name.strip()


def split_multi_names(specialty: str) -> list[str]:
    """Split a specialty field that may contain multiple names separated by ' | '."""
    if not specialty:
        return []
    parts = [clean_name(p) for p in specialty.split("|")]
    return [p for p in parts if p]


def main():
    stores = json.loads(STORES_JSON.read_text(encoding="utf-8"))
    print(f"Loaded {len(stores)} stores")

    new_stores = []
    split_count = 0
    tagged_count = 0

    for s in stores:
        # Ensure tags field exists
        if "tags" not in s or s["tags"] is None:
            s["tags"] = []

        if s.get("chain") == "Independent":
            specialty = s.get("specialty", "") or ""
            names = split_multi_names(specialty)

            if len(names) == 0:
                # No name found — keep as Independent, just add tag
                s["tags"] = list(set(s["tags"] + ["independent"]))
                s["specialty"] = ""
                tagged_count += 1
                new_stores.append(s)
            elif len(names) == 1:
                # Single name — just move it
                s["chain"] = names[0]
                s["tags"] = list(set(s["tags"] + ["independent"]))
                s["specialty"] = ""
                tagged_count += 1
                new_stores.append(s)
            else:
                # Multiple names — split into separate stores
                split_count += 1
                for i, name in enumerate(names):
                    new_s = dict(s)  # shallow copy
                    new_s["chain"] = name
                    new_s["tags"] = list(set(s["tags"] + ["independent"]))
                    new_s["specialty"] = ""
                    # Give each split store a unique id suffix
                    if i > 0:
                        new_s["id"] = f"{s['id']}-{i+1}"
                    tagged_count += 1
                    new_stores.append(new_s)
        else:
            # Check if this was previously an independent store (id starts with "ind-")
            # and tag it accordingly
            if s.get("id", "").startswith("ind-") and "independent" not in s["tags"]:
                s["tags"] = s["tags"] + ["independent"]
                tagged_count += 1
            new_stores.append(s)

    print(f"Split multi-name entries: {split_count}")
    print(f"Tagged as independent: {tagged_count}")
    print(f"Final store count: {len(new_stores)} (was {len(stores)})")

    # Write updated stores.json
    STORES_JSON.write_text(json.dumps(new_stores, ensure_ascii=False, indent=2), encoding="utf-8")

    # Recount chains
    chains = {}
    for s in new_stores:
        chains[s["chain"]] = chains.get(s["chain"], 0) + 1
    print(f"Distinct chains: {len(chains)}")

    # Count stores with "independent" tag
    ind_count = sum(1 for s in new_stores if "independent" in s.get("tags", []))
    print(f"Stores with 'independent' tag: {ind_count}")

    # Update geojson
    lats = [s["lat"] for s in new_stores if s.get("lat") is not None]
    lngs = [s["lng"] for s in new_stores if s.get("lng") is not None]
    bbox = {
        "minLat": min(lats) if lats else None,
        "maxLat": max(lats) if lats else None,
        "minLng": min(lngs) if lngs else None,
        "maxLng": max(lngs) if lngs else None,
    }
    features = []
    for s in new_stores:
        if s.get("lat") is None:
            continue
        features.append({
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [s["lng"], s["lat"]]},
            "properties": {
                "id": s["id"], "chain": s["chain"], "storeName": f"{s['chain']} - {s['city']}",
                "city": s.get("city", ""), "state": s.get("state", ""), "country": s.get("country", ""),
                "countryCode": s.get("countryCode", ""), "address": s.get("address", ""),
                "postalCode": s.get("postalCode", ""), "phone": s.get("phone", ""),
                "storeNumber": s.get("storeNumber", ""), "active": s.get("active"),
                "openedDate": s.get("openedDate"), "renamedDate": s.get("renamedDate"),
                "renamedTo": s.get("renamedTo"), "closedDate": s.get("closedDate"),
                "specialty": s.get("specialty"), "notes": s.get("notes"),
                "images": s.get("images", []), "tags": s.get("tags", []),
                "geoSource": s.get("geoSource"),
            },
        })
    geojson = {
        "type": "FeatureCollection",
        "features": features,
        "bbox": [bbox["minLng"], bbox["minLat"], bbox["maxLng"], bbox["maxLat"]],
    }
    GEOJSON.write_text(json.dumps(geojson, ensure_ascii=False, indent=2), encoding="utf-8")

    # Update stats
    stats = {
        "totalStores": len(new_stores),
        "geocoded": sum(1 for s in new_stores if s.get("lat") is not None),
        "countsPerChain": chains,
        "bbox": bbox,
        "mapBordersPx": {"left": 76, "top": 69, "right": 86, "bottom": 89},
    }
    STATS.write_text(json.dumps(stats, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"\nFiles updated: stores.json, stores.geojson, map-stats.json")


if __name__ == "__main__":
    main()
