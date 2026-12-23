// Onglet « Corps » (piste B, lot 5, 23/12/2026) : Agir = ce que tu notes sur toi, avec la valeur du jour
// (CorpsToday) ; Analyser = courbes et historiques, une mesure à la fois. Les tuiles du Bord et du
// widget ouvrent directement la bonne mesure (lib/navigation.js).
import { Faces } from "../components/Faces.jsx";
import { CORPS_SUBS } from "../lib/navigation.js";

export function CorpsTab({ sub, onSub, children }) {
  return (
    // `minmax(0, 1fr)` (27/10/2026) : un sous-écran trop large ne peut plus élargir la page.
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 12 }}>
      <Faces label="Corps" subs={CORPS_SUBS} value={sub} onChange={onSub} tabs />
      <div>{children}</div>
    </div>
  );
}
