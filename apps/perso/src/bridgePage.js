// Page sans écran du pont JEFFREY (étape G1, 05/11/2026). JeffreyBridgeService.kt la charge dans
// une WebView jamais affichée, à la même origine que l'app (donc même stockage), pour UNE requête de
// l'appli JEFFREY : `window.JeffreyBridgePage.request()` donne { op, json }, `finish` rend
// { ok, json } ou { ok, erreur }. Aucun plugin Capacitor ici ; les appels à l'IA (analyse) passent
// par le relais HTTP natif (`http`). Écritures : le point/bilan (G1), `brief_fait` (G2) et les
// actions relues puis confirmées par Monsieur (`agir`, G3).
import { handleBridgeRequest } from "./lib/bridge.js";
import { pageTransport } from "./lib/pageHttp.js";
import { installUsageRecorder } from "./lib/aiUsage.js";

// Consommation IA (14/12/2026) : requêtes demandées par l'appli JEFFREY, comptées à part.
installUsageRecorder("jeffrey");

const bridge = window.JeffreyBridgePage;
const finish = (result) => {
  if (bridge) bridge.finish(JSON.stringify(result));
  else console.log("pont", result);
};

async function main() {
  const req = JSON.parse(bridge?.request() || "{}");
  // Analyse et versement au carnet (28/11/2026) : service au premier plan le temps de l'appel à
  // l'IA (réseau en économie d'énergie).
  if (req.op === "analyse" || req.op === "verser") bridge?.keepAlive();
  // Pas du jour relus dans Health Connect par le service juste avant (28/11/2026), ou null.
  const freshSteps = req.pas && typeof req.pas === "object" ? req.pas : null;
  return finish(await handleBridgeRequest(req.op, req.json, { transport: pageTransport(bridge), freshSteps }));
}
main().catch(() => finish({ ok: false, erreur: "interne" }));
