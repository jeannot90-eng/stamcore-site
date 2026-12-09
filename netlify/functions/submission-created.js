// Netlify roept deze functie AUTOMATISCH aan bij elke geverifieerde
// formulier-inzending (de functienaam 'submission-created' is een Netlify-trigger).
// Hij stuurt de inzending server-side door naar Stam Leads (organisatie Stam Core → Aanvragen),
// mét herkomst. De oude verkoop-app is opgeheven; Stam Leads is de enige bestemming.
// Het gedeelde geheim staat in de Netlify-omgevingsvariabele AANVRAAG_TOKEN, niet in de repo.
const DOEL = "https://leadhuis-backoffice.netlify.app/api/aanvraag";

exports.handler = async (event) => {
  const token = process.env.AANVRAAG_TOKEN || "";
  if (!token) return { statusCode: 503, body: "token niet ingesteld" };
  try {
    const res = await fetch(DOEL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-aanvraag-token": token },
      body: event.body || "{}",
    });
    return res.status === 200 ? { statusCode: 200, body: "ok" } : { statusCode: 502, body: "aanvraag-fout " + res.status };
  } catch (e) {
    return { statusCode: 502, body: "aanvraag-fout " + (e && e.message) };
  }
};
