// Brief du matin (chantier J, J4.1, 29/10/2026) : quand le lancer. Pur et testé.
//
// 01/11/2026 (v3.148.0, demande de Yoann) : le brief part au moment où Monsieur note son genou.
// C'est toujours sa dernière saisie du matin : la nuit et la pesée sont déjà arrivées. Une seule
// fenêtre : le matin, de 5 h à midi.
//
// 20/12/2026 (v3.217.0, décision de Yoann : « tout retirer ») : PROTOCOLE n'écrit plus aucun brief.
// Il prévient l'appli JEFFREY (signal PROTOCOLE_BRIEF_READY), qui le fait seule. Plus de brief de
// secours, plus de bouton « Le brief tout de suite ». Ce qui reste ici : quand prévenir JEFFREY, le
// `brief_fait` du pont, et quand envoyer la copie du matin sur le serveur.

export const BRIEF = {
  start: [5, 0],
  end: [12, 0],
};

const minutes = (d) => d.getHours() * 60 + d.getMinutes();
const mins = ([h, m]) => h * 60 + m;

/** Ce qui manque encore aujourd'hui (champ `manque` du signal envoyé à JEFFREY). */
export function briefMissing({ today, sleep, weight, knee }) {
  const has = (log) => (log || []).some((e) => e.date === today);
  return [!has(sleep) && "nuit", !has(weight) && "pesée", !has(knee) && "genou"].filter(Boolean);
}

/**
 * Brief du jour, à chaque changement (genou noté, synchro). `state` = { doneDate }.
 * - done : brief déjà fait aujourd'hui (par JEFFREY) ;
 * - off : hors de la fenêtre du matin (avant 5 h, à partir de midi) ;
 * - brief : genou du jour noté → prévenir JEFFREY ;
 * - wait : le matin, genou pas encore noté, ou bilan des douleurs pas encore rempli (`checkDone`,
 *   23/12/2026, choix de Yoann : « tant que ce n'est pas rempli, pas de brief »).
 */
export function briefInApp({ now, today, knee, state = {}, checkDone = true }) {
  if (state.doneDate === today) return "done";
  const m = minutes(now);
  if (m < mins(BRIEF.start) || m >= mins(BRIEF.end)) return "off";
  if (checkDone && (knee || []).some((e) => e.date === today)) return "brief";
  return "wait";
}

/**
 * Pont JEFFREY, G3 (05/11/2026, demande de Yoann) : genou noté par JEFFREY (`agir`), app peut-être
 * fermée. Même règle que l'app (`briefInApp`) : si elle lancerait le brief maintenant, on le dit à
 * JEFFREY, qui enchaîne (`brief_fait` d'abord). Rien si le brief est désactivé dans les Réglages ou
 * déjà fait. → "a_faire" ou null.
 */
export function briefAfterKnee({ now, today, knee, state = {}, enabled = true }) {
  if (enabled === false) return null;
  return briefInApp({ now, today, knee, state }) === "brief" ? "a_faire" : null;
}

/**
 * Les quatre douleurs dites à JEFFREY (24/12/2026, `noter_douleurs`) : même fenêtre du matin et mêmes
 * refus que le genou, mais sans l'attendre. Yoann note le genou en dernier ; s'il ne sait pas, le brief part
 * quand même. La question du reste est posée avant, par `checkPains`. → "a_faire" ou null.
 */
export function briefAfterPains({ now, today, state = {}, enabled = true }) {
  if (enabled === false) return null;
  return briefInApp({ now, today, knee: [{ date: today }], state }) === "brief" ? "a_faire" : null;
}

// ── Étape G2 du pont JEFFREY (05/11/2026), revue le 20/12/2026 ─────────────────────────────────
// Quand la règle ci-dessus lance le brief, PROTOCOLE prévient l'appli JEFFREY (diffusion
// PROTOCOLE_BRIEF_READY). JEFFREY confirme par l'opération `brief_fait` du pont avant de parler.
// État (clé jeffreyBrief, hors DATA_KEYS) : { doneDate, by, signal: { date, at, sent }, backupDate }.
// Les anciens champs claimDate et claimAt (brief de secours, retiré le 20/12/2026) ne servent plus.

export const SIGNAL_WAIT_MS = 60_000;

/**
 * Brief à lancer (briefInApp a dit « brief ») : où en est JEFFREY ?
 * - { step: "done" } : brief du jour déjà fait par JEFFREY ;
 * - { step: "signal" } : prévenir JEFFREY (pas encore fait aujourd'hui) ;
 * - { step: "wait", leftMs } : JEFFREY prévenu, il a encore `leftMs` pour confirmer ;
 * - { step: "missed" } : JEFFREY injoignable ou muet depuis une minute. PROTOCOLE n'écrit rien
 *   (20/12/2026) ; seule la copie du matin part.
 */
export function briefHandoff({ nowMs, today, state = {} }) {
  if (state.doneDate === today) return { step: "done" };
  const s = state.signal;
  if (!s || s.date !== today) return { step: "signal" };
  if (!s.sent) return { step: "missed" };
  const leftMs = SIGNAL_WAIT_MS - (nowMs - (s.at || 0));
  return leftMs > 0 ? { step: "wait", leftMs } : { step: "missed" };
}

/**
 * Opération `brief_fait` du pont, appelée par JEFFREY avant de parler ou de notifier.
 * → { result, patch } : `patch` à écrire dans l'état (null = rien).
 * - autre date que le jour : { fait: false } ;
 * - essai (`essai: true`, signal envoyé par la commande de test) : { fait: true, essai: true }, rien
 *   n'est marqué ;
 * - brief déjà fait : { fait: false, deja: true } ;
 * - sinon : { fait: true }, brief du jour marqué fait par JEFFREY. Une confirmation qui arrive après
 *   la minute est acceptée aussi (plus de brief de secours à protéger).
 */
export function briefDoneByJeffrey({ date, essai = false }, { today, state = {} }) {
  if (date !== today) return { result: { fait: false }, patch: null };
  if (essai) return { result: { fait: true, essai: true }, patch: null };
  if (state.doneDate === today) return { result: { fait: false, deja: true }, patch: null };
  return { result: { fait: true }, patch: { doneDate: today, by: "jeffrey" } };
}

/**
 * Copie du matin sur le serveur (02/11/2026), une seule fois par jour : juste après le brief de
 * JEFFREY (`brief_fait`), ou, s'il ne confirme pas, dès que la minute d'attente est passée (le genou,
 * la nuit et la pesée sont alors là). Rien tant que JEFFREY n'a pas été prévenu (brief désactivé,
 * genou pas encore noté).
 */
export function morningBackupDue({ nowMs, today, state = {} }) {
  if (state.backupDate === today) return false;
  const step = briefHandoff({ nowMs, today, state }).step;
  return step === "done" || step === "missed";
}
