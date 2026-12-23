// Barre d'onglets v2 (chantier U, U3 étape 1, 25/10/2026) : au lieu de 8 onglets de 26-62 px de large
// en 9 px. Quatre onglets depuis la piste B (lot 1, 23/12/2026) : l'ancien onglet Analyse vit dans
// Nutrition › Analyser (lib/navigation.js garde sa clé « perf »). Barre arrondie, posée DANS le flux :
// elle ne recouvre jamais le bas d'un écran.
import { LayoutDashboard, Dumbbell, Flame, PersonStanding } from "lucide-react";
import { T } from "../design/tokens.js";

export const TABS = [
  // « Aujourd'hui » → « Bord » (25/10/2026, choix de Yoann) ; `title` = titre de l'écran dans l'en-tête.
  { key: "dash", label: "Bord", title: "Tableau de bord", icon: LayoutDashboard },
  { key: "train", label: "Séance", icon: Dumbbell },
  { key: "macro", label: "Nutrition", icon: Flame },
  { key: "corps", label: "Corps", icon: PersonStanding },
];

/** Hauteur totale de la barre, hors zone système (le bandeau « Annuler » de Nutrition se pose dessus). */
export const TABBAR_H = 78;

export function TabBar({ tab, onSelect, dimmed = false }) {
  return (
    <nav aria-label="Navigation principale" style={{
      flexShrink: 0, background: T.c.bg,
      padding: "4px 12px calc(8px + var(--safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)))",
    }}>
      <div style={{ display: "flex", height: 66, boxSizing: "border-box", padding: 4, borderRadius: "var(--r-pill)", background: T.c.card, border: `1px solid ${T.c.line}` }}>
      {TABS.map(({ key, label, icon: Icon }) => {
        const on = tab === key && !dimmed;
        return (
          <button key={key} type="button" className="p-tap" onClick={() => onSelect(key)}
            aria-current={on ? "page" : undefined}
            style={{
              flex: 1, minWidth: 0, padding: "4px 2px", borderRadius: "var(--r-pill)",
              background: on ? T.c.raised : "none", border: "none",
              display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 3,
              color: on ? T.c.accent : T.c.text2, fontFamily: T.f.body,
            }}>
            <Icon size={22} strokeWidth={on ? 2.4 : 2} aria-hidden="true" />
            <span style={{ fontSize: 12, fontWeight: on ? 700 : 600, whiteSpace: "nowrap", letterSpacing: "-0.01em" }}>{label}</span>
          </button>
        );
      })}
      </div>
    </nav>
  );
}
