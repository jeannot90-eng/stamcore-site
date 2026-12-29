"""Gedeelde huisstijl voor documenten van Stam Core: letters, logo, prijzen en PDF.

Gebruikt door de websitescan (tools/audit), het voorstel (tools/voorstel) en het maandrapport.
Wijzigt de huisstijl van de site, dan hoeft alleen document.css mee te veranderen.
"""
import base64
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

HIER = Path(__file__).resolve().parent
ROOT = HIER.parents[1]
CONTACT = "info@stam-core.nl, 06 42628444"


def _b64(pad: Path) -> str:
    return base64.b64encode(pad.read_bytes()).decode()


def letters() -> str:
    """@font-face-regels met de letters erin, plus de twee letters van het logo uit src/stijl.css."""
    f = ROOT / "assets" / "fonts"
    regels = [f'@font-face{{font-family:{naam};font-weight:{dik};src:url(data:font/woff2;base64,{_b64(f / bestand)}) format("woff2")}}'
              for naam, dik, bestand in (("Bricolage", 700, "bricolage-grotesque-700.woff2"), ("Bricolage", 800, "bricolage-grotesque-800.woff2"),
                                         ("Figtree", 400, "figtree-400.woff2"), ("Figtree", 600, "figtree-600.woff2"))]
    site = (ROOT / "src" / "stijl.css").read_text(encoding="utf-8")
    return "\n".join(regels + re.findall(r"@font-face \{ font-family: Logo\w+;.*?\}", site))


def css() -> str:
    return letters() + "\n" + (HIER / "document.css").read_text(encoding="utf-8")


LOGO = '<div class="logo"><i>SC</i><div><b>Stam Core</b><small>WEBSITES &amp; LOKALE SEO</small></div></div>'


def euro(n) -> str:
    return f"€{n:,.0f}".replace(",", ".")


def prijzen() -> dict:
    """Alle bedragen uit seo/config.json, de enige bron. Namen zoals ze in het sjabloon staan."""
    p = json.loads((ROOT / "seo" / "config.json").read_text(encoding="utf-8"))["prijzen"]
    uit = {"website": p["website_eenmalig"], "korting": p["jaarkorting_procent"]}
    for k in p["pakketten"]:
        uit[k["id"]] = k["prijs_pm"]
        uit[k["id"] + "_paginas"] = k.get("paginas_pm", 0)
    uit["ads"], uit["ads_opzet"] = p["los"]["prijs_pm"], p["los"]["opzet_eenmalig"]
    uit["starter"] = p["starters"]["prijs_pm"]  # Groei, eerste drie maanden, bedrijf korter dan een jaar bij de KvK
    uit["termijn"] = (uit["website"] + 3 * uit["groei"]) // 3  # een derde van de eerste drie maanden met Groei
    return uit


def browser() -> str:
    for k in (r"C:\Program Files\Google\Chrome\Application\chrome.exe", r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
              shutil.which("chrome") or "", shutil.which("msedge") or "", shutil.which("chromium") or ""):
        if k and os.path.exists(k):
            return k
    sys.exit("Geen Chrome of Edge gevonden.")


def _draai(*opties: str, uitvoer: Path) -> None:
    uitvoer.parent.mkdir(parents=True, exist_ok=True)
    profiel = tempfile.mkdtemp(prefix="stamcore-")
    klaar = Path(profiel) / ("uit" + uitvoer.suffix)
    try:
        subprocess.run([browser(), "--headless=new", "--disable-gpu", f"--user-data-dir={profiel}", *[o.replace("@UIT@", str(klaar)) for o in opties]],
                       capture_output=True, timeout=90)
        for _ in range(40):  # de browser kan eerder terugkeren dan het bestand klaar is
            if klaar.exists() and klaar.stat().st_size:
                break
            time.sleep(0.25)
        else:
            sys.exit(f"Niet gemaakt: {uitvoer}")
        shutil.copyfile(klaar, uitvoer)
    finally:
        shutil.rmtree(profiel, ignore_errors=True)


def pdf(html_bestand: Path, pdf_bestand: Path) -> None:
    _draai("--no-pdf-header-footer", "--virtual-time-budget=4000", "--print-to-pdf=@UIT@", Path(html_bestand).resolve().as_uri(), uitvoer=Path(pdf_bestand))


def plaatje(html_bestand: Path, png_bestand: Path, breed: int, hoog: int) -> None:
    _draai("--hide-scrollbars", f"--window-size={breed},{hoog}", "--virtual-time-budget=4000", "--screenshot=@UIT@",
           Path(html_bestand).resolve().as_uri(), uitvoer=Path(png_bestand))
