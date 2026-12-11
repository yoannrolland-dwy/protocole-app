// Pont vers BriefPlugin.kt (brief du matin, J4.1) : notification Jeffrey et réglage Activé /
// Désactivé. Plus aucun réveil depuis le 01/11/2026 (le brief part dans l'app quand le genou est
// noté) ; `cancelBriefAlarm` retire celui qu'une ancienne version aurait laissé. Sans effet hors de
// l'app native (aperçu navigateur, PWA).
import { Capacitor, registerPlugin } from "@capacitor/core";

const Brief = registerPlugin("Brief");
const native = () => Capacitor.isNativePlatform();
const quiet = (p) => p.catch((e) => console.warn("brief", e));

export const cancelBriefAlarm = () => (native() ? quiet(Brief.cancelAlarm()) : Promise.resolve());
export const cancelBriefNotification = () => (native() ? quiet(Brief.cancelNotification()) : Promise.resolve());
/** Notification de conversation de Jeffrey (brief écrit dans l'app, sans bruit) : `spec` vient de
 *  notificationSpec (lib/jeffreyNotify.js). */
export const postJeffreyNotification = (spec) => (native() ? quiet(Brief.post({ spec: JSON.stringify(spec) })) : Promise.resolve());
export const setBriefEnabled = (enabled) => (native() ? quiet(Brief.setEnabled({ enabled })) : Promise.resolve());
export async function briefEnabled() {
  if (!native()) return true;
  try { return (await Brief.isEnabled()).enabled !== false; } catch { return true; }
}

/**
 * Étape G2 (05/11/2026) : prévient l'appli JEFFREY que le brief du jour est prêt (diffusion
 * protégée par sa permission PROTOCOLE_SIGNAL). → true si le signal est parti ; false si JEFFREY
 * n'est pas installé, n'a pas encore le récepteur, ou si la permission n'est pas accordée (et
 * toujours hors app native). Quand il part, Kotlin programme aussi le contrôle de la minute
 * (BriefSignalCheckReceiver) : le brief de secours part même si l'app a été quittée.
 */
/**
 * Record coché à l'écran (13/11/2026) : prévient JEFFREY, qui félicite. Le natif n'envoie que si un
 * casque est branché et JEFFREY joignable. `payload` vient de recordPayload (lib/recordSignal.js).
 * → true si le signal est parti. Jamais d'erreur remontée : un record ne doit rien bloquer.
 */
export async function signalRecord(payload) {
  if (!native()) return false;
  try { return (await Brief.signalRecord({ json: JSON.stringify(payload) })).sent === true; } catch (e) { console.warn("brief", e); return false; }
}

/** Fin d'exercice et compte rendu (17/11/2026) → { sent, raison } ; hors natif : { sent: false }. */
export async function signalExercise(payload) {
  if (!native()) return { sent: false, raison: "web" };
  try { return await Brief.signalExercise({ json: JSON.stringify(payload) }); } catch (e) { console.warn("brief", e); return { sent: false, raison: "erreur" }; }
}

export async function signalSession(payload) {
  if (!native()) return { sent: false, raison: "web" };
  try { return await Brief.signalSession({ json: JSON.stringify(payload) }); } catch (e) { console.warn("brief", e); return { sent: false, raison: "erreur" }; }
}

/** Genou au rouge (11/12/2026, lib/santeSignal.js) → { sent, raison }. Envoyé même sans casque. */
export async function signalSante(payload) {
  if (!native()) return { sent: false, raison: "web" };
  try { return await Brief.signalSante({ json: JSON.stringify(payload) }); } catch (e) { console.warn("brief", e); return { sent: false, raison: "erreur" }; }
}

export async function signalJeffrey({ date, manque }) {
  if (!native()) return false;
  try { return (await Brief.signalJeffrey({ json: JSON.stringify({ date, manque }) })).sent === true; } catch (e) { console.warn("brief", e); return false; }
}
