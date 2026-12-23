// Les deux faces d'un sujet (piste B, lot 1, 23/12/2026) : « Agir » (ce qu'on fait maintenant) et
// « Analyser » (ce qu'on regarde après coup). Depuis la vague 2, une seule rangée : les pages de détail
// s'ouvrent par une ligne (LinkRow) et prennent la place des faces, avec un retour. `tabs` : mesures
// d'une face à choisir (Corps › Analyser), en pastilles.
import { T } from "../design/tokens.js";
import { BackRow, Chip } from "../design/primitives.jsx";
import { FACES, faceOf, detailOf } from "../lib/navigation.js";

export function Faces({ label, subs, value, onChange, tabs = false }) {
  const face = faceOf(subs, value);
  const detail = tabs ? null : detailOf(subs, value);
  if (detail) return <BackRow title={detail.label} onBack={() => onChange(detail.home)} />;
  return (
    <>
      <div role="group" aria-label={`${label} : agir ou analyser`} style={{
        display: "flex", padding: 4, borderRadius: "var(--r-pill)", background: T.c.raised, fontFamily: T.f.body,
      }}>
        {FACES.map(({ key, label: text }) => {
          const on = key === face;
          return (
            <button key={key} type="button" className="p-tap" aria-pressed={on}
              onClick={() => { if (!on) onChange(subs[key][0].key); }}
              style={{
                flex: 1, minWidth: 0, minHeight: 48, borderRadius: "var(--r-pill)", border: "none",
                background: on ? T.c.text : "transparent", color: on ? T.c.onAccent : T.c.text2,
                fontSize: 15, fontWeight: 700, fontFamily: "inherit",
              }}>{text}</button>
          );
        })}
      </div>
      {tabs && subs[face].length > 1 && (
        <div role="group" aria-label={`${label}, mesure`} style={{ display: "flex", gap: 6 }}>
          {subs[face].map((s) => (
            <Chip key={s.key} on={s.key === value} onClick={() => onChange(s.key)} style={{ flex: "1 1 auto", justifyContent: "center", minHeight: 48, padding: "0 8px" }}>{s.label}</Chip>
          ))}
        </div>
      )}
    </>
  );
}
