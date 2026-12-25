"""Beelden in de huisstijl van stam-core.nl: gedeelde links, social posts en WhatsApp-verhaal.

    python tools/huisstijl/beeld.py <bestand.json> <uitvoermap>

Het json-bestand is een lijst. Per beeld:
  {"naam": "tip-1", "formaat": ["post", "verhaal"], "kop": ["Regel een", "regel twee"], "sub": "...", "voet": "stam-core.nl"}
Bij een oplevering of review erbij:
  "beeld": "home-lisette-1200.webp"  (een echte foto of schermafbeelding uit img/, of een volledig pad)
  "citaat": "letterlijk uit de Google-review", "wie": "Lisette Comperen, Autorijschool Lisette"

Formaten: link 1200x630, post 1080x1350 (Instagram), vierkant 1080x1080, verhaal 1080x1920 (WhatsApp en Instagram),
linkedin en facebook (omslagfoto van de bedrijfspagina) en profiel (het logo, rond af te snijden).
"kleur": "fel" (de kleur van het logo) of "licht" geeft een andere achtergrond; het logo staat dan onderin op donkerblauw.
Vierkant is met een beeld te klein voor een citaat; dat valt daar dus weg.
De beelden voor gedeelde links van de site maakt seo/scripts/og.py, met dezelfde opmaak.
"""
import html
import json
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

import huis

MATEN = {"link": (1200, 630), "post": (1080, 1350), "vierkant": (1080, 1080), "verhaal": (1080, 1920),
         "linkedin": (2256, 382), "facebook": (1702, 630), "profiel": (800, 800)}

CSS = """
*{box-sizing:border-box;margin:0;padding:0}
body{position:relative;display:flex;flex-direction:column;width:var(--b);height:var(--h);overflow:hidden;background:#020617;color:#cbd5e1;font-family:Figtree,sans-serif}
.in{position:relative;flex:1;min-height:0;display:flex;flex-direction:column;padding:var(--p) var(--p) calc(var(--p)*.7)}
.logo{display:flex;align-items:center;gap:calc(var(--l)*.3)}
.logo i{display:grid;place-items:center;width:var(--l);height:var(--l);border-radius:calc(var(--l)*.22);background:linear-gradient(to bottom right,#38bdf8,#34d399);color:#020617;font:700 calc(var(--l)*.39) LogoNaam}
.logo b{display:block;color:#fff;font:700 calc(var(--l)*.47)/1.2 LogoNaam;letter-spacing:-.02em}
.logo small{display:block;color:#94a3b8;font:500 calc(var(--l)*.26)/1.3 LogoRegel;letter-spacing:.2em}
h1{color:#fff;font:800 var(--k)/.98 Bricolage;letter-spacing:-.035em}
h1 span{display:block;width:max-content;white-space:nowrap}
.sub{font-size:var(--s);line-height:1.35;text-wrap:balance}
.voet{flex:none;display:flex;align-items:center;height:var(--v);padding:0 var(--p);background:#36c8c9;color:#020617;font-size:calc(var(--v)*.36);font-weight:600}
.foto{object-fit:cover;object-position:top}
q{display:block;color:#fff;font-weight:600;quotes:'"' '"';text-wrap:pretty}
.wie{margin-top:.5em}

.link{--p:64px;--l:58px;--k:112px;--s:33px;--v:84px}
.link .tekst{margin:auto 0;padding-top:36px}.link .sub{margin-top:26px}
.link.met{--k:88px}.link.met .in{padding-right:500px}
.link .foto{position:absolute;right:0;top:0;width:440px;height:546px;object-position:50% 20%}

.post,.vierkant,.verhaal{--p:76px;--l:76px;--k:148px;--s:42px;--v:112px}
.vierkant{--k:128px}
.staand h1{margin-top:auto}.staand .sub{margin-top:36px}.staand:not(.met):not(.quote) .sub{margin-bottom:auto}
.staand.met .in{padding-bottom:0}
.staand.met h1{--k:104px;margin-top:64px}
.staand.met .foto{flex:none;width:100%;aspect-ratio:16/10;margin-top:52px;border-radius:18px}
.staand.met .rest{flex:1;display:flex;flex-direction:column;justify-content:center;min-height:0}
.staand q{font-size:44px;line-height:1.3}.staand .wie{font-size:32px}
.staand.quote:not(.met) q{margin:auto 0 0;font:800 76px/1.08 Bricolage;letter-spacing:-.025em}
.staand.quote:not(.met) .wie{margin:40px 0 auto;font-size:38px}
.vierkant.met h1{--k:84px;margin-top:40px}.vierkant.met .foto{aspect-ratio:auto;flex:1;min-height:0;margin:36px 0 48px}
.post.met h1{margin-top:48px}.post.met .foto{aspect-ratio:16/9;margin-top:42px}
.zoek{display:flex;align-items:center;gap:26px;margin-top:auto;padding:34px 40px;border-radius:999px;background:#fff;color:#020617;font-size:46px;font-weight:600;white-space:nowrap}
.zoek svg{flex:none;width:46px;height:46px}.zoek+h1{margin-top:64px!important}
.fel{background:#36c8c9;color:#020617}.fel h1,.fel q{color:#020617}
.licht{background:#fff;color:#475569}.licht h1,.licht q{color:#020617}.licht .zoek{border:3px solid #cbd5e1}
.fel .voet,.licht .voet{justify-content:space-between;height:168px;background:#020617;color:#fff;font-size:38px}
.staand.fel .in,.staand.licht .in{padding-top:56px}
.licht .foto{border:2px solid #cbd5e1}
.staand.fel:not(.met) h1,.staand.licht:not(.met) h1{margin-top:auto}
.staand.met.portret .foto{aspect-ratio:auto;flex:1;min-height:0;object-position:50% 45%;margin:44px 0 0;border-radius:18px 18px 0 0}
.staand.met.portret .rest{flex:none;order:-1;margin-top:0}.staand.portret .logo{order:-3}.staand.portret .in>h1{order:-2}.staand.portret .sub{margin-top:24px}
.verhaal.fel .voet,.verhaal.licht .voet{height:330px}

.linkedin .in{padding:0 420px 0 610px;justify-content:center}.linkedin{--p:0px;--v:0px;--k:108px}
.linkedin .voet{justify-content:center;width:420px;position:absolute;right:0;top:0;height:100%;padding:0;font-size:56px}
.facebook .in{padding:0 320px;justify-content:center;text-align:center}.facebook{--p:0px;--v:0px;--k:132px;--s:38px}.facebook h1 span{margin:0 auto}
.facebook .sub{margin-top:28px;font-size:38px}.facebook .voet{height:96px;padding:0;justify-content:center;font-size:36px}
.profiel{--l:440px;align-items:center;justify-content:center}
/* Bovenin en onderin een verhaal zet de app zijn eigen knoppen: daar blijft het leeg */
.verhaal .in{padding-top:230px}.verhaal .voet{height:330px;align-items:flex-start;padding-top:44px;font-size:46px}
.verhaal{--k:168px;--s:50px}.verhaal.met h1{--k:120px}.verhaal q{font-size:52px}
"""

LOEP = '<svg viewBox="0 0 24 24" fill="none" stroke="#0b7a80" stroke-width="3" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="7"/><path d="M16 16l5 5"/></svg>'

# Laat de kop en het citaat krimpen tot alles past.
PAS = """document.fonts.ready.then(()=>{const in_=document.querySelector('.in'),b=in_.clientWidth-parseFloat(getComputedStyle(in_).paddingLeft)-parseFloat(getComputedStyle(in_).paddingRight);
const krimp=(e,past)=>{if(!e)return;let g=parseFloat(getComputedStyle(e).fontSize);while(!past()&&g>24){g-=2;e.style.fontSize=g+'px'}};
const h=document.querySelector('h1');krimp(h,()=>[...h.children].every(x=>x.offsetWidth<=b)&&in_.scrollHeight<=in_.clientHeight);
const q=document.querySelector('q'),r=document.querySelector('.rest')||in_;krimp(q,()=>r.scrollHeight<=r.clientHeight&&in_.scrollHeight<=in_.clientHeight)})"""


def pagina(formaat: str, kop=(), sub: str = "", voet: str = "stam-core.nl", beeld: str = "", citaat: str = "", wie: str = "", kleur: str = "", zoek: str = "", portret: bool = False, **_) -> str:
    e = html.escape
    b, h = MATEN[formaat]
    foto = ""
    if beeld:
        pad = Path(beeld) if Path(beeld).is_absolute() else huis.ROOT / "img" / beeld
        foto = f'<img class="foto" src="{pad.as_uri()}" alt="">'
    titel = f"<h1>{''.join(f'<span>{e(r)}</span>' for r in kop)}</h1>" if kop else ""
    if formaat == "profiel":
        return _html("profiel", b, h, '<div class="logo"><i>SC</i></div>', "")
    zoekbalk = f'<div class="zoek">{LOEP}{e(zoek)}</div>' if zoek else ""
    onder = f'<p class="sub">{e(sub)}</p>' if sub else ""
    quote = f'<q>{e(citaat)}</q><p class="wie">{e(wie)}</p>' if citaat else ""
    klas = " ".join([formaat, "" if formaat == "link" else "staand", "met" if beeld else "", "quote" if citaat else ""])
    if formaat in ("linkedin", "facebook"):
        return _html(formaat, b, h, f'<div class="in">{titel}{onder}</div>', voet)
    klas += f" {kleur}" + (" portret" if portret else "")
    if formaat == "link":
        return _html(klas, b, h, f'<div class="in">{huis.LOGO}<div class="tekst">{titel}{onder}</div></div>{foto}', voet)
    rest = f'<div class="rest">{onder}{quote}</div>' if beeld and formaat != "vierkant" else (onder + quote if not beeld else "")
    return _html(klas, b, h, f'<div class="in">{"" if kleur else huis.LOGO}{zoekbalk}{titel}{foto}{rest}</div>', voet, bool(kleur))


def _html(klas: str, b: int, h: int, inhoud: str, voet: str, logo_onder: bool = False) -> str:
    onder = f'<div class="voet">{huis.LOGO if logo_onder else ""}<span>{html.escape(voet)}</span></div>' if voet else ""
    return (f'<!doctype html><html lang="nl"><meta charset="utf-8"><style>{huis.letters()}{CSS}</style>'
            f'<body class="{klas}" style="--b:{b}px;--h:{h}px">{inhoud}{onder}<script>{PAS}</script></body></html>')


def maak(uit: Path, formaat: str, **inhoud) -> Path:
    """Maakt een beeld; .jpg of .png volgt uit de naam van het uitvoerbestand."""
    uit = Path(uit)
    with tempfile.TemporaryDirectory(prefix="beeld-") as t:
        bron, png = Path(t) / "b.html", Path(t) / "b.png"
        bron.write_text(pagina(formaat, **inhoud), encoding="utf-8")
        # Chrome tekent heel soms een blokje verkeerd: pas goed als twee keer achter elkaar hetzelfde eruit komt.
        vorige = None
        for _ in range(5):
            huis.plaatje(bron, png, *MATEN[formaat])
            if png.read_bytes() == vorige:
                break
            vorige = png.read_bytes()
        else:
            sys.exit(f"Beeld blijft verschillen: {uit}")
        uit.parent.mkdir(parents=True, exist_ok=True)
        with Image.open(png) as im:
            if im.size != MATEN[formaat]:
                sys.exit(f"Verkeerde maat {im.size}: {uit}")
            im = im.convert("RGB")
            im.save(uit, **({"quality": 90, "optimize": True, "progressive": True} if uit.suffix == ".jpg" else {"optimize": True}))
    return uit


def maak_alle(taken: list) -> None:
    """taken: (uitvoerbestand, formaat, inhoud). Vier tegelijk, anders duurt het lang."""
    with ThreadPoolExecutor(4) as p:
        for uit in p.map(lambda t: maak(t[0], t[1], **t[2]), taken):
            print(f"  beeld: {uit.name}")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    maak_alle([(Path(sys.argv[2]) / f"{b['naam']}-{f}.png", f, {k: v for k, v in b.items() if k != "formaat"})
               for b in json.loads(Path(sys.argv[1]).read_text(encoding="utf-8")) for f in b["formaat"]])
