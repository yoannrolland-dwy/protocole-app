// Bilan du matin (23/12/2026, docs/douleurs/2026-12-23-cadre.md) : genou, bas du dos, tendon
// d'Achille, coude, à la place de la seule question du genou (KneeQuickLog, 04/10/2026).
// - « Rien ne fait mal » : un geste, le genou est noté à 0 comme avant ;
// - sinon les zones touchées, un niveau par zone, puis Valider. Le genou garde sa note de 0 à 10 et
//   sa question des 24 h, et il est toujours demandé ;
// - rien de présélectionné ; une zone douloureuse la veille est redemandée.
// Le bilan part en premier (`painLog`), le genou ensuite : c'est lui qui prévient JEFFREY.
// Forme refaite le 23/12/2026 (piste B, lot 3) : dans la carte de la séance, zones en boutons et sur le
// corps (BodyMap). `onDark` faux : la carte est citron (rien ne fait mal, séance normale).
import { useState } from "react";
import { AlertTriangle, Check } from "lucide-react";
import { ADAPT_ZONES, PAIN_LEVELS, PAIN_ALERTS, checkInDone, entryOf, levelWord, painState, painWords, zoneLabel } from "@rawcare/core/douleurs";
import { shiftDateKey } from "@rawcare/core/dateUtils";
import { today, upsert } from "../../ui.jsx";
import { T } from "../../design/tokens.js";
import { Chip, Button, Eyebrow } from "../../design/primitives.jsx";
import { BodyMap } from "./BodyMap.jsx";

const row = { display: "flex", flexWrap: "wrap", gap: 6 };
const center = { flex: 1, justifyContent: "center", padding: "0 8px", whiteSpace: "nowrap" };

/** Le bilan d'aujourd'hui est-il complet (douleurs et genou) ? */
export const morningDone = (painLog, knee, day = today()) => checkInDone(painLog, day) && knee.some((k) => k.date === day);

export function MorningCheck({ knee, saveKnee, painLog, savePain, onDark = true, editing, setEditing }) {
  const day = today();
  const done = checkInDone(painLog, day);
  const kneeNoted = knee.some((k) => k.date === day);
  const [picked, setPicked] = useState({}); // zones touchées, choisies aujourd'hui
  const [levels, setLevels] = useState({}); // 0 = fini, 1-3
  const [pain, setPain] = useState(null);
  const [baseline, setBaseline] = useState(null);

  if (done && kneeNoted && !editing) {
    const words = painWords(painState(painLog, day));
    return (
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        {words ? <AlertTriangle size={18} color={T.c.warn} aria-hidden="true" style={{ flexShrink: 0 }} /> : <Check size={18} aria-hidden="true" style={{ flexShrink: 0 }} />}
        <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 600, lineHeight: 1.35, color: words && onDark ? T.c.warn : "inherit" }}>{words || "Dos, Achille, coude : rien"}</span>
        <button type="button" className="p-tap" aria-label="Corriger le bilan des douleurs" onClick={() => { setPicked({}); setLevels({}); setEditing(true); }}
          style={{ background: "none", border: "none", padding: "0 4px", color: "inherit", fontFamily: "inherit", fontSize: 14, fontWeight: 600, textDecoration: "underline", textUnderlineOffset: 3 }}>Corriger</button>
      </div>
    );
  }

  // Zones à redemander : celles d'hier, ou celles du bilan qu'on corrige.
  const before = entryOf(painLog, editing ? day : shiftDateKey(day, -1))?.zones || {};
  const recalled = ADAPT_ZONES.map((z) => z.key).filter((k) => before[k]);
  const active = ADAPT_ZONES.map((z) => z.key).filter((k) => recalled.includes(k) || picked[k]);
  const askKnee = !kneeNoted && (picked.genou || active.length > 0);
  const ready = active.every((k) => levels[k] != null) && (!askKnee || pain === 0 || (pain != null && baseline != null))
    && (active.length > 0 || askKnee);

  const write = (zones, kneeEntry) => {
    savePain(upsert(painLog, { date: day, zones }));
    if (!kneeNoted && kneeEntry) saveKnee(upsert(knee, { date: day, ...kneeEntry }));
    setEditing(false);
  };
  const nothing = () => write({}, { pain: 0, baseline: true });
  const submit = () => write(
    Object.fromEntries(active.filter((k) => levels[k] > 0).map((k) => [k, levels[k]])),
    { pain, baseline: pain === 0 ? true : baseline },
  );
  const togglePick = (k) => {
    setPicked((p) => ({ ...p, [k]: !p[k] }));
    if (k !== "genou") setLevels(({ [k]: _drop, ...rest }) => rest);
    else { setPain(null); setBaseline(null); }
  };
  const chips = [...(kneeNoted ? [] : [{ key: "genou", label: "Genou" }]), ...ADAPT_ZONES.filter((z) => !recalled.includes(z.key))];

  const zones = chips.map((z) => ({ ...z, on: !!picked[z.key] }));

  return (
    <div role="group" aria-label="Bilan des douleurs du matin" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 14 }}>
      <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
        <div role="group" aria-label="Zones douloureuses" style={{ flex: 1, minWidth: 0, display: "grid", gap: 8, justifyItems: "start" }}>
          <span style={{ fontSize: 16, fontWeight: 600, lineHeight: 1.3 }}>Où as-tu mal ce matin ?</span>
          {zones.map((z) => <Chip key={z.key} on={z.on} onClick={() => togglePick(z.key)} style={{ minHeight: 48, padding: "0 14px", whiteSpace: "nowrap", ...(z.on ? { borderColor: T.c.warn, color: T.c.warn } : {}) }}>{z.label}</Chip>)}
        </div>
        <BodyMap zones={[...zones, ...recalled.map((key) => ({ key, on: levels[key] !== 0 }))]} onPick={(k) => { if (!recalled.includes(k)) togglePick(k); }} />
      </div>
      <Button variant="light" block onClick={nothing}><Check size={18} aria-hidden="true" />Rien ne fait mal</Button>

      {active.map((k) => (
        <div key={k} style={{ display: "grid", gap: 6 }}>
          <Eyebrow>{zoneLabel(k)}{recalled.includes(k) ? ` · ${editing ? "noté" : "hier"} ${levelWord(before[k])}` : ""}</Eyebrow>
          <div role="group" aria-label={`Niveau, ${zoneLabel(k)}`} style={row}>
            {recalled.includes(k) && <Chip on={levels[k] === 0} onClick={() => setLevels((l) => ({ ...l, [k]: 0 }))} style={center}>Fini</Chip>}
            {PAIN_LEVELS.map((l) => (
              <Chip key={l.v} on={levels[k] === l.v} onClick={() => setLevels((x) => ({ ...x, [k]: l.v }))} style={center}>{l.label}</Chip>
            ))}
          </div>
          {levels[k] > 0 && <span style={{ fontSize: 13, color: T.c.text2 }}>{PAIN_LEVELS[levels[k] - 1].aide}</span>}
          {levels[k] === 3 && Object.entries(PAIN_ALERTS[k]).map(([kind, text]) => (
            <div key={kind} role="note" style={{ fontSize: 13, lineHeight: 1.4, color: kind === "urgence" ? T.c.danger : T.c.warn }}>{text}</div>
          ))}
        </div>
      ))}

      {askKnee && (
        <div style={{ display: "grid", gap: 6 }}>
          <Eyebrow>Genou, de 0 à 10</Eyebrow>
          <div role="group" aria-label="Douleur genou de 0 à 10" style={{ display: "grid", gridTemplateColumns: "repeat(6, minmax(0, 1fr))", gap: 6 }}>
            {Array.from({ length: 11 }, (_, i) => (
              <Chip key={i} on={pain === i} onClick={() => { setPain(i); if (i === 0) setBaseline(null); }} aria-label={`Douleur ${i} sur 10`}
                style={{ justifyContent: "center", padding: 0, fontFamily: T.f.num, fontSize: 16 }}>{i}</Chip>
            ))}
          </div>
          {pain >= 1 && (
            <>
              <span style={{ fontSize: 14, color: T.c.text2 }}>Retour à la douleur de base sous 24 h ?</span>
              <div style={{ display: "flex", gap: 6 }}>
                <Chip on={baseline === true} onClick={() => setBaseline(true)} style={center}>Oui</Chip>
                <Chip on={baseline === false} onClick={() => setBaseline(false)} style={center}>Non</Chip>
              </div>
            </>
          )}
        </div>
      )}

      {(active.length > 0 || askKnee) && <Button variant="primary" block disabled={!ready} onClick={submit}>Valider</Button>}
      {editing && <Button variant="plain" block onClick={() => setEditing(false)}>Annuler</Button>}
    </div>
  );
}
