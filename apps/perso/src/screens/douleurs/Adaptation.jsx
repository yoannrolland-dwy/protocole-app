// Affichage des douleurs du matin et des séances adaptées (23/12/2026), à part pour que la forme
// change sans toucher aux règles : elles sont dans @rawcare/core (douleurs.js, session/adaptation.js).
// Le bilan du matin est dans screens/dashboard/MorningCheck.jsx.
import { RotateCcw } from "lucide-react";
import { adaptationChanges, canRestore, changeWords } from "@rawcare/core/session/adaptation";
import { consultAdvice, painState, avoidReason, sessionNotes, zoneShort } from "@rawcare/core/douleurs";
import { T } from "../../design/tokens.js";
import { Panel, Eyebrow, Button } from "../../design/primitives.jsx";

const WARN = T.c.warn;
const Note = ({ children }) => (
  <div role="note" style={{ fontSize: 14, lineHeight: 1.4, color: WARN, borderLeft: `3px solid ${WARN}`, paddingLeft: 10 }}>{children}</div>
);

/** Bord : ce que les douleurs changent à une séance proposée (`s` : suggestion de `nextSessions`). */
export const AdaptSummary = ({ s }) => (s?.adaptation
  ? <div style={{ fontSize: 13, color: WARN, lineHeight: 1.4 }}>{s.adaptation.resume}</div> : null);

/** Bord : conseil de consulter, une ligne par zone. */
export const ConsultAdvice = ({ painLog, date }) => consultAdvice(painLog, date).map((c) => <Note key={c.zone}>{c.texte}</Note>);

/** Rappels d'une séance sans carnet d'exercices (Escalade). */
export function SessionNotes({ type, painLog, date, training }) {
  const st = painState(painLog, date, { training });
  const notes = [avoidReason(st, type), ...sessionNotes(st, type)].filter(Boolean);
  return notes.length ? <div style={{ display: "grid", gap: 10, marginBottom: 10 }}>{notes.map((t) => <Note key={t}>{t}</Note>)}</div> : null;
}

/** Carnet : étiquette à côté du nom de l'exercice. */
export const AdaptBadge = ({ e }) => (e.adapte
  ? <span style={{ fontSize: 13, color: WARN, fontWeight: 500, marginLeft: 6 }}>(adapté)</span> : null);

/** Carnet, exercice ouvert : la raison, le bouton pour refuser, la consigne. */
export function AdaptReason({ e, onRestore }) {
  const back = e.adapte?.prevu;
  return (
    <>
      {e.adapte?.raison && <Note>{e.adapte.raison}</Note>}
      {canRestore(e) && (
        <Button variant="outline" onClick={onRestore}>
          <RotateCcw size={18} aria-hidden="true" />{back.nom === e.nom ? `Remettre ${back.scheme}` : `Revenir à ${back.nom}`}
        </Button>
      )}
      {e.conseil && <div role="note" className="p-sec">{e.conseil}</div>}
    </>
  );
}

// Séance adaptée aux douleurs du matin (23/12/2026) : ce qui a été retiré et pourquoi, à refuser en
// un geste. Séance rouverte en modification : simple rappel, sans bouton.
export function AdaptBanner({ adaptation, exos, onRestore, onAll }) {
  const { retires, notes, enregistree } = adaptation;
  const zones = [...new Set((adaptation.zones || []).map((z) => zoneShort(z.zone).toLowerCase()))].join(", ");
  const canAll = !enregistree && (retires.length > 0 || exos.some((e) => canRestore(e) || (e.soin && !e.opt)));
  const care = exos.some((e) => e.soin) && adaptationChanges(exos, adaptation).find((c) => c.action === "soigner");
  if (!retires.length && !notes.length && !exos.some((e) => e.adapte || e.conseil || e.soin)) return null;
  return (
    <Panel aria-label="Séance adaptée" style={{ gap: 10 }}>
      <Eyebrow style={{ color: WARN }}>Séance adaptée · {adaptation.mots || zones}</Eyebrow>
      {notes.map((t) => <div key={t} className="p-sec">{t}</div>)}
      {care && <div className="p-sec">En plus : {changeWords(care)}.</div>}
      {retires.map((r) => (
        <div key={r.nom} style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 15, fontWeight: 600 }}>{r.nom} : retiré</div>
            {r.raison && <div className="p-muted" style={{ marginTop: 2 }}>{r.raison}</div>}
          </div>
          {r.prevu && <Button variant="plain" onClick={() => onRestore(r.nom)} aria-label={`Remettre ${r.nom}`}>Remettre</Button>}
        </div>
      ))}
      {canAll && <Button variant="outline" block onClick={onAll}>Faire la séance normale</Button>}
    </Panel>
  );
}
