// Page sans écran de PROTOCOLE. BriefRunner.kt la charge dans une WebView jamais affichée, à la même
// origine que l'app (même stockage). Aucun plugin Capacitor ici : pas de pont dans cette WebView.
// - `?mode=backup&slot=…` (02/11/2026) : sauvegarde de 14 h et 23 h (réveils de Backup.kt), par le
//   pont `request` (client HTTP natif) ;
// - `?mode=signal` (G2, 05/11/2026) : une minute après le signal du brief envoyé à l'appli JEFFREY,
//   app quittée. Depuis le 20/12/2026 (v3.217.0, décision de Yoann : « tout retirer »), PROTOCOLE
//   n'écrit plus de brief de secours ni de réponse depuis une notification : cette page envoie
//   seulement la copie du matin, que JEFFREY ait confirmé ou non.
import { pageRequest } from "./lib/pageHttp.js";
import { today } from "@rawcare/core/dateUtils";
import { storageFrozen } from "./store.js";
import { readBriefState, writeBriefState } from "./lib/brief.js";
import { morningBackupDue, briefHandoff } from "@rawcare/core/coach/brief";
import { sendBackup } from "./lib/serverBackup.js";

const bridge = window.BriefBridge;

const finish = (result) => {
  if (bridge) bridge.finish(JSON.stringify(result));
  else console.log("page", result);
};

const bridgeRequest = pageRequest(bridge);

// Sauvegarde de 14 h ou 23 h : le service au premier plan garde le réseau le temps de l'envoi
// (économie d'énergie) ; rien à afficher ensuite, l'état est dans le marqueur `serverBackup`.
async function backup(slot) {
  if (!bridge) return finish({});
  bridge.preparing("Sauvegarde de vos données, Monsieur.");
  const r = await sendBackup(slot, bridgeRequest);
  return finish(r.ok || r.skipped ? {} : { error: `sauvegarde : ${r.error}` });
}

// Contrôle de la minute (BriefSignalCheckReceiver, seulement quand l'app n'est pas à l'écran ; à
// l'écran, c'est l'app qui s'en charge) : la copie du matin part une fois, avec la nuit, la pesée et
// le genou du jour.
async function signalCheck() {
  // Restauration en cours : aucune copie ; l'app qui redémarre reprend la main.
  if (storageFrozen() || !bridge) return finish({});
  const date = today();
  const state = readBriefState();
  // Le réveil natif part 62 s après le signal ; si l'heure du signal a été notée un peu plus tard,
  // la page peut tomber sur « wait » : le natif a déjà attendu sa minute, la copie part aussi.
  const due = morningBackupDue({ nowMs: Date.now(), today: date, state })
    || (state.backupDate !== date && briefHandoff({ nowMs: Date.now(), today: date, state }).step === "wait");
  if (!due) return finish({});
  writeBriefState({ backupDate: date });
  bridge.preparing("Sauvegarde de vos données, Monsieur.");
  await sendBackup("matin", bridgeRequest);
  return finish({});
}

const params = new URLSearchParams(location.search);
if (params.get("mode") === "signal") signalCheck().catch((e) => finish({ error: String(e?.message || e) }));
else if (params.get("mode") === "backup") backup(params.get("slot") || "manuel").catch((e) => finish({ error: String(e?.message || e) }));
else finish({});
