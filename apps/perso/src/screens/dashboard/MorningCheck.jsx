// Bilan du matin (23/12/2026, docs/douleurs/2026-12-23-cadre.md) : genou, bas du dos, tendon
// d'Achille, coude, à la place de la seule question du genou (KneeQuickLog, 04/10/2026).
// - « Rien ne fait mal » : un geste, le genou est noté à 0 comme avant ;
// - sinon les zones touchées, une note de 0 à 10 par zone (24/12/2026, à la place de « un peu, moyen,
//   fort »), puis Valider. Le genou garde sa question des 24 h, et il est toujours demandé ;
// - rien de présélectionné ; une zone douloureuse la veille est redemandée, 0 = fini. En correction, les
//   notes du jour sont reprises, et un ancien mot pas renoté reste un mot.
// - une partie déjà dite à JEFFREY (24/12/2026) : ses notes sont reprises et modifiables, il ne reste que les
//   autres zones. Tout se lit sur la ligne du jour à chaque affichage : JEFFREY peut l'écrire écran ouvert.
// Le bilan part en premier (`painLog`), le genou ensuite, dans le même geste.
// Forme refaite le 23/12/2026 (piste B, lot 3) : dans la carte de la séance, zones en boutons et sur le
// corps (BodyMap). `onDark` faux : la carte est citron (rien ne fait mal, séance normale).
import { useState } from "react";
import { AlertTriangle, Check } from "lucide-react";
import { ADAPT_ZONES, PAIN_LEVELS, alertLines, checkInDone, entryOf, isNoted, levelOf, painEntry, painState, painValue, painWords, replaceDay, zoneLabel, zoneOf, zoneShort } from "@rawcare/core/douleurs";
import { shiftDateKey } from "@rawcare/core/dateUtils";
import { today, upsert } from "../../ui.jsx";
import { T } from "../../design/tokens.js";
import { Chip, Button, Eyebrow } from "../../design/primitives.jsx";
import { BodyMap } from "./BodyMap.jsx";

const center = { flex: 1, justifyContent: "center", padding: "0 8px", whiteSpace: "nowrap" };

/** À 9 ou 10 seulement : va voir un médecin, puis les signes graves de la zone. */
function DoctorAlert({ zone, note }) {
  const lines = alertLines(zone, note);
  if (!lines.length) return null;
  return (
    <div role="alert" style={{ display: "flex", gap: 8, alignItems: "flex-start", color: T.c.danger, fontSize: 14, lineHeight: 1.4 }}>
      <AlertTriangle size={18} aria-hidden="true" style={{ flexShrink: 0, marginTop: 1 }} />
      <div style={{ minWidth: 0 }}><strong>{lines[0]}</strong>{lines[1] ? ` ${lines[1]}` : ""}</div>
    </div>
  );
}

/** Note de 0 à 10, onze touches : la même pour toutes les zones. */
function NoteGrid({ value, onPick, zone }) {
  return (
    <div role="group" aria-label={`Douleur de 0 à 10, ${zone}`} style={{ display: "grid", gridTemplateColumns: "repeat(6, minmax(0, 1fr))", gap: 6 }}>
      {Array.from({ length: 11 }, (_, i) => (
        <Chip key={i} on={value === i} onClick={() => onPick(i)} aria-label={`${zone}, ${i} sur 10`}
          style={{ justifyContent: "center", padding: 0, minWidth: 0, minHeight: 48, fontFamily: T.f.num, fontSize: 16 }}>{i}</Chip>
      ))}
    </div>
  );
}

/** Le bilan d'aujourd'hui est-il complet (douleurs et genou) ? */
export const morningDone = (painLog, knee, day = today()) => checkInDone(painLog, day) && knee.some((k) => k.date === day);

export function MorningCheck({ knee, saveKnee, painLog, savePain, onDark = true, editing, setEditing }) {
  const day = today();
  const done = checkInDone(painLog, day);
  const kneeNoted = knee.some((k) => k.date === day);
  const [picked, setPicked] = useState({}); // zones touchées, choisies aujourd'hui
  const [notes, setNotes] = useState({}); // de 0 à 10, 0 = fini
  const [pain, setPain] = useState(null);
  const [baseline, setBaseline] = useState(null);

  if (done && kneeNoted && !editing) {
    const words = painWords(painState(painLog, day));
    return (
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        {words ? <AlertTriangle size={18} color={T.c.warn} aria-hidden="true" style={{ flexShrink: 0 }} /> : <Check size={18} aria-hidden="true" style={{ flexShrink: 0 }} />}
        <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 600, lineHeight: 1.35, color: words && onDark ? T.c.warn : "inherit" }}>{words || "Dos, Achille, coude : rien"}</span>
        <button type="button" className="p-tap" aria-label="Corriger le bilan des douleurs" onClick={() => { setPicked({}); setNotes({}); setEditing(true); }}
          style={{ background: "none", border: "none", padding: "0 4px", color: "inherit", fontFamily: "inherit", fontSize: 14, fontWeight: 600, textDecoration: "underline", textUnderlineOffset: 3 }}>Corriger</button>
      </div>
    );
  }

  // Zones à redemander : celles déjà notées aujourd'hui (bilan qu'on corrige, ou commencé à la voix), et pour
  // les autres celles d'hier.
  const row = entryOf(painLog, day), veille = entryOf(painLog, shiftDateKey(day, -1));
  const said = (k) => isNoted(row, k);
  const before = (k) => zoneOf(said(k) ? row : veille, k);
  const recalled = ADAPT_ZONES.map((z) => z.key).filter((k) => before(k).niveau);
  const noteOf = (k) => notes[k] ?? (said(k) && recalled.includes(k) ? before(k).note : null);
  const kneeToday = knee.find((k) => k.date === day);
  const already = editing ? [] : [...ADAPT_ZONES.map((z) => z.key).filter(said).map((k) => [zoneShort(k), before(k)]), ...(kneeToday ? [["Genou", { note: kneeToday.pain }]] : [])];
  const hurts = already.some(([, z]) => z.note !== 0);
  const active = ADAPT_ZONES.map((z) => z.key).filter((k) => recalled.includes(k) || picked[k]);
  const askKnee = !kneeNoted && (picked.genou || active.length > 0);
  const ready = active.every((k) => noteOf(k) != null || (said(k) && recalled.includes(k))) && (!askKnee || pain === 0 || (pain != null && baseline != null))
    && (active.length > 0 || askKnee);

  const write = (entry, kneeEntry) => {
    savePain(replaceDay(painLog, entry));
    if (!kneeNoted && kneeEntry) saveKnee(upsert(knee, { date: day, ...kneeEntry }));
    setEditing(false);
  };
  // « Rien ne fait mal » ; bilan commencé à la voix : le reste seulement, ce qui est dit est gardé.
  const nothing = () => write(painEntry(day, editing ? {} : Object.fromEntries(ADAPT_ZONES.filter((z) => said(z.key) && noteOf(z.key) != null).map((z) => [z.key, noteOf(z.key)])), editing ? null : row), { pain: 0, baseline: true });
  const submit = () => write(
    painEntry(day, Object.fromEntries(active.filter((k) => noteOf(k) != null).map((k) => [k, noteOf(k)])), row),
    { pain, baseline: pain === 0 ? true : baseline },
  );
  const togglePick = (k) => {
    setPicked((p) => ({ ...p, [k]: !p[k] }));
    if (k !== "genou") setNotes(({ [k]: _drop, ...rest }) => rest);
    else { setPain(null); setBaseline(null); }
  };
  // Le genou en dernier : c'est ce que Yoann note en dernier (24/12/2026).
  const chips = [...ADAPT_ZONES.filter((z) => !recalled.includes(z.key)), ...(kneeNoted ? [] : [{ key: "genou", label: "Genou" }])];

  // Bilan repris : dès qu'une réponse du reste est touchée, seul « Valider » reste. « Le reste ne fait pas mal »
  // la remplacerait par 0 sans le dire.
  const touched = already.length > 0 && (Object.values(picked).some(Boolean) || pain != null || ADAPT_ZONES.some((z) => !said(z.key) && notes[z.key] != null));

  const zones = chips.map((z) => ({ ...z, on: !!picked[z.key] }));

  return (
    <div role="group" aria-label="Bilan des douleurs du matin" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 14 }}>
      <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
        <div role="group" aria-label="Zones douloureuses" style={{ flex: 1, minWidth: 0, display: "grid", gap: 8, justifyItems: "start" }}>
          <span style={{ fontSize: 16, fontWeight: 600, lineHeight: 1.3 }}>{already.length ? "As-tu mal ailleurs\u00a0?" : "Où as-tu mal ce matin ?"}</span>
          {already.length > 0 && <span style={{ fontSize: 14, lineHeight: 1.35, color: T.c.text2 }}>Déjà noté : {already.map(([nom, z]) => `${nom.toLowerCase()} ${painValue(z)}`).join(", ")}</span>}
          {zones.map((z) => <Chip key={z.key} on={z.on} onClick={() => togglePick(z.key)} style={{ minHeight: 48, padding: "0 14px", whiteSpace: "nowrap", ...(z.on ? { borderColor: T.c.warn, color: T.c.warn } : {}) }}>{z.label}</Chip>)}
        </div>
        <BodyMap zones={[...zones, ...recalled.map((key) => ({ key, on: noteOf(key) !== 0 }))]} onPick={(k) => { if (!recalled.includes(k)) togglePick(k); }} />
      </div>
      {!touched && <Button variant="light" block onClick={nothing}><Check size={18} aria-hidden="true" />{hurts ? "Le reste ne fait pas mal" : "Rien ne fait mal"}</Button>}

      {active.map((k) => {
        const v = noteOf(k), level = levelOf(v);
        return (
          <div key={k} style={{ display: "grid", gap: 6 }}>
            <Eyebrow>{zoneLabel(k)}, de 0 à 10{recalled.includes(k) ? ` · ${said(k) ? "noté" : "hier"} ${painValue(before(k))}` : ""}</Eyebrow>
            <NoteGrid value={v} zone={zoneLabel(k)} onPick={(n) => setNotes((x) => ({ ...x, [k]: n }))} />
            {level > 0 && <span style={{ fontSize: 13, color: T.c.text2 }}>{PAIN_LEVELS[level - 1].aide}</span>}
            <DoctorAlert zone={k} note={v} />
          </div>
        );
      })}

      {askKnee && (
        <div style={{ display: "grid", gap: 6 }}>
          <Eyebrow>Genou, de 0 à 10</Eyebrow>
          <NoteGrid value={pain} zone="Genou" onPick={(i) => { setPain(i); if (i === 0) setBaseline(null); }} />
          <DoctorAlert zone="genou" note={pain} />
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
