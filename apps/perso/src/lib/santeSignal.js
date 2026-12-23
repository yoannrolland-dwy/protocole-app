// Signal de santé vers JEFFREY (11/12/2026) : genou au rouge après une douleur enregistrée.
// Décision et contenu : @rawcare/core/coach/santeSignal (kneeHealthSignal). Contrat :
// docs/suivi-jeffrey/2026-12-11-proactivite-sante-rythme.md.
//
// Appelé après CHAQUE écriture du journal du genou : `save.knee` d'App.jsx (écran Douleurs, saisie
// rapide du Bord, action de Jeffrey confirmée dans l'app) et `applyActionStored` (action du pont
// `agir`, app fermée). Deux façons d'envoyer, selon la page (la réponse à la notification de
// Jeffrey, qui passait par la page du brief, a été retirée le 20/12/2026) :
// - page sans écran du pont (JeffreyBridgeService) : `window.JeffreyBridgePage.signalSante` ;
// - app ouverte : greffon Capacitor `Brief.signalSante` (briefNative.js).
// Le natif envoie même sans casque (S36). Jamais d'erreur remontée : un signal ne bloque rien.
import { today } from "@rawcare/core/dateUtils";
import { kneeHealthSignal } from "@rawcare/core/coach/santeSignal";
import { briefAfterKnee } from "@rawcare/core/coach/brief";
import { checkInDone } from "@rawcare/core/douleurs";
import { getSync } from "../store.js";
import { loadData } from "./brief.js";
import { makeCoach } from "./coachInputs.js";
import { signalSante } from "./briefNative.js";

const hhmm = () => new Date().toTimeString().slice(0, 5);

/** Envoie le signal par la voie de la page courante. */
export function sendSante(payload) {
  const json = JSON.stringify(payload);
  const page = typeof window !== "undefined" ? window.JeffreyBridgePage : null;
  if (page && typeof page.signalSante === "function") {
    try { page.signalSante(json); } catch (e) { console.warn("santé", e); }
    return;
  }
  signalSante(payload);
}

/**
 * Après une écriture du journal du genou (`before` → `after`, déjà enregistré) : prévient JEFFREY
 * si le genou est au rouge. Les séances écartées sont recalculées avec le nouveau journal.
 * `briefEnabled` : réglage « brief du matin » (App.jsx le connaît ; la page du pont le lit au natif ;
 * ailleurs, activé). `brief_du_jour: "a_faire"` quand cette note lance le brief du matin (S37).
 * → le contenu envoyé, ou null.
 */
export function afterKneeWrite(before, after, { send = sendSante, briefEnabled } = {}) {
  try {
    const t = today();
    const page = typeof window !== "undefined" ? window.JeffreyBridgePage : null;
    // 23/12/2026 : à l'écran, le brief attend le bilan des douleurs ; à la voix (page du pont), il part
    // dès le genou, comme avant, tant que JEFFREY ne sait pas demander les autres zones.
    const enabled = (briefEnabled ?? (page?.briefEnabled ? page.briefEnabled() : true)) && (!!page || checkInDone(getSync("painLog", []), t));
    const payload = kneeHealthSignal({
      before, after, today: t, heure: hhmm(),
      nextSession: () => makeCoach({ ...loadData(), knee: after }).nextSession(),
      brief: () => briefAfterKnee({ now: new Date(), today: t, knee: after, state: getSync("jeffreyBrief", {}) || {}, enabled }),
    });
    if (payload) send(payload);
    return payload;
  } catch (e) {
    console.warn("santé", e);
    return null;
  }
}
