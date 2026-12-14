// Données de DÉMONSTRATION de Réglages › Conso (14/12/2026). Inventées, gardées en mémoire
// seulement : jamais écrites dans le stockage, jamais mêlées aux vraies. Elles montrent tout ce que
// l'écran sait afficher en attendant les chiffres du serveur LiteLLM (voir docs/suivi-serveur) :
// une semaine en partie reconstituée, des tâches automatiques, la voix, et des jours vus à la fois
// par le compteur du téléphone et par le serveur (comptés une seule fois), et des jours où la voix est
// seulement observée (relevé partiel).
import { addAttempt, parisDay, addDays, mondayOf, readServerUsage } from "@rawcare/core/aiUsage";

const SONNET = "anthropic/claude-sonnet-5-5";
const noon = (day, h = 11) => new Date(`${day}T${String(h).padStart(2, "0")}:00:00Z`);
const tok = (i, o) => ({ input_tokens: i, output_tokens: o, cache_read_input_tokens: Math.round(i * 2) });

export function buildUsageDemo(now = new Date()) {
  const today = parisDay(now);
  const monday = mondayOf(today);
  const since = addDays(monday, -25); // jeudi de la plus ancienne des 4 semaines
  let local = { v: 1, since: noon(since, 6).toISOString(), days: {} };
  const add = (day, rec, n = 1, h = 11) => { for (let i = 0; i < n; i++) local = addAttempt(local, rec, noon(day, h), 400); };
  const base = { provider: "litellm", model: SONNET, kind: "texte", outcome: "ok" };

  for (let d = since, i = 0; d <= today; d = addDays(d, 1), i++) {
    add(d, { ...base, feature: "jeffrey", ctx: "app", usage: tok(9000, 600), cents: 2.4 }, 3 + (i * 7) % 5);
    add(d, { ...base, feature: "brief", ctx: i % 3 ? "app" : "fond", usage: tok(11000, 450), cents: 2.7 }, 1, 6);
    add(d, { ...base, feature: "memoire", ctx: "jeffrey", usage: tok(6000, 900), cents: 2.1 }, 1, 21);
    if (i % 3 === 0) add(d, { ...base, kind: "image", feature: "photo", ctx: "app", usage: tok(2500, 700), cents: i % 6 ? 1.2 : null });
    if (i % 7 === 4) add(d, { ...base, kind: "web", feature: "resto", ctx: "app", usage: tok(30000, 3000), cents: 9.3 });
    if (i % 5 === 2) {
      add(d, { ...base, feature: "jeffrey", ctx: "app", outcome: "erreur", usage: null, cents: null });
      add(d, { ...base, feature: "jeffrey", ctx: "app", reprise: true, usage: tok(9000, 600), cents: 2.4 });
    }
    if (i % 9 === 1) add(d, { ...base, feature: "jeffrey", ctx: "fond", relance: true, usage: tok(9500, 300), cents: 2.2 });
  }
  // Un jour chargé, la semaine dernière.
  add(addDays(monday, -4), { ...base, feature: "jeffrey", ctx: "app", usage: tok(9000, 600), cents: 2.4 }, 14);
  // Anthropic en direct, une fois (hors LiteLLM).
  add(addDays(monday, -10), { ...base, provider: "anthropic", model: "claude-sonnet-5-5", feature: "jeffrey", ctx: "app", usage: tok(9000, 600), cents: 2.4 });

  // Conversation de Jeffrey gardée avant le compteur : reconstitution partielle (lun.→mer.).
  const jeffreyLog = {};
  for (let k = 28; k > 25; k--) {
    const d = addDays(monday, -k);
    jeffreyLog[d] = Array.from({ length: 2 + (k % 3) }, () => ({ role: "assistant", meta: { model: SONNET, cents: 2.5 } }));
  }

  // Serveur (format `couvre_par_type` validé le 14/12/2026) : les deux dernières semaines complètes
  // et celle-ci jusqu'à HIER (`au` = dernier jour clos), mêmes requêtes texte que le téléphone (sans le
  // direct Anthropic ; photo et lecture web rangées en « texte », comme le fait la vraie clé), plus la
  // voix que seul le serveur voit. Aujourd'hui reste au compteur du téléphone.
  const from = addDays(monday, -14);
  const yesterday = addDays(today, -1);
  const jours = [];
  for (let d = from, i = 0; d <= yesterday; d = addDays(d, 1), i++) {
    const rows = Object.values(local.days[d] || {}).filter((r) => r.provider === "litellm");
    const byKind = {};
    for (const r of rows) {
      const k = r.model;
      byKind[k] = byKind[k] || { date: d, cle: "texte", modele: r.model, type: "texte", fournisseur: "anthropic", requetes: 0, reussies: 0, erreurs: 0, jetons_entree: 0, jetons_sortie: 0, cout_estime_usd: 0 };
      const b = byKind[k];
      b.requetes += r.n; b.reussies += r.ok; b.erreurs += r.err; b.jetons_entree += r.tin; b.jetons_sortie += r.tout;
      b.cout_estime_usd += r.cents / 100;
    }
    jours.push(...Object.values(byKind));
    jours.push({ date: d, cle: "voix", modele: "protocole/jeffrey", type: "voix", requetes: 10 + (i * 5) % 9, reussies: 10 + (i * 5) % 9, erreurs: 0, caracteres: 1500 + i * 40, cout_estime_usd: null });
  }
  // Avant la plage couverte : voix seulement OBSERVÉE deux jours (relevé partiel) ; les autres jours
  // de cette semaine-là restent « indisponibles » pour la voix, et ces deux jours n'entrent pas dans
  // la moyenne de la voix.
  for (const k of [20, 17]) {
    jours.push({ date: addDays(monday, -k), cle: "voix", modele: "protocole/jeffrey", type: "voix", requetes: 9 + k, reussies: 9 + k, erreurs: 0, caracteres: null, cout_estime_usd: null });
  }
  const server = readServerUsage({
    schema: 1, fuseau: "Europe/Paris", couvre: { du: null, au: null },
    couvre_par_type: { texte: { du: from, au: yesterday }, voix: { du: from, au: yesterday } }, jours,
    genere: `${today}T05:00:00+00:00`, periode_demandee: { du: addDays(monday, -28), au: today }, derniere_entree: yesterday,
    quotas: [{ route: "Voix (Pocket TTS, serveur Oracle)", unite: "aucun quota", limite: null, source: "démonstration" }],
    facture: [{ fournisseur: "anthropic", mois: today.slice(0, 7), montant_usd: null, source: null }],
  });
  return { local, jeffreyLog, server };
}
