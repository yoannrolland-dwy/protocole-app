// Corps › Agir (piste B, lot 5, 23/12/2026) : poids, sommeil, pas et douleurs, chacun avec sa valeur du
// jour. Un bouton ouvre la saisie sur place, un seul bloc à la fois. Les formulaires sont ceux des écrans
// de mesure (`part="entry"`), donc toujours avec le choix du jour, la correction et la suppression.
import { useState } from "react";
import { computeSleepScore } from "@rawcare/core/energy";
import { painState, painWords } from "@rawcare/core/douleurs";
import { today, fmt, fmtHM, lastN } from "../ui.jsx";
import { T } from "../design/tokens.js";
import { Panel, Button } from "../design/primitives.jsx";
import { WeightTab } from "./WeightTab.jsx";
import { SleepTab } from "./SleepTab.jsx";
import { StepsTab } from "./StepsTab.jsx";
import { PainTab } from "./PainTab.jsx";
import { MorningCheck, morningDone } from "./dashboard/MorningCheck.jsx";
import { STEPS_TARGET } from "../lib/helpers.js";

function Block({ title, value, unit, words, note, warn, action, open, onToggle, children }) {
  return (
    <Panel aria-label={title} style={{ gap: 14 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <div style={{ flex: 1, minWidth: 0, display: "grid", gap: 2 }}>
          <span style={{ fontSize: 15, fontWeight: 600, color: T.c.text2 }}>{title}</span>
          {words
            ? <span style={{ fontSize: 18, fontWeight: 700, lineHeight: 1.25, color: warn ? T.c.warn : T.c.text }}>{words}</span>
            : <span style={{ whiteSpace: "nowrap" }}><span className="p-num" style={{ fontSize: 34, lineHeight: 1.1, letterSpacing: "-0.04em" }}>{value}</span>{unit && <span style={{ fontSize: 15, color: T.c.text2, marginLeft: 6 }}>{unit}</span>}</span>}
          {note && <span className="p-sec">{note}</span>}
        </div>
        <Button variant={action === "Noter" && !open ? "light" : "plain"} aria-expanded={open} aria-label={`${open ? "Fermer" : action} · ${title}`} style={{ flexShrink: 0, borderRadius: "var(--r-pill)", paddingInline: 18 }} onClick={onToggle}>{open ? "Fermer" : action}</Button>
      </div>
      {open && children}
    </Panel>
  );
}

export function CorpsToday({ weight, sleep, rhr, naps, steps, knee, painLog, targets, phase, save, hsrWeek }) {
  const day = today();
  const [open, setOpen] = useState(null);
  const block = (key) => ({ open: open === key, onToggle: () => setOpen(open === key ? null : key) });
  const kg = lastN(weight, 1)[0];
  const night = lastN(sleep, 1)[0];
  const score = night ? computeSleepScore(night) : null;
  const nap = naps.find((n) => n.date === day);
  const walked = steps.find((s) => s.date === day);
  const kneeDay = knee.find((k) => k.date === day);
  const checked = morningDone(painLog, knee, day);
  const words = painWords(painState(painLog, day));
  const when = (e) => (e ? (e.date === day ? "aujourd'hui" : fmt(e.date)) : null);
  const auto = (e) => (e?.source === "healthconnect" ? "automatique" : null);
  const join = (...l) => l.filter(Boolean).join(" · ") || null;

  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 12 }}>
      <Block title="Poids" value={kg ? String(kg.kg).replace(".", ",") : "—"} unit="kg" note={join(when(kg), auto(kg))} action={kg?.date === day ? "Corriger" : "Noter"} {...block("weight")}>
        <WeightTab part="entry" {...{ weight, targets, save, phase }} />
      </Block>
      <Block title="Sommeil" value={night ? fmtHM(night.hours) : "—"} unit={score != null ? `score ${score}` : null}
        note={join(when(night), auto(night), nap && `sieste ${fmtHM(nap.minutes / 60)}`)} action={night?.date === day ? "Corriger" : "Noter"} {...block("sleep")}>
        <SleepTab part="entry" {...{ sleep, rhr, steps, naps, save }} />
      </Block>
      <Block title="Pas" value={(walked?.count ?? 0).toLocaleString("fr-FR")} unit={`sur ${STEPS_TARGET.toLocaleString("fr-FR")}`} note={auto(walked)} action={walked ? "Corriger" : "Noter"} {...block("steps")}>
        <StepsTab part="entry" {...{ steps, save }} />
      </Block>
      <Block title="Douleurs" words={checked ? words || "Dos, Achille, coude : rien" : "Bilan du matin à faire"} warn={checked && !!words}
        note={kneeDay ? `genou ${kneeDay.pain}/10${kneeDay.baseline === false ? ", pas revenu à sa base" : ""}` : null} action={checked ? "Corriger" : "Noter"} {...block("pain")}>
        <MorningCheck {...{ knee, painLog }} saveKnee={save.knee} savePain={save.pain} editing={checked} setEditing={(v) => { if (!v) setOpen(null); }} />
      </Block>
      <Block title="Genou, un autre jour" words="Note de 0 à 10" action="Ouvrir" {...block("knee")}>
        <PainTab part="entry" {...{ knee, painLog, save, hsrWeek }} />
      </Block>
    </div>
  );
}
