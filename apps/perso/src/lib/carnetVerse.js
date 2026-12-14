// Opération `verser` du pont JEFFREY (28/11/2026, cadrage PROTOCOLE_COACH.md, lot 4 voie A) : JEFFREY
// envoie une fois par jour les échanges sport et santé d'un jour avec Monsieur ; l'IA de PROTOCOLE
// (configuration des Réglages) réécrit le carnet de bord, comme la mémoire de la veille le fait pour
// la conversation de PROTOCOLE (withMemory).
// Ces échanges ne sont PAS écrits dans la conversation de PROTOCOLE (jeffreyLog) : elle s'affiche
// dans l'onglet Jeffrey de l'app, et le lendemain elle serait versée une seconde fois au carnet
// (pendingMemoryDate). Un appel à part, qui ne rend que le carnet, suffit.
// Appel injectable (`call`) : testé sous Node sans réseau (apps/perso/test/carnetVerse.test.mjs).
import { streamClaude } from "@rawcare/core/coach/claudeApi";
import { replyText } from "@rawcare/core/coach/jeffrey";
import { buildVerseRequest, readVerseReply } from "@rawcare/core/coach/coachContext";
import { verseCheck, saveVerse, reviewNow } from "./coachContext.js";

const fail = (code) => Object.assign(new Error(code), { bridgeCode: code });

/**
 * `verser { date, echanges }` →
 * { fait: true, date, carnet, caracteres } ou { fait: false, code, raison } (refus sans appel à
 * l'IA : date_invalide, deja_verse, trop_ancien, texte_vide, texte_trop_long).
 * Erreurs du pont : `ia_absente` (pas de configuration IA), `ia_echec` (appel raté ou réponse vide :
 * le carnet et le marqueur du jour restent tels quels, un nouvel essai est permis).
 * `coachFacts()` → { facts, allowed } : faits du coach (buildCoachPrompt) et séances autorisées,
 * calculés seulement après le contrôle.
 */
export async function runVerse(args, { ai, aiMissing, coachFacts, transport, recordSpend = () => {}, call = streamClaude, now = Date.now() }) {
  const c = verseCheck(args);
  if (!c.ok) return { fait: false, code: c.code, raison: c.raison };
  if (aiMissing(ai)) throw fail("ia_absente");
  const { facts, allowed } = coachFacts();
  const req = buildVerseRequest({ facts, allowed, date: c.date, echanges: c.echanges, changements: reviewNow()?.changements || [] });
  let message;
  try {
    const r = await call({
      provider: ai.provider, baseUrl: ai.baseUrl, apiKey: ai.apiKey, model: ai.model,
      system: req.system, messages: req.messages, effort: "low", maxTokens: 4000, streamTransport: transport,
      usageTag: { feature: "memoire" }, // Réglages › Conso (14/12/2026)
    });
    message = r?.message;
    recordSpend(r?.cents ?? null);
  } catch {
    throw fail("ia_echec");
  }
  const carnet = readVerseReply(replyText(message?.content));
  if (!carnet) throw fail("ia_echec");
  saveVerse(c.date, carnet, { now });
  return { fait: true, date: c.date, carnet, caracteres: carnet.length };
}
