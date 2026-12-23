// Le corps à toucher du bilan du matin (piste B, lot 3, 23/12/2026) : image fixe tirée du modèle 3D
// et quatre points. Les mêmes zones sont en boutons à côté : le corps est un raccourci, jamais le seul
// moyen. Image et positions écrites par scripts/demo-images.mjs.
import points from "../../demo/corpsPoints.json";
import { T } from "../../design/tokens.js";

const W = 142, H = 264;

/** `zones` : [{ key, label, on }] ; `onPick(key)`. */
export function BodyMap({ zones, onPick }) {
  return (
    <div style={{ position: "relative", width: W, height: H, flexShrink: 0 }}>
      <img src="/demo/corps.webp" alt="" width={W} height={H} style={{ display: "block", objectFit: "contain" }} />
      {zones.filter((z) => points[z.key]).map((z) => (
        <button key={z.key} type="button" className="p-tap" tabIndex={-1} aria-hidden="true" onClick={() => onPick(z.key)}
          style={{ position: "absolute", left: points[z.key][0] * W - 24, top: points[z.key][1] * H - 24, width: 48, height: 48, padding: 0, background: "none", border: "none", display: "grid", placeItems: "center" }}>
          <span style={{ width: 20, height: 20, borderRadius: 99, border: `2.5px solid ${z.on ? T.c.warn : T.c.text}`, background: z.on ? T.c.warn : "rgba(5,5,5,.35)" }} />
        </button>
      ))}
    </div>
  );
}
