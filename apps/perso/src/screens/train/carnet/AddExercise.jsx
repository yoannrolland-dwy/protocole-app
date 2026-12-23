// Ajouter un exercice déjà dans l'application (31/10/2026), classé par muscle. Sorti tel quel de
// MuscuLogger.jsx (lot 2a, 23/12/2026).
import { Plus, Search, X } from "lucide-react";
import { T } from "../../../design/tokens.js";
import { Panel, Eyebrow, Button, IconButton, TextField } from "../../../design/primitives.jsx";
import { sayStable } from "../../../lib/jeffrey.js";
import { mono } from "./style.js";

export function AddExercise({ s }) {
  const { addOpen, setAddOpen, addQuery, setAddQuery, addGroups, addExercise } = s;
  if (!addOpen) {
    return (
      <Button variant="outline" block onClick={() => setAddOpen(true)}>
        <Plus size={18} aria-hidden="true" />Ajouter un exercice
      </Button>
    );
  }
  return (
    <Panel style={{ gap: 10 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <Eyebrow style={{ flex: 1 }}>Ajouter un exercice</Eyebrow>
        <IconButton label="Fermer l'ajout d'exercice" size={44} onClick={() => { setAddOpen(false); setAddQuery(""); }}>
          <X size={18} aria-hidden="true" />
        </IconButton>
      </div>
      <TextField value={addQuery} onChange={setAddQuery} placeholder="Chercher un exercice ou un muscle" label="Chercher un exercice" icon={Search} />
      {addGroups.length ? addGroups.map((g) => (
        <div key={g.groupe} style={{ display: "grid" }}>
          <Eyebrow style={{ color: T.c.accent, padding: "6px 0 2px" }}>{g.label}</Eyebrow>
          {g.items.map((c) => (
            <button key={c.n} type="button" className="p-tap" onClick={() => addExercise(c)} style={{
              display: "flex", alignItems: "center", gap: 10, minHeight: 52, padding: "6px 2px",
              background: "none", border: "none", borderBottom: `1px solid ${T.c.lineSoft}`, textAlign: "left", color: T.c.text, fontFamily: "inherit",
            }}>
              <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 600 }}>{c.n}</span>
              <span style={{ ...mono, fontSize: 13, color: T.c.text2, whiteSpace: "nowrap" }}>{c.ex.hsr ? "HSR" : `${c.ex.s} × ${c.ex.r}`}</span>
              <Plus size={18} aria-hidden="true" color={T.c.accent} />
            </button>
          ))}
        </div>
      )) : <div className="p-sec">{sayStable("noExerciseMatch")}</div>}
    </Panel>
  );
}
