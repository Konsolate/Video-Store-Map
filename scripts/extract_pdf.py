"""
Parse the Blockbuster 2011 bankruptcy filing PDF into store dicts.

Each entry spans exactly 3 lines (extracted via pdftotext -layout):

    Line 1:  "          <ADDRESS>                                    REAL PROPERTY LEASE"
    Line 2:  "<STORE#>     <COUNTERPARTY>     $<CURE>"
    Line 3:  "          <CITY>, <ST>                            LEASE END DATE: MM/DD/YYYY"

We walk lines, detect the store# line, then grab address from the line
above and city/state + lease end date from the line below.
"""
import json
import re
import subprocess
from pathlib import Path
from datetime import datetime

PDF = Path("/home/z/my-project/upload/1014997110326000000000002.pdf")
TXT_OUT = Path("/tmp/pdf-text-layout.txt")
OUT = Path("/home/z/my-project/download/_new_pdf_raw.json")


def extract_pdf_text():
    subprocess.run(
        ["pdftotext", "-layout", str(PDF), str(TXT_OUT)],
        check=True,
    )
    return TXT_OUT.read_text(encoding="utf-8", errors="replace")


# Match a store# line: starts with whitespace, 5 digits, then content
# (counterparty + cure amount). The line must NOT be a page header.
# Match a store# line: 5 digits at the BEGINNING of the line (column 0,
# NO leading whitespace), followed by whitespace and the counterparty.
# The no-leading-whitespace requirement is critical — address lines like
# "          17555 SW FARMINGTON ROAD" are indented and must NOT match.
# (Previously used `^\s*(\d{5})` which matched indented address lines
# and created phantom store entries from street numbers.)
STORE_NUM_LINE_RE = re.compile(r"^(\d{5})\s+(.+)$")
# Match "LEASE END DATE: MM/DD/YYYY"
LEASE_DATE_RE = re.compile(r"LEASE END DATE:\s*(\d{1,2}/\d{1,2}/\d{4})", re.IGNORECASE)
# Match "<CITY>, <ST>" anywhere on a line
CITY_STATE_RE = re.compile(r"([A-Z][A-Z .'\-]+?),\s+([A-Z]{2})\b")
# Match "REAL PROPERTY LEASE" — appears at end of address lines
REAL_PROP_RE = re.compile(r"REAL PROPERTY LEASE\s*$")
# Match a cure amount at end of line
CURE_RE = re.compile(r"\$([\d,]+\.\d{2})\s*$")
# Page header lines to skip when scanning
SKIP_PATTERNS = [
    r"^Page \d+ of \d+",
    r"^Designated Contracts",
    r"^Store #\s+Store Address",
    r"^US_ACTIVE",
    r"^Docket #",
    r"^UNITED STATES BANKRUPTCY",
    r"^SOUTHERN DISTRICT",
    r"^In re",
    r"^Chapter 11",
    r"^Case No",
    r"^Jointly Administered",
    r"^Debtors",
    r"^SCHEDULE OF DESIGNATED",
    r"^The Debtors",
    r"^Blockbuster Inc\.|Blockbuster Canada|Blockbuster Digital",
    r"^US_ACTIVE",
    r"^\s*-{5,}",
    r"^\s*\d+\s*$",
]
SKIP_RE = re.compile("|".join(SKIP_PATTERNS))


def parse_pdf(text):
    lines = text.split("\n")
    stores = []

    i = 0
    while i < len(lines):
        line = lines[i]
        stripped = line.strip()

        # Skip header / blank lines
        if not stripped or SKIP_RE.match(stripped):
            i += 1
            continue

        m = STORE_NUM_LINE_RE.match(line)
        if not m:
            i += 1
            continue

        store_num_padded = m.group(1)
        rest = m.group(2)

        # Extract cure amount
        cure_m = CURE_RE.search(rest)
        cure = cure_m.group(1) if cure_m else ""
        counterparty = rest[:cure_m.start()].strip() if cure_m else rest.strip()

        # Look back for the address line (line i-1, possibly skipping blanks/headers)
        address = ""
        for k in range(i - 1, max(i - 4, -1), -1):
            if k < 0:
                break
            prev = lines[k]
            prev_stripped = prev.strip()
            if not prev_stripped or SKIP_RE.match(prev_stripped):
                continue
            # Address line ends with "REAL PROPERTY LEASE"
            if REAL_PROP_RE.search(prev):
                # Strip the "REAL PROPERTY LEASE" suffix and leading whitespace
                addr = re.sub(r"\s*REAL PROPERTY LEASE\s*$", "", prev).strip()
                address = addr
                break
            # Otherwise stop looking (could be the previous entry's city line)
            break

        # Look forward for the city/state + lease end date line
        city = ""
        state_code = ""
        lease_end = ""
        for k in range(i + 1, min(i + 4, len(lines))):
            nxt = lines[k]
            nxt_stripped = nxt.strip()
            if not nxt_stripped or SKIP_RE.match(nxt_stripped):
                continue
            # If we hit another store# line, stop
            if STORE_NUM_LINE_RE.match(nxt):
                break
            # Try city, ST
            if not city:
                csm = CITY_STATE_RE.search(nxt)
                if csm:
                    city = csm.group(1).strip()
                    state_code = csm.group(2).strip()
            # Try lease end date
            if not lease_end:
                ldm = LEASE_DATE_RE.search(nxt)
                if ldm:
                    lease_end = ldm.group(1)
            # If we got both, we can stop early
            if city and lease_end:
                break

        # Convert lease end date (MM/DD/YYYY) → ISO (YYYY-MM-DD)
        closed_iso = None
        if lease_end:
            try:
                dt = datetime.strptime(lease_end, "%m/%d/%Y")
                closed_iso = dt.date().isoformat()
            except ValueError:
                pass

        store_num_int = str(int(store_num_padded))

        stores.append({
            "source": "pdf",
            "chain": "Blockbuster",
            "city": city,
            "state": state_code,
            "country": "USA",
            "address": address,
            "storeNumber": store_num_int,
            "storeNumberPadded": store_num_padded,
            "openedDate": None,
            "closedDate": closed_iso,
            "active": False,
            "notes": f"2011 bankruptcy filing (Case 10-14997). Lease end: {lease_end or 'unknown'}. Counterparty: {counterparty}. Cure: ${cure}.",
            "renamedTo": "",
            "specialty": "",
        })

        i += 1

    return stores


def main():
    text = extract_pdf_text()
    stores = parse_pdf(text)
    OUT.write_text(json.dumps(stores, ensure_ascii=False, indent=2), encoding="utf-8")

    by_state = {}
    for s in stores:
        st = s["state"] or "(none)"
        by_state[st] = by_state.get(st, 0) + 1
    print(f"Parsed {len(stores)} entries from PDF")
    print(f"  With city: {sum(1 for s in stores if s['city'])}")
    print(f"  With state: {sum(1 for s in stores if s['state'])}")
    print(f"  With closed date: {sum(1 for s in stores if s['closedDate'])}")
    print(f"  With address: {sum(1 for s in stores if s['address'])}")
    print(f"  Top states: {sorted(by_state.items(), key=lambda x: -x[1])[:10]}")
    print("\nSample entries:")
    for s in stores[:5]:
        print(f"  #{s['storeNumber']:>5} | {s['address'][:40]:40} | {s['city']:15}, {s['state']:3} | closed: {s['closedDate']}")


if __name__ == "__main__":
    main()
