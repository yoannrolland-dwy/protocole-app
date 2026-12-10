// Extrait d'App.jsx le 25/10/2026 (chantier U, étape U0) ; rendu v2 à l'étape 6 d'U3 via
// design/compat.jsx (mêmes primitives, valeurs v2), polices écrites en dur remontées à 12-13 px.
import { useMemo } from "react";
import { muscleVolume, MUSCLE_STATE_LABELS } from "@rawcare/core/volume";
import { C, Card, Label, Body } from "../../design/compat.jsx";
import { sayStable } from "../../lib/jeffrey.js";

// Carte « Volume · 7 jours » (onglet Séances, chantier T2). Lecture seule, dérivée de
// `trainingLog` — aucune donnée nouvelle. Depuis le 10/12/2026 (cadrage
// docs/suivi-jeffrey/2026-12-10-semaine-et-reperes-muscles.md), CHAQUE muscle qui a une zone porte
// un verdict : « top » (accent), « pas assez » (ambre) ou « beaucoup » (atténué, une information,
// pas une alerte) ; coiffe, core et avant-bras n'affichent que le compte. Ischios et fessiers
// sont regroupés. Biceps et triceps comptent aussi le travail indirect (tirages, développés) à
// ½ série, détaillé sous le nom (30/10/2026). L'escalade, sans séries notées, est citée à part.
const zoneText = (z) => (z.max != null ? `${z.min}-${z.max}` : `${z.min}+`);

export function VolumeCard({ training }) {
  const { muscles, escalade_seances } = useMemo(() => muscleVolume(training), [training]);
  const statusColor = (st) => (st === "top" ? C.accent : st === "pas_assez" ? C.warn : C.muted);
  const any = muscles.some((m) => m.series > 0);
  return (
    <Card style={{ padding: "13px 14px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: any ? 8 : 4 }}>
        <Label style={{ letterSpacing: 1.5 }}>Volume · 7 jours</Label>
        <span style={{ fontFamily: C.mono, fontSize: 12, color: C.dim }}>séries cochées / zone</span>
      </div>
      {muscles.map((m) => (
        <div key={m.muscle} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 0", borderTop: `1px solid ${C.divider}` }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8, minWidth: 0, flexWrap: "wrap" }}>
            <Body style={{ fontSize: 12, color: m.prioritaire ? C.text : C.muted, fontWeight: m.prioritaire ? 600 : 400 }}>{m.libelle}</Body>
            {m.etat && <span style={{ fontSize: 12, color: statusColor(m.etat) }}>{MUSCLE_STATE_LABELS[m.etat]}</span>}
            {m.indirect > 0 && (
              <span style={{ fontSize: 12, color: C.dim }}>
                {m.direct} + ½ × {m.indirect} {m.muscle === "triceps" ? "développés" : "tirages"}
              </span>
            )}
          </div>
          <span style={{ fontFamily: C.mono, fontSize: 13, fontWeight: 800, color: m.etat ? statusColor(m.etat) : C.muted, whiteSpace: "nowrap" }}>
            {String(m.series).replace(".", ",")}{m.zone ? <span style={{ fontSize: 12, fontWeight: 400, color: C.dim }}> / {zoneText(m.zone)}</span> : null}
          </span>
        </div>
      ))}
      {escalade_seances > 0 && (
        <div style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderTop: `1px solid ${C.divider}` }}>
          <Body style={{ fontSize: 12, color: C.muted }}>Escalade</Body>
          <span style={{ fontSize: 12, color: C.dim }}>{escalade_seances} séance{escalade_seances > 1 ? "s" : ""}, pas comptée en séries</span>
        </div>
      )}
      {!any && <Body style={{ fontSize: 12, color: C.dim, marginTop: 8 }}>{sayStable("noVolume")}</Body>}
    </Card>
  );
}
