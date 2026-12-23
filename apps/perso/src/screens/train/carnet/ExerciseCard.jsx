// Un exercice du carnet (lot 2a, 23/12/2026) : en-tête repliable et contenu ouvert, sortis tels quels
// de MuscuLogger.jsx.
import { Timer, Repeat, TrendingUp, X, Rotate3d } from "lucide-react";
import { setLabel, recentSessionsDetail, setShort } from "@rawcare/core/training";
import { parseSecs } from "@rawcare/core/session/templates";
import { substitutionCandidates, showsWeight } from "@rawcare/core/session/engine";
import { canRestore } from "@rawcare/core/session/adaptation";
import { fmt } from "../../../ui.jsx";
import { T } from "../../../design/tokens.js";
import { Panel, Eyebrow, Button, IconButton, Chip } from "../../../design/primitives.jsx";
import { restTimer } from "../../../lib/restTimer.js";
import { sayStable } from "../../../lib/jeffrey.js";
import { restAnnouncement, holdAnnouncement } from "../../../lib/restSpeech.js";
import { hasDemo } from "../../../demo/demos.js";
import { AdaptBadge, AdaptReason } from "../../douleurs/Adaptation.jsx";
import { ExoNote } from "../ExoNote.jsx";
import { SetRows, SetButtons, setGrid } from "./SetRows.jsx";
import { mono, WARN } from "./style.js";

/* Substitution (bibliothèque d'exercices, 01/09/2026) : "cette machine est
   prise, ou j'ai envie de varier" — cette séance seulement, jamais le
   gabarit. Candidats = même `famille` (mouvement précis, équipement
   différent) — PAS groupe/mouvement seuls : bug trouvé au test, "Presse à
   cuisses" et "Iso leg extension" partagent groupe+mouvement mais sont des
   exercices mécaniquement différents. Invisible si aucun candidat. */
export function Substitute({ s, e, ei }) {
  const { template, subOpen, setSubOpen, substitute } = s;
  // Retour à l'exercice d'origine compris (engine.js).
  const candidates = substitutionCandidates(e, template).filter((c) => !(c.isOriginal && canRestore(e)));
  if (!candidates.length) return null;
  return subOpen === ei ? (
    <div style={{ background: T.c.field, border: `1px solid ${T.c.line}`, borderRadius: 12, padding: 12, display: "grid", gap: 2 }}>
      <Eyebrow>Remplacer par</Eyebrow>
      {candidates.map((c) => (
        <button key={c.n} type="button" className="p-tap" onClick={() => substitute(ei, c)} style={{
          minHeight: 52, padding: "8px 2px", background: "none", border: "none", borderBottom: `1px solid ${T.c.lineSoft}`,
          textAlign: "left", color: T.c.text, fontFamily: "inherit",
        }}>
          <div style={{ fontSize: 15, fontWeight: 600 }}>{c.n}{c.isOriginal && <span style={{ color: T.c.accent }}> · exercice d'origine</span>}</div>
          {c.c && <div className="p-muted" style={{ marginTop: 2 }}>{c.c}</div>}
        </button>
      ))}
      <Button variant="plain" block onClick={() => setSubOpen(null)} style={{ marginTop: 8 }}>Annuler</Button>
    </div>
  ) : (
    <button type="button" className="p-tap" onClick={() => setSubOpen(ei)} style={{
      display: "flex", alignItems: "center", gap: 8, minHeight: 44, padding: 0,
      background: "none", border: "none", color: T.c.text2, fontSize: 14, fontFamily: "inherit", textDecoration: "underline",
    }}>
      <Repeat size={16} aria-hidden="true" />Remplacer cet exercice
    </button>
  );
}

export function History({ s, e }) {
  const { training, initial } = s;
  // Les 5 dernières séances, la plus récente en tête, avec toutes les séries
  // cochées et le RIR (14/11/2026, demande de Yoann).
  const past = recentSessionsDetail(training, e.nom, { exclude: initial, n: 5 });
  return (
    <div style={{ background: T.c.field, borderRadius: 10, padding: 12, display: "grid", gap: 10 }}>
      {past.length ? past.map((hh, k) => (
        <div key={k} style={{ display: "grid", gap: 2 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 13, color: T.c.text2 }}>
            <span><span style={mono}>{fmt(hh.date)}</span> · {hh.type}{hh.adapte ? " · adaptée" : ""}</span>
            {hh.rir != null && <span style={mono}>RIR {hh.rir >= 3 ? "3+" : hh.rir}</span>}
          </div>
          <div style={{ ...mono, fontSize: 15, color: T.c.text, overflowWrap: "anywhere" }}>
            {hh.series.map((x) => setShort(x, hh.mode)).join(" · ")}
          </div>
        </div>
      )) : <div className="p-sec">{sayStable("firstTime")}</div>}
    </div>
  );
}

function ExerciseBody({ s, e, ei }) {
  const { type, exos, painRed, light, refRecords, plateauByExo, notes, setNote, setDemo, hist, setHist, setRirOf, recordLast, restoreAt, dropExercise } = s;
  return (
    <>
      {e.consigne && <div className="p-sec">{e.consigne}</div>}
      <AdaptReason e={e} onRestore={() => restoreAt(ei)} />
      {e.alerte && <div role="note" style={{ fontSize: 14, lineHeight: 1.4, color: WARN, borderLeft: `3px solid ${WARN}`, paddingLeft: 10 }}>{e.alerte}</div>}
      {hasDemo(e.nom) && (
        <button type="button" className="p-tap" onClick={() => setDemo({ nom: e.nom, consigne: e.consigne, alerte: e.alerte })} style={{
          display: "flex", alignItems: "center", gap: 8, minHeight: 44, padding: "0 14px", justifySelf: "start",
          background: "none", border: `1.5px solid ${T.c.accent}`, borderRadius: 999, color: T.c.accent, fontSize: 14, fontWeight: 700, fontFamily: "inherit",
        }}>
          <Rotate3d size={18} aria-hidden="true" />Voir le geste en 3D
        </button>
      )}
      <ExoNote nom={e.nom} text={notes[e.nom] || ""} onChange={(t) => setNote(e.nom, t)} />
      {/* Le record à battre est affiché comme un fait, pas comme un objectif à
          forcer — et il disparaît les jours où un tendon est hors base. */}
      {!painRed && !light && refRecords[e.nom] && (
        <div style={{ ...mono, fontSize: 13, color: T.c.text2 }}>★ record {setLabel(refRecords[e.nom], e.mode)}</div>
      )}
      {!painRed && !light && !e.adapte && plateauByExo[e.nom] && (
        <div style={{ ...mono, fontSize: 13, color: WARN }}>⏸ plateau depuis {plateauByExo[e.nom].sessions} séances</div>
      )}

      <Substitute s={s} e={e} ei={ei} />

      <div style={{ display: "grid", gridTemplateColumns: setGrid(showsWeight(type, e)), gap: 8, marginTop: 2 }}>
        <span className="p-label" style={{ textAlign: "center" }}>N°</span>
        <span className="p-label" style={{ textAlign: "center" }}>{e.mode === "temps" ? "Sec" : "Reps"}</span>
        {showsWeight(type, e) && <span className="p-label" style={{ textAlign: "center" }}>Poids</span>}
        <span className="p-label" style={{ textAlign: "center" }}>Fait</span>
      </div>

      {e.perLeg ? ["G", "D"].map((leg) => (
        <div key={leg} style={{ display: "grid", gap: 8 }}>
          <Eyebrow style={{ color: T.c.accent }}>{leg === "G" ? "Gauche" : "Droite"}</Eyebrow>
          <SetRows s={s} e={e} ei={ei} leg={leg} />
          <SetButtons s={s} e={e} ei={ei} leg={leg} />
        </div>
      )) : (
        <div style={{ display: "grid", gap: 8 }}>
          <SetRows s={s} e={e} ei={ei} />
          <SetButtons s={s} e={e} ei={ei} />
        </div>
      )}

      {/* Reps en réserve (T4, 04/10/2026) : un choix par EXERCICE, pas par série ;
          optionnel — rien de présélectionné, re-tap pour effacer. Pas en mode temps. */}
      {e.mode !== "temps" && !light && (
        <div style={{ display: "grid", gap: 6 }}>
          <Eyebrow>Reps en réserve</Eyebrow>
          <div style={{ display: "flex", gap: 6 }}>
            {[0, 1, 2, 3].map((v) => (
              <Chip key={v} on={e.rir === v} onClick={() => setRirOf(ei, v)} style={{ flex: 1, justifyContent: "center" }}>
                <span style={mono}>{v === 3 ? "3+" : v}</span>
              </Chip>
            ))}
          </div>
        </div>
      )}

      <div style={{ display: "flex", gap: 8 }}>
        <Button variant="outline" style={{ flex: 1 }}
          onClick={() => {
            // Maintien : la borne haute de la fourchette, la même durée que la série
            // préremplie (`seriesTarget`) — planche « 45-60 s » = 60 s partout (11/11/2026).
            const s = e.mode === "temps" ? parseSecs(e.target) : e.rest;
            restTimer.start(s, e.nom, e.mode === "temps" ? holdAnnouncement() : restAnnouncement(exos, ei, -1)); recordLast(ei, s);
          }}>
          <Timer size={18} aria-hidden="true" />
          {e.mode === "temps" ? `Maintien ${parseSecs(e.target)} s` : `Repos ${e.rest} s`}
        </Button>
        <IconButton label={hist === e.nom ? "Masquer les dernières séances" : "Voir les dernières séances"} aria-pressed={hist === e.nom} size={52}
          onClick={() => setHist(hist === e.nom ? null : e.nom)}>
          <TrendingUp size={20} aria-hidden="true" />
        </IconButton>
      </div>

      {hist === e.nom && <History s={s} e={e} />}

      {e.added && !e.series.some((s) => s.fait) && (
        <button type="button" className="p-tap" onClick={() => dropExercise(ei)} style={{
          display: "flex", alignItems: "center", gap: 8, minHeight: 44, padding: 0,
          background: "none", border: "none", color: T.c.text2, fontSize: 14, fontFamily: "inherit", textDecoration: "underline",
        }}>
          <X size={16} aria-hidden="true" />Retirer cet exercice de la séance
        </button>
      )}
    </>
  );
}

export function ExerciseCard({ s, e, ei }) {
  const { type, open, openExo } = s;
  const isOpen = open === ei;
  const done = e.series.filter((x) => x.fait).length;
  return (
    <Panel tone={isOpen ? "key" : undefined} style={{ gap: 10, padding: isOpen ? 16 : 0 }}>
      <button type="button" className="p-tap" onClick={() => openExo(ei)} aria-expanded={isOpen} style={{
        display: "grid", gap: 4, width: "100%", minHeight: 64, padding: isOpen ? 0 : "12px 16px",
        background: "none", border: "none", textAlign: "left", color: T.c.text, fontFamily: "inherit",
      }}>
        <span style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
          <span style={{ fontSize: isOpen ? 18 : 16, fontWeight: 700, lineHeight: 1.25 }}>
            {e.nom}{e.opt && <span style={{ fontSize: 13, color: T.c.muted, fontWeight: 500, marginLeft: 6 }}>(option)</span>}
            {e.added && <span style={{ fontSize: 13, color: T.c.accent, fontWeight: 500, marginLeft: 6 }}>({e.soin ? "soin" : "ajouté"})</span>}
            <AdaptBadge e={e} />
          </span>
          <span style={{ ...mono, fontSize: 13, color: T.c.text2, whiteSpace: "nowrap" }}>{e.scheme}</span>
        </span>
        <span style={{ fontSize: 14, color: T.c.accent, fontWeight: 600 }}>
          {!showsWeight(type, e)
            ? (e.last ? `Dernière fois ${e.last.val || "—"}${e.mode === "temps" ? " s" : " reps"}` : "Première fois")
            : e.last
            ? `Dernière fois ${e.last.poids || "—"} kg × ${e.last.val || "—"}${e.mode === "temps" ? " s" : ""}`
            : e.def != null ? `Défaut ${e.def} kg` : "Première fois"}
          {done > 0 && <span style={{ color: T.c.text2, fontWeight: 500 }}> · {done} série{done > 1 ? "s" : ""} ✓</span>}
        </span>
      </button>

      {isOpen && <ExerciseBody s={s} e={e} ei={ei} />}
    </Panel>
  );
}
