import React from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import { Capacitor } from "@capacitor/core";
import App from "./App.jsx";
import { AppErrorBoundary } from "./components/RecoveryScreen.jsx";
import { releaseRestoreLock } from "./store.js";
import { isSilentSync } from "./silentSync.js";
import { installUsageRecorder, ensureUsageStarted } from "./lib/aiUsage.js";
import "./index.css";
import "./design/theme.css";
import { applyTheme } from "./design/tokens.js";

// Design system v2 (U2) : variables CSS posées avant le premier rendu.
applyTheme();

// Restauration (audit du 10/11/2026, point 4) : la page principale qui (re)démarre lève le gel posé
// pour les pages sans écran, avant tout rendu et toute écriture.
releaseRestoreLock();

// Consommation IA (14/12/2026, Réglages › Conso) : chaque requête de l'app est comptée ; la période
// mesurée commence au premier lancement de cette version.
installUsageRecorder("app");
ensureUsageStarted();

if (Capacitor.isNativePlatform()) {
  // App native : les assets sont embarqués dans l'APK, le service worker n'apporte rien
  // et servait au contraire l'ancien code après un `adb install -r` tant qu'on n'avait pas
  // accepté la popup de rechargement (l'app semblait alors "ne plus se mettre à jour").
  // On le désenregistre et on vide ses caches pour que l'APK fasse toujours foi.
  navigator.serviceWorker?.getRegistrations?.().then((regs) => regs.forEach((r) => r.unregister()));
  caches?.keys?.().then((keys) => keys.forEach((k) => caches.delete(k)));
} else {
  // PWA : quand une nouvelle version est déployée, on propose de recharger.
  const updateSW = registerSW({
    onNeedRefresh() {
      if (confirm("Nouvelle version de Protocole disponible. Recharger maintenant ?")) {
        updateSW(true);
      }
    },
  });
}

// Bouton Sync du widget (SilentSyncActivity, voir DashboardWidgetProvider.kt) : l'app est
// lancée dans une activité au thème translucide, mais la WebView peint elle-même le fond
// noir de l'app par-dessus quoi qu'il arrive — la translucidité de la fenêtre Android ne
// suffit donc pas. En mode silencieux, on rend le fond transparent et App() ne restitue
// rien (voir le prop `silent`), tout en laissant tourner ses effets (synchro, widget).
isSilentSync().then((silent) => {
  if (silent) {
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";
  }
  createRoot(document.getElementById("root")).render(
    <React.StrictMode>
      {/* Limite d'erreur (audit du 10/11/2026, point 5) : écran de secours au lieu d'un écran noir. */}
      <AppErrorBoundary silent={silent}>
        <App silent={silent} />
      </AppErrorBoundary>
    </React.StrictMode>
  );
});
