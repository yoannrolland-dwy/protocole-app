// Signal de santé vers JEFFREY : genou au rouge (11/12/2026, lot 2 de la proactivité de Jeffrey,
// cadrage jeffrey-app/docs/cadrage/PROACTIVITE.md, D31, S7, S36 à S39, §5 ter). Contrat :
// docs/suivi-jeffrey/2026-12-11-proactivite-sante-rythme.md.
//
// À chaque douleur du genou enregistrée (écran Douleurs, saisie rapide du Bord, action de Jeffrey),
// si le genou est au rouge APRÈS l'enregistrement (`zoneState` de pain.js : douleur ≥ 6 ou pas
// revenu à la base sous 24 h), PROTOCOLE prévient JEFFREY (diffusion PROTOCOLE_SANTE, envoyée même
// sans casque). Ici, la décision et le contenu seulement, sans rien écrire ni envoyer. JEFFREY
// décide seul ce qui est nouveau ou aggravé par rapport à ce qu'il a déjà dit (brief compris).
//
// Le journal du genou n'a qu'une ligne par jour (une nouvelle note remplace celle du jour) :
// PROTOCOLE ne connaît donc que la note remplacée, pas la plus haute de la journée.

import { zoneState, DEFAULT_ZONES } from "../pain.js";
import { shiftDateKey } from "../dateUtils.js";

const KNEE = DEFAULT_ZONES.find((z) => z.key === "knee");
const sameEntry = (a, b) => !!a && !!b && a.pain === b.pain && (a.baseline !== false) === (b.baseline !== false);
const baseOk = (e) => e.baseline !== false;

/** Ligne du genou ajoutée ou changée entre `before` et `after` (la plus récente) ; null pour une
 *  suppression ou rien de changé. */
export function changedKneeEntry(before, after) {
  const prev = new Map((before || []).map((e) => [e.date, e]));
  const changed = (after || []).filter((e) => e?.date && typeof e.pain === "number" && !sameEntry(prev.get(e.date), e));
  return changed.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))[0] || null;
}

const avoidOf = (day) => (day?.avoid || []).map((a) => ({ type: a.type, raison: a.reason }));

/**
 * Contenu du signal, ou null s'il n'y a pas lieu d'en envoyer.
 * - `before`, `after` : journal du genou avant et après l'enregistrement ;
 * - `today` : « AAAA-MM-JJ » ; `heure` : « HH:MM » de l'enregistrement ;
 * - `nextSession` : () => nextSessions(...) calculé AVEC le nouveau journal (séances écartées
 *   aujourd'hui et demain, mêmes « a_eviter » que le pont) ; appelé seulement si le genou est rouge ;
 * - `brief` : () => « a_faire » si cette note lance le brief du matin (briefAfterKnee, même sens que
 *   `brief_du_jour` de l'action `agir`), sinon null : le brief dira le genou (S37), JEFFREY le sait.
 * Envoyé seulement si la ligne enregistrée est celle qui fait l'état du genou : corriger un jour
 * passé alors qu'un jour plus récent est noté ne prévient pas.
 */
export function kneeHealthSignal({ before, after, today, heure, nextSession, brief = null }) {
  const entry = changedKneeEntry(before, after);
  if (!entry) return null;
  const st = zoneState(after, today, KNEE.label, { unknownIsCaution: KNEE.unknownIsCaution });
  if (!st.red || st.last?.date !== entry.date) return null;
  const prev = (before || []).find((e) => e.date === entry.date) || null;
  const ns = nextSession ? nextSession() : null;
  const tomorrow = shiftDateKey(today, 1);
  const briefDuJour = brief ? brief() : null;
  return {
    date: entry.date,
    heure: heure ?? null,
    zone: "genou",
    douleur: entry.pain,
    base_ok: baseOk(entry),
    douleur_precedente_du_jour: prev ? prev.pain : null,
    base_ok_precedente_du_jour: prev ? baseOk(prev) : null,
    etat: "rouge",
    raison: st.redWhy,
    consequence: {
      aujourdhui: { date: today, a_eviter: avoidOf(ns?.today) },
      demain: { date: ns?.tomorrow?.date ?? tomorrow, a_eviter: avoidOf(ns?.tomorrow) },
    },
    ...(briefDuJour ? { brief_du_jour: briefDuJour } : {}),
  };
}
