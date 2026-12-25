"""Beelden voor gedeelde links (1200x630) in de huisstijl. De opmaak staat in tools/huisstijl/beeld.py.

  python seo/scripts/og.py                   -> alles: img/og-default.jpg, de websitescan, steden en kennisartikelen
  python seo/scripts/og.py tilburg wat-is-geo -> alleen deze steden of artikelen

Per stad: img/og/{niche}-{slug}.jpg. Per kennisartikel: img/og/kennis-{slug}.jpg, met de regels uit de
frontmatter "og: [regel1, regel2, sub1, sub2]". build.mjs roept dit script zelf aan als een beeld ontbreekt.
Nodig: Chrome of Edge, en Pillow.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "huisstijl"))
import beeld  # noqa: E402

FOTO = "jeannot-hero-800.webp"


def main(slugs):
    og = ROOT / "img" / "og"
    taken = []
    if not slugs:
        taken.append((ROOT / "img" / "og-default.jpg", "link", dict(
            kop=["Websites en", "lokale SEO voor", "ondernemers"], sub="Gemaakt door Jeannot uit Oosterhout", beeld=FOTO)))
        taken.append((og / "website-scan.jpg", "link", dict(
            kop=["Gratis scan van", "je website"], sub="Direct resultaat, zonder account of e-mailadres", voet="stam-core.nl/website-scan")))
    for f in sorted((ROOT / "seo" / "cities").glob("*.json")):
        c = json.loads(f.read_text(encoding="utf-8"))
        if slugs and c["slug"] not in slugs:
            continue
        niche = json.loads((ROOT / "seo" / "niches" / f"{c['niche']}.json").read_text(encoding="utf-8"))
        taken.append((og / f"{c['niche']}-{c['slug']}.jpg", "link", dict(
            kop=[f"{niche['enkelvoud'].capitalize()} in", c["stad"]], sub=f"Zo staan de {niche['meervoud']} in Google Maps ervoor")))
    for f in sorted((ROOT / "seo" / "articles").glob("*.md")):
        if f.name.startswith("_") or (slugs and f.stem not in slugs):
            continue
        m = re.search(r"^og:\s*(\[.*\])\s*$", f.read_text(encoding="utf-8"), re.M)
        if m:
            r1, r2, *sub = json.loads(m.group(1))
            taken.append((og / f"kennis-{f.stem}.jpg", "link", dict(kop=[r1, r2], sub=" ".join(sub), voet="stam-core.nl/kennis")))
    beeld.maak_alle(taken)


if __name__ == "__main__":
    main(sys.argv[1:])
