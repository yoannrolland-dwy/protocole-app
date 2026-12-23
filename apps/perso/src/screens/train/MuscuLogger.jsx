// Carnet de séance, série par série. Extrait d'App.jsx le 25/10/2026 (chantier U) ; refait en design
// system v2 à l'étape 3 d'U3 (25/10/2026) : cases de série et champs de 52 px, « − série » à la place
// du × collé à la case, minuteur partagé (lib/restTimer.js) qui continue hors de l'onglet et se fixe en
// haut du carnet SEULEMENT pendant le décompte (choix de Yoann : épinglé en permanence, il gênait).
// Découpé le 23/12/2026 (piste B, lot 2a) : état et gestes dans carnet/useCarnet.js, affichage dans
// carnet/*.jsx ; ici, seulement l'assemblage.
// Deux affichages (lot 2b, 23/12/2026) : un exercice à la fois (SessionFocus), et la liste ci-dessous,
// entière, à une touche. Le dernier choisi est gardé jusqu'à la fermeture de l'app ; une séance rouverte
// en modification s'ouvre dans la liste.
let lastFocus = true;
import { useState } from "react";
import { Check, GalleryHorizontalEnd } from "lucide-react";
import { MOBILITY_ZONES } from "@rawcare/core/session/templates";
import { today } from "../../ui.jsx";
import { T } from "../../design/tokens.js";
import { Eyebrow, Button, NumberField } from "../../design/primitives.jsx";
import { AdaptBanner } from "../douleurs/Adaptation.jsx";
import { DemoViewer } from "../../demo/DemoViewer.jsx";
import { useCarnet } from "./carnet/useCarnet.js";
import { RestBand, RestPanel } from "./carnet/RestTimer.jsx";
import { ExerciseCard } from "./carnet/ExerciseCard.jsx";
import { AddExercise } from "./carnet/AddExercise.jsx";
import { SessionFocus } from "./carnet/SessionFocus.jsx";

const field = (label, input) => (
  <div style={{ display: "grid", gap: 6, minWidth: 0 }}><Eyebrow>{label}</Eyebrow>{input}</div>
);

export function MuscuLogger({ onDate, onLeave, ...props }) {
  const s = useCarnet(props);
  const [focus, setFocusState] = useState(() => lastFocus && !props.initial);
  const setFocus = (v) => { lastFocus = v; setFocusState(v); document.querySelector("main")?.scrollTo(0, 0); };
  const { type, date, initial, template, exos, adaptation, start, duration, rpe, doneCount, demo, setDemo,
    setStartW, setDurationW, setRpeW, restoreRemovedExo, restoreWhole, validate, cancel } = s;

  const viewer = demo && <DemoViewer nom={demo.nom} consigne={demo.consigne} alerte={demo.alerte} onClose={() => setDemo(null)} />;
  if (focus) return <><SessionFocus s={s} onList={() => setFocus(false)} onLeave={onLeave} />{viewer}</>;

  return (
    // `minmax(0, 1fr)` (27/10/2026) : une ligne trop large reste dans sa carte au lieu d'élargir tout
    // le carnet (défilement horizontal constaté avec la police d'Android agrandie).
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 12, fontFamily: T.f.body, color: T.c.text }}>
      <RestBand s={s} />

      {/* En-tête séance */}
      <div>
        <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>
          {type}{initial && <span style={{ color: T.c.accent, fontSize: 14, fontWeight: 600, marginLeft: 8 }}>modification</span>}
        </h2>
        <div className="p-sec" style={{ marginTop: 2 }}>débuté {start} · {doneCount}/{exos.length} exos</div>
      </div>

      <Button variant="plain" block onClick={() => setFocus(true)}><GalleryHorizontalEnd size={20} aria-hidden="true" />Un exercice à la fois</Button>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
        {field("Date", <input type="date" className="p-field" value={date} max={today()}
          onChange={(e) => e.target.value && onDate(e.target.value)} aria-label="Date de la séance" style={{ fontFamily: T.f.num }} />)}
        {field("Début", <input type="time" className="p-field" value={start} onChange={(e) => setStartW(e.target.value)} aria-label="Heure de début" />)}
      </div>

      {template.withMeta && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
          {field("Durée", <NumberField value={duration} onChange={setDurationW} unit="min" inputMode="numeric" label="Durée en minutes" />)}
          {field("RPE", <NumberField value={rpe} onChange={setRpeW} inputMode="numeric" label="RPE sur 10" />)}
        </div>
      )}

      {adaptation && <AdaptBanner {...{ adaptation, exos }}
        onRestore={restoreRemovedExo} onAll={restoreWhole} />}

      <RestPanel s={s} />

      {/* Exercices */}
      {exos.map((e, ei) => {
        // Séance rangée par zone du corps (Mobilité) : intertitre à chaque changement de zone ;
        // les exercices ajoutés en cours de séance, sans zone, passent sous « Ajoutés ».
        const prevZone = ei > 0 ? exos[ei - 1].zone : undefined;
        const zoneTitle = e.zone !== prevZone ? (e.zone ? MOBILITY_ZONES[e.zone] || e.zone : "Ajoutés") : null;
        return (
          <div key={ei} style={{ display: "grid", gap: 8, gridTemplateColumns: "minmax(0, 1fr)" }}>
          {zoneTitle && <Eyebrow style={{ marginTop: ei > 0 ? 8 : 0, color: T.c.accent }}>{zoneTitle}</Eyebrow>}
          <ExerciseCard s={s} e={e} ei={ei} />
          </div>
        );
      })}

      {viewer}

      <AddExercise s={s} />

      <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
        <Button variant="primary" style={{ flex: 1 }} onClick={validate}>
          <Check size={20} aria-hidden="true" />{initial ? "Enregistrer les modifications" : "Valider la séance"}
        </Button>
        <Button variant="plain" onClick={cancel}>Annuler</Button>
      </div>
    </div>
  );
}
