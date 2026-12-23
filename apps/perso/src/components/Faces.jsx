// Les deux faces d'un sujet (piste B, lot 1, 23/12/2026) : « Agir » (ce qu'on fait maintenant) et
// « Analyser » (ce qu'on regarde après coup). Pastille blanche, pour ne pas se confondre avec les
// sous-onglets citron posés dessous. Chaque face rouvre le dernier sous-onglet qu'on y a laissé.
import { useRef } from "react";
import { T } from "../design/tokens.js";
import { FACES, faceOf } from "../lib/navigation.js";
import { SubTabs } from "./SubTabs.jsx";

export function Faces({ label, subs, value, onChange, sticky = false }) {
  const face = faceOf(subs, value);
  const last = useRef({});
  last.current[face] = value;
  const tabs = subs[face];
  return (
    <>
      <div role="group" aria-label={`${label} : agir ou analyser`} style={{
        display: "flex", padding: 4, borderRadius: "var(--r-pill)", background: T.c.raised, fontFamily: T.f.body,
      }}>
        {FACES.map(({ key, label: text }) => {
          const on = key === face;
          return (
            <button key={key} type="button" className="p-tap" aria-pressed={on}
              onClick={() => { if (!on) onChange(last.current[key] ?? subs[key][0].key); }}
              style={{
                flex: 1, minWidth: 0, minHeight: 48, borderRadius: "var(--r-pill)", border: "none",
                background: on ? T.c.text : "transparent", color: on ? T.c.onAccent : T.c.text2,
                fontSize: 15, fontWeight: 700, fontFamily: "inherit",
              }}>{text}</button>
          );
        })}
      </div>
      {tabs.length > 1 && <SubTabs label={`${label}, ${face}`} tabs={tabs} value={value} onChange={onChange} sticky={sticky && face === "analyser"} />}
    </>
  );
}
