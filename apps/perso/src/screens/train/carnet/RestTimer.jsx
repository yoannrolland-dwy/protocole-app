// Minuteur du carnet (lot 2a, 23/12/2026) : sorti tel quel de MuscuLogger.jsx.
import { Play, Pause, RotateCcw } from "lucide-react";
import { T } from "../../../design/tokens.js";
import { Panel, Button, IconButton, Chip } from "../../../design/primitives.jsx";
import { mmss } from "../../../lib/helpers.js";
import { restTimer } from "../../../lib/restTimer.js";
import { restAnnouncement, genericAnnouncement } from "../../../lib/restSpeech.js";
import { mono } from "./style.js";

// Pendant le décompte : fixé en haut du carnet, gros chiffres, Pause et +30 s.
export function RestBand({ s }) {
  const { timer } = s;
  if (!timer.running) return null;
  return (
    <div style={{
      position: "sticky", top: -14, zIndex: 6, margin: "0 -16px", padding: "8px 16px",
      display: "flex", alignItems: "center", gap: 8, background: T.c.accentRow, borderBottom: `1px solid ${T.c.accentLine}`,
    }} role="timer" aria-live="off">
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="p-label" style={{ color: T.c.accent, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>Repos{timer.label ? ` · ${timer.label}` : ""}</div>
        <div style={{ ...mono, fontSize: 40, fontWeight: 800, lineHeight: 1.05, color: T.c.accent }}>{mmss(timer.remaining)}</div>
      </div>
      <Button variant="plain" onClick={() => restTimer.add(30)} aria-label="Ajouter 30 secondes">+30 s</Button>
      <IconButton label="Mettre le minuteur en pause" tone="accent" size={52} onClick={() => restTimer.toggle()}>
        <Pause size={22} aria-hidden="true" />
      </IconButton>
    </div>
  );
}

// Au repos : à sa place (défile avec la page), avec les durées (PAS de 2:30, retiré exprès).
export function RestPanel({ s }) {
  const { timer, open, exos, openName, recordLast } = s;
  if (timer.running) return null;
  return (
    <Panel>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{ ...mono, fontSize: 28, fontWeight: 700, flex: 1, minWidth: 0 }}>{mmss(timer.remaining)}</span>
        <IconButton label="Remettre le minuteur à zéro" onClick={() => restTimer.set(timer.secs)}><RotateCcw size={20} aria-hidden="true" /></IconButton>
        <Button variant="primary" onClick={() => restTimer.toggle(openName(), open >= 0 ? restAnnouncement(exos, open, -1) : genericAnnouncement())}><Play size={18} aria-hidden="true" />Lancer</Button>
      </div>
      <div style={{ display: "flex", gap: 6 }}>
        {[120, 90, 60, 45, 30].map((s) => (
          <Chip key={s} on={timer.secs === s} onClick={() => { restTimer.set(s); if (open !== -1) recordLast(open, s); }}
            // minWidth 0 (27/10/2026) : sans ça, 5 × 48 px ne rétrécissaient pas et, avec la
            // police d'Android agrandie, élargissaient tout le carnet (défilement horizontal).
            style={{ flex: 1, minWidth: 0, justifyContent: "center", padding: 0 }}>
            <span style={mono}>{mmss(s)}</span>
          </Chip>
        ))}
      </div>
    </Panel>
  );
}
