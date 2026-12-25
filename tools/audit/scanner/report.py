"""HTML-rapport in de huisstijl van stam-core.nl. Eén zelfstandig .html-bestand.

Opbouw: kop -> scores -> geprioriteerde verbeterpunten -> Core Web Vitals -> checklists
-> pagina's -> links -> concurrentie-gap. render_handmatig() maakt de losse lijst met wat je zelf
nog nakijkt; die is voor intern gebruik en staat dus niet in het rapport.
De opmaak staat in tools/huisstijl/document.css, gedeeld met het voorstel en het maandrapport.
Alle dynamische tekst gaat door e() (HTML-escape).
"""

import datetime as dt
import html
import sys
from pathlib import Path
from urllib.parse import quote_plus

from . import __version__, urls
from .models import FAIL, INFO, PASS, WARN

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "huisstijl"))
import huis  # noqa: E402

BRAND = "Stam Core"
BRAND_URL = "https://stam-core.nl"
BRAND_CONTACT = huis.CONTACT


def e(v) -> str:
    return html.escape("" if v is None else str(v), quote=True)


def light(score) -> str:
    """Stoplichtkleur voor een score 0-100."""
    if score is None:
        return "na"
    return "green" if score >= 90 else "orange" if score >= 50 else "red"


# --------------------------------------------------------------------------- bouwstenen

def ring(score, label: str, sub: str = "") -> str:
    value = "?" if score is None else str(score)
    return f"""<div class="ring {light(score)}"><div class="ring-val">{value}</div><div class="ring-label">{e(label)}</div>
      {f'<div class="ring-sub">{e(sub)}</div>' if sub else ''}</div>"""


ICON = {PASS: "✓", WARN: "!", FAIL: "✕", INFO: "i"}


def checklist(checks: list) -> str:
    rows = []
    for c in checks:
        rows.append(f"""<li class="chk {c['status']}"><span class="ico">{ICON.get(c['status'], '·')}</span>
          <span class="chk-label">{e(c['label'])}</span><span class="chk-detail">{e(c['detail'])}</span></li>""")
    return f'<ul class="checklist">{"".join(rows)}</ul>'


def section(id_: str, title: str, body: str, intro: str = "") -> str:
    return f"""<section id="{id_}"><h2>{e(title)}</h2>{f'<p class="intro">{intro}</p>' if intro else ''}{body}</section>"""


def _kb(n):
    if n is None:
        return "-"
    return f"{n / 1024:.0f} KB" if n < 1024 * 1024 else f"{n / 1024 / 1024:.1f} MB"


# --------------------------------------------------------------------------- secties

def _scores(r: dict) -> str:
    s = r.get("scores") or {}
    rings = [
        ring(s.get("mobile_performance"), "Snelheid mobiel", "PageSpeed"),
        ring(s.get("desktop_performance"), "Snelheid desktop", "PageSpeed"),
        ring(s.get("mobile_seo"), "SEO", "Lighthouse"),
        ring(s.get("mobile_accessibility"), "Toegankelijkheid", "Lighthouse"),
        ring(s.get("mobile_best-practices"), "Best practices", "Lighthouse"),
        ring(s.get("onpage"), "On-page", "eigen check"),
        ring(s.get("technical"), "Techniek", "eigen check"),
        ring(s.get("tracking"), "Meten", "eigen check"),
    ]
    psi = r.get("psi")
    note = ""
    if psi is None:
        note = '<p class="note">PageSpeed is overgeslagen (--no-psi).</p>'
    else:
        errs = [f"{k}: {v.get('error')}" for k, v in psi.items() if v.get("error")]
        if errs:
            note = f'<p class="note warn">PageSpeed gaf een fout: {e("; ".join(errs))}</p>'
    return f'<div class="rings">{"".join(rings)}</div>{note}'


_LEVEL_NL = {"hoog": "Belangrijk", "middel": "Verbeteren", "laag": "Kleiner punt"}


def _findings(findings: list) -> str:
    if not findings:
        return '<p class="empty">Geen verbeterpunten gevonden. Netjes!</p>'
    cards = []
    for i, f in enumerate(findings, 1):
        cards.append(f"""
        <article class="finding {f['level']}">
          <div class="f-num">{i}</div>
          <div class="f-body">
            <div class="f-meta"><span class="pill {f['level']}">{_LEVEL_NL[f['level']]}</span>
              <span class="cat">{e(f['category'])}</span></div>
            <h3>{e(f['title'])}</h3>
            <p class="why">{e(f['why'])}</p>
            <p class="fix"><strong>Oplossing:</strong> {e(f['fix'])}</p>
            {f'<p class="detail">{e(f["detail"])}</p>' if f.get('detail') else ''}
          </div>
        </article>""")
    counts = {lvl: sum(1 for f in findings if f["level"] == lvl) for lvl in ("hoog", "middel", "laag")}
    summary = (f'<div class="fcount"><span class="pill hoog">{counts["hoog"]} belangrijk</span>'
               f'<span class="pill middel">{counts["middel"]} verbeteren</span>'
               f'<span class="pill laag">{counts["laag"]} kleiner</span></div>')
    return summary + "".join(cards)


_CAT_CLASS = {"FAST": "green", "AVERAGE": "orange", "SLOW": "red"}
_CAT_NL = {"FAST": "goed", "AVERAGE": "matig", "SLOW": "slecht"}


_UITLEG = {"LCP": "Belangrijkste deel in beeld", "CLS": "Verspringen tijdens het laden", "FCP": "Eerste tekst of beeld",
           "TBT": "Pagina reageert even niet", "Speed Index": "Pagina zichtbaar gevuld", "INP": "Reactie na een tik of klik",
           "TTFB": "Antwoord van de server"}


def _vitals(r: dict) -> str:
    psi = r.get("psi") or {}
    if not psi:
        return '<p class="empty">Niet gemeten.</p>'
    mob, desk = psi.get("mobile") or {}, psi.get("desktop") or {}

    def lab_cell(run, metric):
        v = (run.get("lab") or {}).get(metric)
        if not v:
            return "<td>-</td>"
        sc = v.get("score")
        cls = "na" if sc is None else "green" if sc >= 0.9 else "orange" if sc >= 0.5 else "red"
        return f'<td><span class="dot {cls}"></span>{e(v.get("display"))}</td>'

    lab_rows = "".join(f"<tr><th>{_UITLEG[m]} <span class='muted small'>{m}</span></th>{lab_cell(mob, m)}{lab_cell(desk, m)}</tr>"
                       for m in ("LCP", "CLS", "FCP", "TBT", "Speed Index"))
    out = f"""<h3>Testmeting van Google</h3>
      <table class="tbl"><thead><tr><th>Wat is gemeten</th><th>Mobiel</th><th>Desktop</th></tr></thead>
      <tbody>{lab_rows}</tbody></table>"""

    def field_table(title, fm, fd):
        if not fm and not fd:
            return ""
        rows = ""
        for m in ("LCP", "INP", "CLS", "FCP", "TTFB"):
            cells = ""
            for f in (fm, fd):
                v = ((f or {}).get("metrics") or {}).get(m)
                if v:
                    cls = _CAT_CLASS.get(v.get("category"), "na")
                    cells += f'<td><span class="dot {cls}"></span>{e(v["display"])} <span class="muted">({_CAT_NL.get(v.get("category"), "?")})</span></td>'
                else:
                    cells += "<td>-</td>"
            rows += f"<tr><th>{_UITLEG[m]} <span class='muted small'>{m}</span></th>{cells}</tr>"
        return f"""<h3>{e(title)}</h3><table class="tbl"><thead><tr><th>Wat is gemeten</th><th>Mobiel</th><th>Desktop</th></tr></thead>
          <tbody>{rows}</tbody></table>"""

    page_field = field_table("Echte bezoekers op deze pagina", mob.get("field"), desk.get("field"))
    origin_field = field_table("Echte bezoekers op de hele site", mob.get("origin_field"), desk.get("origin_field"))
    if page_field or origin_field:
        out += page_field + origin_field
    else:
        out += '<p class="note">Google heeft te weinig bezoekers gemeten om cijfers van echte bezoekers te tonen. Dit is dus alleen de testmeting.</p>'

    opps = mob.get("opportunities") or []
    if opps:
        items = "".join(f'<li><span>{e(o["title"])}</span><span class="muted">{e(o.get("display") or "")}</span></li>'
                        for o in opps)
        out += f'<h3>Grootste snelheidswinst (mobiel)</h3><ul class="opps">{items}</ul>'
    tb = (mob.get("diagnostics") or {}).get("total_bytes")
    if tb:
        out += f'<p class="note">De pagina weegt in totaal {_kb(tb)}.</p>'
    return out


def _technical(r: dict) -> str:
    t = r.get("technical") or {}
    body = checklist(t.get("checks") or [])
    rb = t.get("robots") or {}
    if rb.get("content"):
        body += f'<details><summary>robots.txt</summary><pre>{e(rb["content"][:2000])}</pre></details>'
    w = t.get("weight") or {}
    if w.get("largest"):
        rows = "".join(f'<li><span>{e(x["url"][-90:])}</span><span class="muted">{_kb(x["bytes"])}</span></li>'
                       for x in w["largest"])
        body += f'<details><summary>Zwaarste bestanden (homepage)</summary><ul class="opps">{rows}</ul></details>'
    mc = t.get("mixed_content") or []
    if mc:
        rows = "".join(f'<li><span>{e(m["url"])}</span><span class="muted">{e(m["tag"])} op {e(m["page"][-50:])}</span></li>'
                       for m in mc[:20])
        body += f'<details open><summary>Mixed content</summary><ul class="opps">{rows}</ul></details>'
    return body


def _tracking(r: dict) -> str:
    return checklist((r.get("tracking") or {}).get("checks") or [])


def _onpage(r: dict) -> str:
    pages = r.get("pages") or []
    if not pages:
        return '<p class="empty">Geen pagina\'s geanalyseerd.</p>'
    home = pages[0]
    out = f'<h3>Homepage</h3>{checklist(home["checks"])}'
    out += f'<h3>Site-breed ({len(pages)} pagina\'s)</h3>{checklist((r.get("onpage") or {}).get("checks") or [])}'
    if home.get("headings"):
        out += ('<details><summary>Kopstructuur homepage</summary><pre>'
                + e("\n".join(home["headings"])) + "</pre></details>")
    return out


def _pages(r: dict) -> str:
    pages = r.get("pages") or []
    if not pages:
        return ""
    rows = []
    for p in pages:
        issues = sum(1 for c in p["checks"] if c["status"] in (FAIL, WARN))
        fails = sum(1 for c in p["checks"] if c["status"] == FAIL)
        cls = "red" if fails else "orange" if issues else "green"
        alt = "-" if p["alt_coverage"] is None else f'{p["alt_coverage"]}%'
        rows.append(f"""<tr>
          <td class="path"><a href="{e(p['url'])}">{e(p['path'][:60])}</a><div class="muted small">{e(p['title'][:70])}</div></td>
          <td>{p['title_len']}</td><td>{p['description_len']}</td><td>{p['h1_count']}</td>
          <td>{p['word_count']}</td><td>{alt}</td><td class="small">{e(', '.join(p['schema_types'][:3]) or '-')}</td>
          <td><span class="dot {cls}"></span>{issues}</td></tr>""")
    table = f"""<div class="tbl-wrap"><table class="tbl pages"><thead><tr><th>Pagina</th><th>Title</th><th>Descr.</th>
      <th>H1</th><th>Woorden</th><th>Alt</th><th>Schema</th><th>Punten</th></tr></thead><tbody>{''.join(rows)}</tbody></table></div>"""
    details = "".join(f'<details><summary>{e(p["path"][:80])}</summary>{checklist(p["checks"])}</details>'
                      for p in pages[1:])
    cr = r.get("crawl") or {}
    note = (f'<p class="note">{cr.get("count", 0)} pagina\'s geanalyseerd (limiet {cr.get("limit")}), '
            f'{cr.get("discovered", 0)} interne URL\'s ontdekt.</p>')
    return note + table + details


def _links(r: dict) -> str:
    lk = r.get("links")
    if not lk:
        return '<p class="empty">Niet gecontroleerd.</p>'
    out = f'<p class="note">{lk["checked"]} links op de homepage gecontroleerd'
    out += f' ({lk["skipped"]} overgeslagen).</p>' if lk.get("skipped") else ".</p>"
    if lk["broken"]:
        rows = "".join(f'<li class="chk fail"><span class="ico">✕</span><span class="chk-label">{e(b["url"][:100])}</span>'
                       f'<span class="chk-detail">{e(b["status"] or b["error"])}</span></li>' for b in lk["broken"])
        out += f'<ul class="checklist">{rows}</ul>'
    else:
        out += checklist([{"label": "Geen kapotte links gevonden", "status": PASS, "detail": ""}])
    if lk["unsure"]:
        rows = "".join(f'<li class="chk info"><span class="ico">?</span><span class="chk-label">{e(b["url"][:100])}</span>'
                       f'<span class="chk-detail">{e(b["status"] or b["error"])} (blokkeert bots, even zelf klikken)</span></li>'
                       for b in lk["unsure"])
        out += f'<details><summary>Onzeker ({len(lk["unsure"])})</summary><ul class="checklist">{rows}</ul></details>'
    return out


def _gap(gap: dict | None) -> str:
    if not gap:
        return ""
    rows = []
    for row in gap["rows"]:
        v = row["verdict"]
        cls = {"voor": "green", "achter": "red"}.get(v, "na")
        rows.append(f"""<tr><th>{e(row['label'])}</th><td>{e(row['prospect_display'])}</td>
          <td>{e(row['competitor_display'])}</td><td><span class="dot {cls}"></span>{e(v)}</td></tr>""")
    body = f"""<p class="intro">Prospect staat op <strong>{gap['behind']} van de {gap['compared']}</strong> punten achter op
      <strong>{e(gap['competitor_host'])}</strong>.</p>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Onderdeel</th><th>Prospect</th><th>Concurrent</th><th>Prospect staat</th></tr></thead>
      <tbody>{''.join(rows)}</tbody></table></div>"""
    return section("gap", "Concurrentie-gap", body)


def _manual(r: dict, opts: dict) -> str:
    host = r.get("host") or ""
    dienst, plaats = opts.get("dienst") or "", opts.get("plaats") or ""
    bedrijf = opts.get("bedrijf") or host
    query = f"{dienst} {plaats}".strip() or "[dienst] [plaats]"
    q_url = f"https://www.google.com/search?q={quote_plus(query)}&hl=nl&gl=nl&pws=0"
    maps_url = f"https://www.google.com/maps/search/?api=1&query={quote_plus(bedrijf + (' ' + plaats if plaats else ''))}"
    site_url = f"https://www.google.com/search?q={quote_plus('site:' + host.removeprefix('www.'))}&hl=nl"
    sm = ((r.get("technical") or {}).get("sitemap") or {}).get("url_count")

    def item(title, link, link_label, points):
        lis = "".join(f'<li><span class="box"></span><span>{p}</span></li>' for p in points)
        a = f'<a class="btn" href="{e(link)}" target="_blank" rel="noopener">{e(link_label)}</a>' if link else ""
        return f'<div class="manual"><div class="manual-head"><h3>{e(title)}</h3>{a}</div><ul>{lis}</ul></div>'

    blank = '<span class="fill"></span>'
    return "".join([
        item("Google Bedrijfsprofiel & reviews", maps_url, "Open in Maps", [
            f"Profiel bestaat en is geclaimd/geverifieerd {blank}",
            f"Hoofdcategorie klopt met de dienst {blank}",
            f"Aantal reviews {blank} · gemiddelde score {blank}",
            f"Laatste review (datum) {blank}. Recent betekent: actief bedrijf",
            f"Reageert de eigenaar op reviews (ook negatieve)? {blank}",
            f"Foto's, openingstijden, werkgebied en websitelink ingevuld {blank}",
            "Naam/adres/telefoon identiek aan de website (NAP)",
        ]),
        item(f"Ranking op “{query}”", q_url, "Zoek in Google", [
            "Incognito zoeken (of via de link: zonder personalisatie), locatie = de plaats zelf",
            f"Positie in het kaartblok (top 3) {blank}",
            f"Positie in de organische resultaten {blank}",
            f"Wie staan er boven de prospect? {blank}",
            "Herhalen voor 2-3 varianten (andere dienst / buurplaats)",
        ]),
        item("Aantal geïndexeerde pagina's", site_url, "site: zoeken", [
            f"Aantal resultaten bij site:{e(host.removeprefix('www.'))} {blank}",
            f"Vergelijk: {r.get('crawl', {}).get('count', 0)} pagina's gecrawld, {sm if sm is not None else '-'} in sitemap",
            "Veel minder geïndexeerd dan in sitemap = indexatieprobleem; veel meer = rommel/duplicaten",
        ]),
        item("Concurrentie-gap", q_url, "Bekijk top 3", [
            f"Top 3 in het kaartblok: reviews en score per concurrent {blank}",
            "Hebben zij aparte pagina's per dienst/plaats? (draai de scan met --competitor)",
            "Wat bieden zij wat de prospect mist (prijzen, offerteformulier, WhatsApp, foto's)?",
        ]),
    ])


# --------------------------------------------------------------------------- pagina

def _pagina(titel: str, kop: str, sub: str, inhoud: str, nav: str = "", voet: str = "") -> str:
    return f"""<!doctype html>
<html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>{e(titel)}</title>
<style>{huis.css()}</style></head>
<body>
<header class="voorkant"><div class="w">
  <div class="boven">{huis.LOGO}<span>{BRAND_CONTACT}</span></div>
  <h1>{e(kop)}</h1>
  <p>{sub}</p>{nav}
</div></header>
<main class="w">{inhoud}
<footer class="voet"><span>Gemaakt door <a href="{BRAND_URL}">{BRAND}</a></span><span>{voet}</span></footer>
</main></body></html>"""


def render(r: dict, opts: dict | None = None, gap: dict | None = None) -> str:
    opts = opts or {}
    host = r.get("host") or r.get("input_url")
    naam = opts.get("bedrijf") or urls.bare_host(host)
    when = dt.datetime.fromisoformat(r["scanned_at"]).strftime("%d-%m-%Y")
    url = r.get("final_url") or r.get("input_url")

    toc = [("verbeterpunten", "Verbeterpunten"), ("snelheid", "Snelheid"), ("onpage", "Teksten en titels"),
           ("techniek", "Techniek"), ("meten", "Meten"), ("paginas", "Pagina's"), ("links", "Links")]
    if gap:
        toc.append(("gap", "Concurrentie"))
    nav = "<nav>" + "".join(f'<a href="#{i}">{e(t)}</a>' for i, t in toc) + "</nav>"
    unreachable = "" if r.get("reachable") else (
        '<p class="note warn">De homepage kon niet worden geladen; alleen beperkte checks zijn uitgevoerd.</p>')

    body = "".join([
        section("scores", "De scores", _scores(r) + unreachable,
                "Een score van 90 of hoger is goed, 50 tot 89 kan beter en onder de 50 is slecht."),
        section("verbeterpunten", "Wat je het beste eerst aanpakt", _findings(r.get("findings") or []),
                "Het belangrijkste staat bovenaan. Per punt lees je waarom het telt en wat de oplossing is."),
        section("snelheid", "Snelheid", _vitals(r)),
        section("onpage", "Teksten en titels", f'<div class="card lang">{_onpage(r)}</div>'),
        section("techniek", "Techniek", f'<div class="card lang">{_technical(r)}</div>'),
        section("meten", "Meten", f'<div class="card lang">{_tracking(r)}</div>',
                "Tools die via Google Tag Manager laden, zijn niet altijd te zien in de broncode."),
        section("paginas", "Alle bekeken pagina's", _pages(r)),
        section("links", "Links op de homepage", f'<div class="card lang">{_links(r)}</div>'),
        _gap(gap),
    ])
    body += ('<div class="slot"><h2>Vragen over dit rapport?</h2><p>Mail <a href="mailto:info@stam-core.nl">info@stam-core.nl</a> '
             'of bel <a href="tel:+31642628444">06 42628444</a>. Je krijgt Jeannot aan de lijn.</p></div>')
    return _pagina(f"Websitescan {naam}", f"Websitescan {naam}",
                   f'<a href="{e(url)}">{e(url)}</a>, gemeten op {e(when)}', body, nav, f"stamcore_scan {__version__}")


def render_handmatig(r: dict, opts: dict | None = None) -> str:
    """Losse werklijst voor intern gebruik: wat de scan niet zelf kan of mag nakijken."""
    naam = (opts or {}).get("bedrijf") or urls.bare_host(r.get("host") or r.get("input_url"))
    return _pagina(f"Zelf nakijken {naam}", f"Zelf nakijken: {naam}", "Alleen voor onszelf, niet doorsturen.",
                   section("handmatig", "Google en het Bedrijfsprofiel", _manual(r, opts or {}),
                           "Dit kan of mag niet automatisch. Bekijk het zelf en neem het mee in het rapport."))
