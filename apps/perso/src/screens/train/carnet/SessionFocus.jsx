// Séance « un exercice à la fois » (piste B, lot 2b, 23/12/2026). Même état et mêmes gestes que la liste
// (useCarnet) : cet écran ne fait que les montrer autrement, et la liste entière reste à une touche.
// L'exercice affiché est `s.open`, comme dans la liste ; la règle qui le choisit est dans lib/focus.js.
import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, ChevronLeft, ChevronRight, List, Minus, Pause, Play, Plus, Rotate3d, RotateCcw, Timer, X } from "lucide-react";
import { setLabel } from "@rawcare/core/training";
import { parseSecs } from "@rawcare/core/session/templates";
import { showsWeight } from "@rawcare/core/session/engine";
import { T } from "../../../design/tokens.js";
import { Button, Chip, Eyebrow, IconButton, LinkRow, NumberField, Sheet } from "../../../design/primitives.jsx";
import { mmss } from "../../../lib/helpers.js";
import { restTimer } from "../../../lib/restTimer.js";
import { holdAnnouncement, restAnnouncement } from "../../../lib/restSpeech.js";
import { notePreview } from "../../../lib/exoNotes.js";
import { stillOf } from "../../../demo/stills.js";
import { DemoLive } from "../../../demo/DemoLive.jsx";
import { afterSet, bump, doneCount, focusStart, isComplete, nextExo, partnerOf, stepOf } from "../../../lib/focus.js";
import { AdaptBadge, AdaptBanner, AdaptReason } from "../../douleurs/Adaptation.jsx";
import { ExoNote } from "../ExoNote.jsx";
import { AddExercise } from "./AddExercise.jsx";
import { History, Substitute } from "./ExerciseCard.jsx";
import { RestPanel } from "./RestTimer.jsx";
import { SetButtons } from "./SetRows.jsx";
import { mono, WARN } from "./style.js";

const round = { borderRadius: "var(--r-pill)", background: "color-mix(in srgb, var(--c-raised) 88%, transparent)", borderColor: "transparent" };
const SIDE = { G: "Gauche", D: "Droite" };
const cut = { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" };

/** Charge, reps ou secondes : − et + au pouce, le nombre se tape aussi. */
function Dial({ value, unit, step, label, onChange }) {
  const by = String(step).replace(".", ",");
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <IconButton label={`${label} : ${by} de moins`} size={56} style={{ ...round, background: T.c.raised }} onClick={() => onChange(bump(value, -step))}><Minus size={24} aria-hidden="true" /></IconButton>
      <div style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "baseline", justifyContent: "center", gap: 6 }}>
        <input type="text" inputMode="decimal" enterKeyHint="done" aria-label={label} value={value} placeholder="0"
          onFocus={(e) => e.currentTarget.select()} onChange={(e) => onChange(e.target.value.replace(",", "."))}
          onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
          style={{ ...mono, width: `${Math.max(2, String(value).length) + 0.4}ch`, maxWidth: "100%", padding: 0, border: "none", background: "none", color: T.c.text, fontSize: 44, fontWeight: 700, letterSpacing: "-0.04em", textAlign: "right", lineHeight: 1.1 }} />
        <span style={{ fontSize: 15, color: T.c.text2 }}>{unit}</span>
      </div>
      <IconButton label={`${label} : ${by} de plus`} size={56} style={{ ...round, background: T.c.raised }} onClick={() => onChange(bump(value, step))}><Plus size={24} aria-hidden="true" /></IconButton>
    </div>
  );
}

/** Fin de séance : ce qui reste, durée et RPE (Basket), puis la validation. */
function Finish({ s, onGo, onAdd, onBack }) {
  const left = s.exos.map((e, i) => ({ e, i })).filter(({ e }) => !isComplete(e));
  const sets = s.exos.reduce((n, e) => n + doneCount(e), 0);
  return (<>
    <div style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: "8px 16px 20px", display: "grid", gap: 16, alignContent: "start", gridTemplateColumns: "minmax(0, 1fr)" }}>
      <div>
        <h2 style={{ margin: 0, fontSize: 30, fontWeight: 700, letterSpacing: "-0.03em" }}>{left.some(({ e }) => !e.opt) ? "Terminer la séance\u00a0?" : "Séance finie"}</h2>
        <div style={{ fontSize: 16, color: T.c.text2, marginTop: 4 }}><span style={mono}>{s.doneCount}</span> exercice{s.doneCount > 1 ? "s" : ""}, <span style={mono}>{sets}</span> série{sets > 1 ? "s" : ""} faite{sets > 1 ? "s" : ""}</div>
      </div>
      {left.length > 0 && (
        <div style={{ display: "grid", gap: 8 }}>
          <Eyebrow>Pas fini</Eyebrow>
          {left.map(({ e, i }) => <LinkRow key={i} title={e.nom} note={e.opt ? "en option" : null} value={`${doneCount(e)}/${e.series.length}`} onClick={() => onGo(i)} />)}
        </div>
      )}
      {s.template.withMeta && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
          <div style={{ display: "grid", gap: 6 }}><Eyebrow>Durée</Eyebrow><NumberField value={s.duration} onChange={s.setDurationW} unit="min" inputMode="numeric" label="Durée en minutes" /></div>
          <div style={{ display: "grid", gap: 6 }}><Eyebrow>RPE</Eyebrow><NumberField value={s.rpe} onChange={s.setRpeW} inputMode="numeric" label="RPE sur 10" /></div>
        </div>
      )}
      <Button variant="plain" block onClick={onAdd}><Plus size={18} aria-hidden="true" />Ajouter un exercice</Button>
      <Button variant="plain" block onClick={onBack}>Revenir à la séance</Button>
    </div>
    <div style={{ padding: "10px 16px 16px" }}>
      <Button variant="primary" block style={{ minHeight: 60, fontSize: 18 }} onClick={s.validate}><Check size={22} strokeWidth={3} aria-hidden="true" />Valider la séance</Button>
    </div>
  </>);
}

export function SessionFocus({ s, onList, onLeave }) {
  const { type, exos, open, timer, light, painRed, adaptation } = s;
  const [sheet, setSheet] = useState(null); // « more » | « add » | « adapt »
  const [finish, setFinish] = useState(false);
  const [sel, setSel] = useState(null); // série choisie à la main : `ei-si`
  const drag = useRef(null);

  const show = (i) => { setSel(null); setFinish(false); if (i !== open) s.openExo(i); };
  useEffect(() => { show(focusStart(exos, open)); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // `open` vaut -1 après le retrait d'un exercice : retour à celui qui vient.
  const ei = exos[open] ? open : focusStart(exos, open);
  const e = exos[ei];
  const complete = isComplete(e);
  const picked = sel?.startsWith(`${ei}-`) ? Number(sel.split("-")[1]) : -1;
  const si = e.series[picked] ? picked : e.series.findIndex((x) => !x.fait);
  const cur = e.series[si];
  const kg = showsWeight(type, e);
  const time = e.mode === "temps";
  const recs = painRed || light ? new Set() : s.recordIdx(e);
  const mate = partnerOf(type, exos, ei);
  const next = nextExo(exos, ei);
  const beside = ei + 1 < exos.length ? ei + 1 : null;
  const skip = e.opt && !doneCount(e); // option pas commencée : « Passer » à la place du nom suivant
  const still = stillOf(e.nom);
  const note = notePreview(s.notes[e.nom] || "");
  const rank = (j) => e.series.slice(0, j + 1).filter((x) => x.leg === e.series[j].leg).length;
  const setName = (j) => `${e.series[j].leg ? `${SIDE[e.series[j].leg].toLowerCase()}, ` : ""}série ${rank(j)}`;

  const press = () => {
    const was = cur.fait;
    s.toggle(ei, si);
    setSel(null);
    if (was) return;
    const after = exos.map((x, i) => (i !== ei ? x : { ...x, series: x.series.map((y, j) => (j !== si ? y : { ...y, fait: true })) }));
    const to = afterSet({ type, exos: after, ei, light });
    if (to !== ei) s.openExo(to);
    else if (light && nextExo(after, ei) == null) setFinish(true);
  };
  const hold = () => { const n = parseSecs(e.target); restTimer.start(n, e.nom, holdAnnouncement()); s.recordLast(ei, n); };
  const closeSheet = () => { setSheet(null); s.setSubOpen(null); s.setAddOpen(false); s.setAddQuery(""); };
  const openAdd = () => { setSheet("add"); s.setAddOpen(true); };
  // Remplacé, ajouté ou retiré : la feuille se ferme, l'écran montre le résultat.
  const sig = `${exos.length}|${e.nom}`;
  const before = useRef(sig);
  useEffect(() => { if (before.current !== sig) { before.current = sig; if (sheet) { closeSheet(); setFinish(false); } } }, [sig]); // eslint-disable-line react-hooks/exhaustive-deps
  const adapted = adaptation && (adaptation.retires.length > 0 || adaptation.notes.length > 0 || exos.some((x) => x.adapte || x.conseil || x.soin));

  const lastText = !kg
    ? e.last ? `Dernière fois : ${e.last.val || "—"}${time ? " s" : " reps"}` : "Première fois"
    : e.last ? `Dernière fois : ${e.last.poids || "—"} kg × ${e.last.val || "—"}${time ? " s" : ""}` : e.def != null ? `Départ conseillé : ${e.def} kg` : "Première fois";

  return (
    <section aria-label={`Séance ${type}, exercice par exercice`} style={{
      position: "fixed", inset: 0, zIndex: 50, display: "flex", flexDirection: "column", background: T.c.bg, color: T.c.text, fontFamily: T.f.body,
      paddingTop: "var(--safe-area-inset-top, env(safe-area-inset-top, 0px))", paddingBottom: "var(--safe-area-inset-bottom, env(safe-area-inset-bottom, 0px))",
    }}>
      <div style={{ display: "grid", gap: 8, padding: "8px 12px 0", position: "relative", zIndex: 2 }}>
        <div aria-hidden="true" style={{ display: "flex", gap: 3 }}>
          {exos.map((x, i) => (
            <span key={i} style={{ flex: 1, height: 4, borderRadius: 99, background: T.c.raised, overflow: "hidden", outline: i === ei && !finish ? `1px solid ${T.c.text}` : "none", outlineOffset: 1 }}>
              <span style={{ display: "block", height: "100%", width: `${(doneCount(x) / Math.max(1, x.series.length)) * 100}%`, background: T.c.accent }} />
            </span>
          ))}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <IconButton label="Voir toute la liste" style={round} onClick={onList}><List size={22} aria-hidden="true" /></IconButton>
          {adapted
            ? <button type="button" className="p-tap" aria-label="Voir ce que la douleur change à la séance" onClick={() => setSheet("adapt")} style={{ flex: 1, minWidth: 0, minHeight: 48, padding: 0, background: "none", border: "none", fontFamily: "inherit", fontSize: 14, fontWeight: 600, color: WARN, textDecoration: "underline", textUnderlineOffset: 3, ...cut }}>Adaptée · {type} · <span style={mono}>{ei + 1}/{exos.length}</span></button>
            : <span style={{ flex: 1, minWidth: 0, textAlign: "center", fontSize: 14, fontWeight: 600, color: T.c.text2, ...cut }}>{type} · <span style={mono}>{ei + 1}/{exos.length}</span></span>}
          <IconButton label="Réduire la séance" style={round} onClick={onLeave}><ChevronDown size={24} aria-hidden="true" /></IconButton>
        </div>
      </div>

      {finish ? <Finish s={s} onGo={show} onAdd={openAdd} onBack={() => setFinish(false)} /> : (
        <>
          <div style={{ flex: "1 1 0", minHeight: timer.running ? 120 : still ? 150 : 8, position: "relative", marginTop: -52 }}
            onTouchStart={(ev) => { drag.current = ev.touches.length === 1 ? ev.touches[0].clientX : null; }}
            onTouchEnd={(ev) => {
              if (drag.current == null) return;
              const dx = ev.changedTouches[0].clientX - drag.current; drag.current = null;
              if (dx < -60 && ei + 1 < exos.length) show(ei + 1); else if (dx > 60 && ei > 0) show(ei - 1);
            }}>
            {still && (
              <button type="button" aria-label={`Voir le geste en 3D · ${e.nom}`} onClick={() => s.setDemo({ nom: e.nom, consigne: e.consigne, alerte: e.alerte })}
                style={{ position: "absolute", inset: 0, padding: 0, border: "none", background: "radial-gradient(90% 70% at 50% 55%, var(--c-raised), var(--c-bg) 75%)" }}>
                <DemoLive nom={e.nom} paused={timer.running || !!sheet} off={!!s.demo} opacity={timer.running ? 0.35 : 1} />
                {!timer.running && <span style={{ position: "absolute", right: 12, bottom: 8, display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 600, color: T.c.text }}><Rotate3d size={18} aria-hidden="true" />3D</span>}
              </button>
            )}
            {timer.running && (
              <div role="timer" aria-live="off" style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: "0 16px 6px", display: "flex", alignItems: "flex-end", gap: 8 }}>
                <span style={{ flex: 1, minWidth: 0, ...mono, fontSize: "min(var(--t-giant), 17vw)", fontWeight: 800, letterSpacing: "-0.06em", lineHeight: 1, color: T.c.accent }}>{mmss(timer.remaining)}</span>
                <Button variant="plain" onClick={() => restTimer.add(30)} aria-label="Ajouter 30 secondes">+30 s</Button>
                <IconButton label="Mettre le minuteur en pause" size={52} style={round} onClick={() => restTimer.toggle()}><Pause size={22} aria-hidden="true" /></IconButton>
              </div>
            )}
          </div>

          <div style={{ flex: "0 1 auto", minHeight: 0, overflowY: "auto", padding: "10px 16px 0", display: "grid", gap: 10, gridTemplateColumns: "minmax(0, 1fr)" }}>
            {mate >= 0 && (
              <div role="group" aria-label="Superset" style={{ display: "flex", gap: 6 }}>
                {[Math.min(ei, mate), Math.max(ei, mate)].map((i) => (
                  <Chip key={i} on={i === ei} onClick={() => show(i)} style={{ flex: 1, minWidth: 0, minHeight: 48, justifyContent: "center", padding: "0 10px" }}>
                    <span style={cut}>{exos[i].nom.split(" ")[0]} <span style={mono}>{doneCount(exos[i])}/{exos[i].series.length}</span></span>
                  </Chip>
                ))}
              </div>
            )}
            <div style={{ display: "grid", gap: 3 }}>
              <h2 style={{ margin: 0, fontSize: 24, fontWeight: 700, letterSpacing: "-0.02em", lineHeight: 1.15 }}>
                {e.nom}{e.opt && <span style={{ fontSize: 14, fontWeight: 500, color: T.c.text2, letterSpacing: 0 }}> en option</span>}<AdaptBadge e={e} />
              </h2>
              <div style={{ fontSize: 14, color: T.c.text2, lineHeight: 1.4 }}>
                <span style={mono}>{e.scheme}</span> · {lastText}
                {!painRed && !light && s.refRecords[e.nom] && <> · ★ record {setLabel(s.refRecords[e.nom], e.mode)}</>}
              </div>
              {e.consigne && <div className="p-sec" style={{ lineHeight: 1.4 }}>{e.consigne}</div>}
              {note && <div className="p-sec" style={{ color: T.c.text, ...cut }}>Note : {note}</div>}
              {!painRed && !light && !e.adapte && s.plateauByExo[e.nom] && <div style={{ fontSize: 13, color: WARN }}>Plateau depuis {s.plateauByExo[e.nom].sessions} séances</div>}
              {[e.adapte?.raison, e.alerte].filter(Boolean).map((t) => <div key={t} role="note" style={{ fontSize: 14, lineHeight: 1.4, color: WARN }}>{t}</div>)}
              {e.conseil && <div role="note" className="p-sec">{e.conseil}</div>}
            </div>

            <div role="group" aria-label="Séries" style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {e.series.map((x, j) => (
                <button key={j} type="button" className="p-tap" aria-pressed={j === si} onClick={() => setSel(`${ei}-${j}`)}
                  aria-label={`${setName(j)}${x.fait ? `, faite, ${kg ? `${x.poids || 0} kg × ` : ""}${x.val || 0}` : ", à faire"}${recs.has(j) ? ", record" : ""}`}
                  style={{ flex: "1 1 48px", minWidth: 48, minHeight: 48, padding: "0 6px", borderRadius: "var(--r-sm)", border: `2px solid ${j === si ? T.c.text : "transparent"}`, fontFamily: "inherit", fontSize: 13, fontWeight: 700, whiteSpace: "nowrap",
                    background: x.fait ? T.c.accent : T.c.raised, color: x.fait ? T.c.onAccent : T.c.text }}>
                  <span style={mono}>{recs.has(j) && "★ "}{x.fait ? `${kg ? `${x.poids || 0}×` : ""}${x.val || 0}${time ? " s" : ""}` : `${x.leg ?? ""}${rank(j)}`}</span>
                </button>
              ))}
            </div>

            {cur ? (
              <div style={{ display: "grid", gap: 6 }}>
                {cur.leg && <Eyebrow style={{ color: T.c.accent }}>{SIDE[cur.leg]}</Eyebrow>}
                {kg && <Dial label="Poids" unit="kg" value={cur.poids} step={stepOf(e, "poids")} onChange={(v) => s.upd(ei, si, "poids", v)} />}
                <Dial label={time ? "Secondes" : "Répétitions"} unit={time ? "s" : "reps"} value={cur.val} step={stepOf(e, "val")} onChange={(v) => s.upd(ei, si, "val", v)} />
              </div>
            ) : !time && !light && (
              <div style={{ display: "grid", gap: 8, paddingBottom: 6 }}>
                <span style={{ fontSize: 16, fontWeight: 600 }}>Combien de reps te restait-il ?</span>
                <div role="group" aria-label="Reps en réserve" style={{ display: "flex", gap: 6 }}>
                  {[0, 1, 2, 3].map((v) => <Chip key={v} on={e.rir === v} onClick={() => s.setRirOf(ei, v)} style={{ flex: 1, minHeight: 56, justifyContent: "center" }}><span style={{ ...mono, fontSize: 18 }}>{v === 3 ? "3+" : v}</span></Chip>)}
                </div>
              </div>
            )}
          </div>

          <div style={{ padding: "10px 16px 8px", display: "grid", gap: 4, gridTemplateColumns: "minmax(0, 1fr)" }}>
            <div style={{ display: "flex", gap: 8 }}>
              {time && cur && !cur.fait && <Button variant="plain" style={{ minHeight: 60 }} onClick={hold}><Timer size={20} aria-hidden="true" />{parseSecs(e.target)} s</Button>}
              {cur
                ? <Button variant={cur.fait ? "plain" : "primary"} style={{ flex: 1, minHeight: 60, fontSize: 18 }} onClick={press}>{cur.fait ? <><RotateCcw size={20} aria-hidden="true" />Décocher la série</> : <><Check size={22} strokeWidth={3} aria-hidden="true" />Valider la série</>}</Button>
                : <Button variant="primary" style={{ flex: 1, minWidth: 0, minHeight: 60, fontSize: 18 }} onClick={() => (next == null ? setFinish(true) : show(next))}><span style={cut}>{next == null ? "Terminer la séance" : `Suivant : ${exos[next].nom}`}</span></Button>}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <IconButton label="Exercice précédent" disabled={ei === 0} style={{ border: "none", background: "none" }} onClick={() => show(ei - 1)}><ChevronLeft size={22} aria-hidden="true" /></IconButton>
              <button type="button" className="p-tap" onClick={() => setSheet("more")} style={{ flex: "0 0 auto", minHeight: 48, padding: "0 6px", background: "none", border: "none", color: T.c.text2, fontFamily: "inherit", fontSize: 14, fontWeight: 600 }}>Remplacer et plus</button>
              <button type="button" className="p-tap" onClick={() => (beside == null ? setFinish(true) : show(beside))} aria-label={beside == null ? "Terminer la séance" : `Passer à ${exos[beside].nom}`}
                style={{ flex: 1, minWidth: 0, minHeight: 48, padding: 0, background: "none", border: "none", color: T.c.text2, fontFamily: "inherit", fontSize: 14, display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 4 }}>
                <span style={{ ...cut, ...(skip ? { color: T.c.text, fontWeight: 700 } : {}) }}>{skip ? "Passer" : beside == null ? "Terminer" : exos[beside].nom}</span><ChevronRight size={18} aria-hidden="true" style={{ flexShrink: 0 }} />
              </button>
            </div>
          </div>
        </>
      )}

      {sheet === "more" && (
        <Sheet title={e.nom} onClose={closeSheet}>
          <AdaptReason e={e} onRestore={() => { s.restoreAt(ei); closeSheet(); }} />
          <Substitute s={s} e={e} ei={ei} />
          <ExoNote nom={e.nom} text={s.notes[e.nom] || ""} onChange={(t) => s.setNote(e.nom, t)} />
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
            {(e.perLeg ? ["G", "D"] : [null]).map((leg) => <SetButtons key={leg ?? "x"} s={s} e={e} ei={ei} leg={leg} />)}
          </div>
          {!time && !timer.running && <Button variant="plain" block onClick={() => { restTimer.start(e.rest, e.nom, restAnnouncement(exos, ei, -1)); s.recordLast(ei, e.rest); closeSheet(); }}><Play size={18} aria-hidden="true" />Lancer le repos, {e.rest} s</Button>}
          <RestPanel s={s} />
          <div style={{ display: "grid", gap: 8 }}><Eyebrow>Dernières séances</Eyebrow><History s={s} e={e} /></div>
          {e.added && !doneCount(e) && <Button variant="plain" block onClick={() => { s.dropExercise(ei); closeSheet(); }}><X size={18} aria-hidden="true" />Retirer cet exercice de la séance</Button>}
          <div style={{ display: "grid", gap: 8 }}>
            {adapted && <LinkRow title="Séance adaptée" note="Ce qui a été retiré, ou tout remettre" style={{ background: T.c.raised }} onClick={() => setSheet("adapt")} />}
            <LinkRow title="Ajouter un exercice" style={{ background: T.c.raised }} onClick={openAdd} />
            <LinkRow title="Terminer la séance" style={{ background: T.c.raised }} onClick={() => { closeSheet(); setFinish(true); }} />
          </div>
        </Sheet>
      )}
      {sheet === "adapt" && <Sheet title="Séance adaptée" onClose={closeSheet}>
        {exos.map((x, i) => (x.adapte || x.soin) && <LinkRow key={i} title={x.nom} note={x.soin ? "Soin ajouté" : x.adapte.raison ?? "Adapté"} style={{ background: T.c.raised }} onClick={() => { closeSheet(); show(i); }} />)}
        <AdaptBanner {...{ adaptation, exos }} onRestore={s.restoreRemovedExo} onAll={s.restoreWhole} />
      </Sheet>}
      {sheet === "add" && <Sheet title="Ajouter un exercice" onClose={closeSheet}><AddExercise s={s} /></Sheet>}
    </section>
  );
}
