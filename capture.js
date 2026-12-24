/* ===========================================================================
   Stam Core — herkomst-opvanger (referral + UTM) voor stam-core.nl
   - Onthoudt de herkomst (FIRST-TOUCH, 30 dagen) in de browser, zodat 'ie ook
     beschikbaar is als de bezoeker doorklikt of later terugkomt.
   - Zet de herkomst in het contactformulier, zodat een lead aan de juiste
     referrer wordt gekoppeld.
   - Telt bezoek, klikken op bellen/mailen/WhatsApp en verstuurde aanvragen, zonder
     cookies en zonder bezoekerscode (netlify/functions/meting.mjs, npm run meting).
   AVG: GEEN persoonsgegevens — alleen herkomst (bron/campagne/pagina). Geen
   cookies van derden; alleen localStorage/sessionStorage in de eigen browser.
   Eigen bezoek niet meetellen: open een keer /?meten=uit (weer aan: /?meten=aan).
=========================================================================== */
(function () {
  var KEY = "sc_herkomst";            // onthouden herkomst (first-touch)
  var VENSTER_MS = 30 * 24 * 60 * 60 * 1000;   // 30 dagen geldig

  function param(name) {
    try { return new URLSearchParams(location.search).get(name) || ""; }
    catch (e) { return ""; }
  }

  // ── 1) De onthouden, nog-geldige herkomst (op ELKE pagina beschikbaar) ──────
  function bewaardeHerkomst() {
    try {
      var h = JSON.parse(localStorage.getItem(KEY) || "null");
      if (!h || !h.tijdstip) return null;
      if (Date.now() - new Date(h.tijdstip).getTime() > VENSTER_MS) return null; // verlopen (>30d)
      return h;
    } catch (e) { return null; }
  }
  function bronTekst(h) {
    if (!h) return "";
    if (h.ref_code) return "referral · " + h.ref_code;
    if (h.utm_source) return h.utm_source + (h.utm_campaign ? " · " + h.utm_campaign : "");
    return "";
  }
  // Voor het contactformulier: leesbare bron-tekst (of "").
  window.stamcoreHerkomst = function () { return bronTekst(bewaardeHerkomst()); };

  // ── 2) Nieuwe herkomst in de URL? First-touch vastleggen (alleen in deze browser)
  var hit = {
    ref_code: param("ref"),
    utm_source: param("utm_source"),
    utm_medium: param("utm_medium"),
    utm_campaign: param("utm_campaign"),
    landingspagina: location.pathname,
    verwijzer: document.referrer || "",
    tijdstip: new Date().toISOString()
  };
  var heeftHerkomst = hit.ref_code || hit.utm_source || hit.utm_campaign;
  if (heeftHerkomst) {
    // FIRST-TOUCH: alleen vastleggen als er nog geen geldige (niet-verlopen) herkomst is.
    if (!bewaardeHerkomst()) {
      try { localStorage.setItem(KEY, JSON.stringify(hit)); } catch (e) {}
    }
  }

  // ── 3) Herkomst in (verborgen) formuliervelden zetten ───────────────────────
  // Zo wordt een contactformulier-lead aan de juiste referrer gekoppeld.
  function vulFormulieren() {
    var bron = window.stamcoreHerkomst();
    var velden = document.querySelectorAll('input[name="herkomst"]');
    for (var i = 0; i < velden.length; i++) velden[i].value = bron;
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", vulFormulieren);
  else vulFormulieren();
  document.addEventListener("submit", vulFormulieren, true); // ook vlak vóór verzenden

  // ── 4) Tellen: bezoek, contactklikken en aanvragen ──────────────────────────
  var UIT = "sc_niet_meten", BINNEN = "sc_binnenkomst";
  try {
    if (param("meten") === "uit") localStorage.setItem(UIT, "1");
    if (param("meten") === "aan") localStorage.removeItem(UIT);
  } catch (e) {}
  function telt() {
    if (navigator.webdriver) return false;
    try { return localStorage.getItem(UIT) !== "1"; } catch (e) { return true; }
  }
  // Via welke site of campagne kwam iemand binnen? Alleen de naam, nooit de volledige link.
  function bronNu() {
    var t = (hit.ref_code ? "ref " + hit.ref_code : hit.utm_source).toLowerCase().replace(/[^a-z0-9 ._-]/g, "").slice(0, 60);
    if (t) return t;
    if (!document.referrer) return "direct";
    try {
      var h = new URL(document.referrer).hostname.replace(/^www\./, "");
      if (h === location.hostname.replace(/^www\./, "")) return "direct";
      if (/(^|\.)google\.[a-z.]+$/.test(h)) return "google";
      return h.toLowerCase().slice(0, 60);
    } catch (e) { return "direct"; }
  }
  // Binnenkomstpagina en bron gelden zolang het tabblad open is (sessionStorage).
  function binnenkomst() {
    var b = null;
    try { b = JSON.parse(sessionStorage.getItem(BINNEN) || "null"); } catch (e) {}
    if (!b || !b.pagina) {
      b = { pagina: location.pathname, bron: bronNu() };
      try { sessionStorage.setItem(BINNEN, JSON.stringify(b)); } catch (e) {}
    }
    return b;
  }
  function meet(soort) {
    try {
      if (!telt()) return;
      var b = binnenkomst();
      var data = JSON.stringify({ soort: soort, pagina: location.pathname, binnenkomst: b.pagina, bron: b.bron });
      if (navigator.sendBeacon && navigator.sendBeacon("/api/meting", data)) return;
      fetch("/api/meting", { method: "POST", body: data, keepalive: true }).catch(function () {});
    } catch (e) { /* meten mag de site nooit storen */ }
  }
  window.stamcoreMeet = meet;

  function meetBezoek() { meet(document.documentElement.hasAttribute("data-foutpagina") ? "foutpagina" : "bezoek"); }
  if (document.prerendering) document.addEventListener("prerenderingchange", meetBezoek, { once: true });
  else meetBezoek();

  document.addEventListener("click", function (e) {
    var a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
    if (!a) return;
    var href = a.getAttribute("href");
    if (/^tel:/i.test(href)) meet("bellen");
    else if (/^mailto:/i.test(href)) meet("mailen");
    else if (/^(https?:\/\/(wa\.me|(api|web)\.whatsapp\.com)\/|whatsapp:)/i.test(href)) meet("whatsapp");
  }, true);
})();
