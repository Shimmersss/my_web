"""Rebuild the local HYG 4.1 subset with Python 3 and the archived source CSV."""
import argparse
import csv
import hashlib
import json
from pathlib import Path

SOURCE = ("https://raw.githubusercontent.com/astronexus/HYG-Database/"
          "c7f7f883fe678cc7680169a50ccd7dcc49b060ce/hyg/CURRENT/hygdata_v41.csv")
CHECKSUM = "d9f69fd86bbf90a4e4d52b4c5c53eacfa6dfc0bfdef85bfd94f095e0bebe4ebd"
OUTPUT = Path(__file__).resolve().parents[1] / "src" / "views" / "Observatory" / "hyg.json"


def load_stars(source):
    if hashlib.sha256(source.read_bytes()).hexdigest() != CHECKSUM:
        raise ValueError(f"Expected the unmodified HYG 4.1 CSV from {SOURCE}")
    stars = []
    with source.open(encoding="utf-8", newline="") as data:
        for row in csv.DictReader(data):
            if not row["hip"] or float(row["mag"]) > 5.5:
                continue
            parsecs = float(row["dist"])
            stars.append([int(row["hip"]), float(row["ra"]), float(row["dec"]),
                          float(row["mag"]), float(row["ci"]) if row["ci"] else None,
                          parsecs if parsecs < 100000 else None])
    return sorted(stars, key=lambda star: (star[3], star[0]))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv", type=Path, help=f"Download {SOURCE} first")
    parser.add_argument("--output", default=OUTPUT, type=Path)
    args = parser.parse_args()
    stars = load_stars(args.csv)
    metadata = {
        "source": SOURCE,
        "author": "David Nash (Astronexus), HYG Database v4.1",
        "license": "CC BY-SA 4.0",
        "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/",
        "changes": ("Shimmer Desk retained stars with a HIP number and visual magnitude <= 5.5, "
                    "selected six fields, converted missing or uncertain distances and missing "
                    "colour indices to null, and sorted by visual magnitude and HIP number. "
                    "This JSON subset is distributed under the same license as the source."),
        "fields": ["HIP", "RA_J2000_hours", "Dec_J2000_degrees", "Vmag", "B-V", "distance_pc"],
    }
    rows = ",\n".join("    " + json.dumps(row, separators=(",", ":"), allow_nan=False) for row in stars)
    header = json.dumps(metadata, indent=2).removesuffix("\n}")
    args.output.write_text(header + ',\n  "stars": [\n' + rows + "\n  ]\n}\n", encoding="utf-8")
    print(f"{len(stars)} HYG stars in {args.output}")


if __name__ == "__main__":
    main()
