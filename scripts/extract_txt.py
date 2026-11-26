"""
Parse the Fandom wiki markup export 'Video store list 2.txt' into a flat
list of store dicts.

The file is a concatenation of multiple wiki pages, each starting with a
"ChainName/Locations" or "Blockbuster Locations" header followed by
"Advanced" on the next line. The chains detected are:
  - Blockbuster (US, current + former)
  - Movie Gallery (US + Canada, all former)
  - Jumbo Video (Canada, current + former)
  - Rogers Plus (Canada)
  - West Coast Video (US)
  - Independent (the "List of Video Rental Stores" section, plain text format)

Output: list of dicts with keys:
  source, chain, city, state, country, address, storeNumber,
  openedDate (ISO or None), closedDate (ISO or None),
  active (True/False/None), notes, renamedTo, specialty
"""
import json
import re
from pathlib import Path
from datetime import datetime

TXT = Path("/home/z/my-project/upload/Video store list 2.txt")
OUT = Path("/home/z/my-project/download/_new_txt_raw.json")

US_STATES = {
    "Alabama","Alaska","Arizona","Arkansas","California","Colorado","Connecticut",
    "Delaware","Florida","Georgia","Hawaii","Idaho","Illinois","Indiana","Iowa",
    "Kansas","Kentucky","Louisiana","Maine","Maryland","Massachusetts","Michigan",
    "Minnesota","Mississippi","Missouri","Montana","Nebraska","Nevada","New Hampshire",
    "New Jersey","New Mexico","New York","North Carolina","North Dakota","Ohio",
    "Oklahoma","Oregon","Pennsylvania","Rhode Island","South Carolina","South Dakota",
    "Tennessee","Texas","Utah","Vermont","Virginia","Washington","West Virginia",
    "Wisconsin","Wyoming","District of Columbia","Puerto Rico","Guam","Virgin Islands",
    "Washington DC",
}

CA_PROVINCES = {
    "Alberta","British Columbia","Manitoba","New Brunswick","Newfoundland and Labrador",
    "Nova Scotia","Ontario","Prince Edward Island","Quebec","Saskatchewan",
    "Northwest Territories","Nunavut","Yukon",
}

# Map "ChainName/Locations" or "ChainName Locations" header to canonical chain name
CHAIN_FROM_HEADER = {
    "blockbuster": "Blockbuster",
    "movie gallery": "Movie Gallery",
    "jumbo video": "Jumbo Video",
    "rogers plus": "Rogers Plus",
    "rogers": "Rogers Plus",
    "west coast video": "West Coast Video",
}

MONTHS = {
    "january":1, "february":2, "march":3, "april":4, "may":5, "june":6,
    "july":7, "august":8, "september":9, "october":10, "november":11, "december":12,
    "jan":1, "feb":2, "mar":3, "apr":4, "jun":6, "jul":7, "aug":8, "sep":9,
    "sept":9, "oct":10, "nov":11, "dec":12,
}

US_STATE_ABBR = {
    "AL":"Alabama","AK":"Alaska","AZ":"Arizona","AR":"Arkansas","CA":"California",
    "CO":"Colorado","CT":"Connecticut","DE":"Delaware","FL":"Florida","GA":"Georgia",
    "HI":"Hawaii","ID":"Idaho","IL":"Illinois","IN":"Indiana","IA":"Iowa",
    "KS":"Kansas","KY":"Kentucky","LA":"Louisiana","ME":"Maine","MD":"Maryland",
    "MA":"Massachusetts","MI":"Michigan","MN":"Minnesota","MS":"Mississippi",
    "MO":"Missouri","MT":"Montana","NE":"Nebraska","NV":"Nevada","NH":"New Hampshire",
    "NJ":"New Jersey","NM":"New Mexico","NY":"New York","NC":"North Carolina",
    "ND":"North Dakota","OH":"Ohio","OK":"Oklahoma","OR":"Oregon","PA":"Pennsylvania",
    "RI":"Rhode Island","SC":"South Carolina","SD":"South Dakota","TN":"Tennessee",
    "TX":"Texas","UT":"Utah","VT":"Vermont","VA":"Virginia","WA":"Washington",
    "WV":"West Virginia","WI":"Wisconsin","WY":"Wyoming","DC":"District of Columbia",
    "PR":"Puerto Rico","GU":"Guam",
}


def parse_date(text):
    if not text:
        return None
    t = text.lower()
    m = re.search(r"(\d{1,2}),?\s+(\d{4})", t)
    if m:
        before = t[:m.start()]
        mm = re.search(r"([a-z]+)\s*$", before)
        if mm and mm.group(1) in MONTHS:
            try:
                d = int(m.group(1))
                if 1 <= d <= 31:
                    return datetime(int(m.group(2)), MONTHS[mm.group(1)], d).date().isoformat()
            except ValueError:
                pass
    m = re.search(r"([a-z]+)\s+(\d{4})", t)
    if m and m.group(1) in MONTHS:
        try:
            return datetime(int(m.group(2)), MONTHS[m.group(1)], 1).date().isoformat()
        except ValueError:
            pass
    m = re.search(r"(?:in|prior to|before|since|around|circa|on)\s+(\d{4})", t)
    if m:
        return f"{m.group(1)}-01-01"
    m = re.search(r"\b(19\d{2}|20[0-2]\d)\b", t)
    if m:
        return f"{m.group(1)}-01-01"
    return None


def clean(s):
    if not s:
        return ""
    s = s.strip()
    s = re.sub(r"\[\[([^\]|]+)\|([^\]]+)\]\]", r"\2", s)
    s = re.sub(r"\[\[([^\]]+)\]\]", r"\1", s)
    s = re.sub(r"\{\{[^\}]*\}\}", "", s)
    s = re.sub(r"<ref>[^<]*</ref>", "", s)
    s = re.sub(r"<ref[^>]*/>", "", s)
    s = re.sub(r"\s+", " ", s)
    return s.strip()


def parse_bullet_line(line, state, country, section, chain):
    body = line.lstrip("*").strip()
    if not body:
        return None
    body = clean(body)
    if not body or body.startswith("Category:") or body.startswith("File:"):
        return None

    store_number = ""
    m = re.search(r"Store\s*#\s*([A-Za-z0-9-]+)", body, re.IGNORECASE)
    if m:
        store_number = m.group(1).strip()
        body = (body[:m.start()] + body[m.end():]).strip(" -")

    parts = [p.strip() for p in body.split(" - ") if p.strip()]
    if not parts:
        return None

    city = parts[0]
    address = parts[1] if len(parts) > 1 else ""
    notes = " - ".join(parts[2:]) if len(parts) > 2 else ""

    if "," in city and not state:
        c2, _, s2 = city.partition(",")
        city = c2.strip()
        state = s2.strip()

    opened = None
    closed = None
    renamed_to = ""

    opened_m = re.search(r"open(?:ed)?(?:\s+in)?\s+([^.;]+)", notes, re.IGNORECASE)
    if opened_m:
        d = parse_date(opened_m.group(1))
        if d:
            opened = d

    closed_m = re.search(r"closed(?:\s+in|\s+on)?\s+([^.;]+)", notes, re.IGNORECASE)
    if closed_m:
        d = parse_date(closed_m.group(1))
        if d:
            closed = d

    curr_m = re.search(r"currently\s+([^.;]+)", notes, re.IGNORECASE)
    if curr_m:
        renamed_to = curr_m.group(1).strip().rstrip(",")

    became_m = re.search(r"became\s+([^.;]+)", notes, re.IGNORECASE)
    if became_m and not renamed_to:
        renamed_to = became_m.group(1).strip().rstrip(",")

    if section == "current":
        active = True
    elif section == "former":
        active = False
        if not closed:
            d = parse_date(notes)
            if d:
                closed = d
    else:
        active = None

    return {
        "source": "txt",
        "chain": chain,
        "city": city,
        "state": state,
        "country": country,
        "address": address,
        "storeNumber": store_number,
        "openedDate": opened,
        "closedDate": closed,
        "active": active,
        "notes": notes,
        "renamedTo": renamed_to,
        "specialty": "",
    }


def parse_independent_line(line, state_from_caps):
    """Parse 'Store Name, City, ST - Notes' or 'Store Name - City, ST' from
    the 'List of Video Rental Stores' section (no bullet prefix, ALL CAPS
    state markers between entries)."""
    body = clean(line)
    if not body:
        return None
    if body.startswith("Category:") or body.startswith("File:"):
        return None
    # Skip section markers (ALL CAPS state names already handled elsewhere)
    if body.upper() == body and len(body) < 30:
        return None

    # Format variations:
    #   "Store Name, City, ST"
    #   "Store Name, City, ST - Notes"
    #   "Store Name, City, ST (Notes)"
    # Extract the 2-letter state abbreviation if present
    state_abbr = ""
    m = re.search(r",\s*([A-Z]{2})\b", body)
    if m and m.group(1) in US_STATE_ABBR:
        state_abbr = US_STATE_ABBR[m.group(1)]
        # Truncate the state abbr from body for further parsing
        body_for_name = body[:m.start()] + body[m.end():]
    else:
        body_for_name = body

    # Split on " - " for optional notes
    notes = ""
    if " - " in body_for_name:
        main, _, notes = body_for_name.partition(" - ")
        main = main.strip()
        notes = notes.strip()
    else:
        main = body_for_name.strip()

    # Now main is "Store Name, City" — split on first comma
    store_name = ""
    city = ""
    if "," in main:
        store_name, _, city = main.partition(",")
        store_name = store_name.strip()
        city = city.strip()
    else:
        store_name = main.strip()

    # Notes may contain date info
    closed = parse_date(notes)
    active = None
    if "closed" in notes.lower():
        active = False
    elif "retail only" in notes.lower() or "online" in notes.lower():
        active = None  # ambiguous
    elif "still in business" in notes.lower():
        active = True

    # Strip trailing parenthetical from city
    if "(" in city:
        city = city.split("(")[0].strip()

    return {
        "source": "txt",
        "chain": "Independent",
        "city": city,
        "state": state_abbr or state_from_caps,
        "country": "USA",
        "address": "",
        "storeNumber": "",
        "openedDate": None,
        "closedDate": closed,
        "active": active,
        "notes": notes,
        "renamedTo": "",
        "specialty": store_name,
    }


def detect_chain(line):
    """If line looks like a chain page boundary, return canonical chain name.
    Else None."""
    s = line.strip()
    if not s:
        return None
    # "ChainName/Locations" or "ChainName Locations"
    if s.endswith("/Locations") or s.endswith(" Locations"):
        for key, chain in CHAIN_FROM_HEADER.items():
            if key in s.lower():
                return chain
    if s == "Blockbuster Locations":
        return "Blockbuster"
    if s == "List of Video Rental Stores":
        return "Independent"  # special marker for the independent list
    return None


def main():
    text = TXT.read_text(encoding="utf-8")
    text = text.replace("\r\n", "\n").replace("\r", "\n")

    stores = []

    current_chain = "Blockbuster"  # default for the first section
    current_section = None
    current_state = ""
    current_country = "USA"
    in_independent_list = False

    top_header_re = re.compile(r"^==([^=].*[^=])==\s*$")
    state_header_re = re.compile(r"^===([^=].*[^=])===\s*$")

    for line in text.split("\n"):
        s = line.strip()
        if not s:
            continue

        # Detect chain page boundary
        detected = detect_chain(s)
        if detected:
            current_chain = detected
            current_section = None
            current_state = ""
            in_independent_list = (detected == "Independent")
            if detected == "Independent":
                current_country = "USA"
            continue

        # If we're in the independent video stores list, the format is different
        if in_independent_list:
            # Skip "REMAINING VIDEO..." preamble lines
            if s.startswith("REMAINING") or s.startswith("(Updated"):
                continue
            # ALL CAPS short line = state marker
            if s.upper() == s and 2 <= len(s) <= 30 and not any(c.isdigit() for c in s):
                # Map ALL CAPS state name to title case
                title = s.title()
                if title in US_STATES:
                    current_state = title
                elif s in US_STATE_ABBR:
                    current_state = US_STATE_ABBR[s]
                else:
                    current_state = title  # accept anyway (region like NORTHEAST)
                continue
            # Otherwise it's a store line (no bullet prefix)
            rec = parse_independent_line(s, current_state)
            if rec:
                stores.append(rec)
            continue

        # Normal chain parsing (bullets)
        m = top_header_re.match(s)
        if m:
            h = m.group(1).strip()
            hl = h.lower()
            if hl == "current":
                current_section = "current"
                current_state = ""
            elif hl == "former":
                current_section = "former"
                current_state = ""
            elif hl == "united states":
                current_section = "former"  # Movie Gallery has no current/former split
                current_country = "USA"
                current_state = ""
            elif hl == "canada":
                current_section = "former"
                current_country = "Canada"
                current_state = ""
            else:
                current_section = None
            continue

        m = state_header_re.match(s)
        if m:
            h = m.group(1).strip()
            if h in US_STATES or h in CA_PROVINCES:
                current_state = h
                if h in CA_PROVINCES:
                    current_country = "Canada"
                else:
                    current_country = "USA"
                # If we're in a chain page but no Current/Former top section
                # was declared, default to "former" (most chain pages are
                # historical lists).
                if current_section is None:
                    current_section = "former"
            else:
                current_state = ""
            continue

        if s.startswith("*"):
            if current_section:
                rec = parse_bullet_line(s, current_state, current_country, current_section, current_chain)
                if rec:
                    stores.append(rec)

    OUT.write_text(json.dumps(stores, ensure_ascii=False, indent=2), encoding="utf-8")

    by_chain = {}
    by_country = {}
    for s in stores:
        by_chain[s["chain"]] = by_chain.get(s["chain"], 0) + 1
        by_country[s["country"]] = by_country.get(s["country"], 0) + 1
    print(f"Parsed {len(stores)} entries from txt")
    print("By chain:", by_chain)
    print("By country:", by_country)
    active = sum(1 for s in stores if s["active"] is True)
    closed = sum(1 for s in stores if s["active"] is False)
    unknown = sum(1 for s in stores if s["active"] is None)
    print(f"  Active: {active}, Closed: {closed}, Unknown: {unknown}")
    print(f"  With store #: {sum(1 for s in stores if s['storeNumber'])}")
    print(f"  With opened date: {sum(1 for s in stores if s['openedDate'])}")
    print(f"  With closed date: {sum(1 for s in stores if s['closedDate'])}")
    print(f"  With state: {sum(1 for s in stores if s['state'])}")


if __name__ == "__main__":
    main()
