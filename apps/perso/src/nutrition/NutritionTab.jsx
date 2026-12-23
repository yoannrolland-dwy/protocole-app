// Onglet Nutrition — journal alimentaire interne (M1 du chantier du 01/08/2026).
//
// BASCULE M6 (02/08/2026) : `foodLog` alimente désormais `macroLog` (voir l'effet de
// dérivation plus bas et `deriveMacroLog` dans foodStore.js) — la face Analyser, le Coach
// IA et le widget reflètent donc directement ce qui est loggé ici, sans code
// supplémentaire de leur côté. La lecture nutrition/eau depuis Health Connect est coupée
// (healthSync.js) : `foodLog` est l'unique écrivain des macros au quotidien désormais.
//
// Design system v2 (chantier U, U3 étape 2, 25/10/2026) : primitives de design/primitives.jsx,
// texte 12 px minimum, cibles de 48 px. Ajouts de cette étape : flèches veille/lendemain,
// 3 habituels du repas en un tap (+ Annuler 5 s), « Comme hier » à cocher, ligne du journal
// modifiable au clavier numérique (Entrée = Enregistrer).

import React, { useState, useMemo, useEffect, useRef } from "react";
import { Plus, Trash2, ChevronDown, ChevronRight, ChevronLeft, Droplet, Search, Check, History, ScanBarcode, Camera, Ellipsis } from "lucide-react";
import { Capacitor } from "@capacitor/core";
import { today, fmt, longDate, upsert, shiftDateKey } from "../ui.jsx";
import { T, COLORS } from "../design/tokens.js";
import { progressColor, MACRO_KIND } from "../lib/progress.js";
import { Panel, Eyebrow, Button, IconButton, Chip, NumberField, LinkRow, Sheet } from "../design/primitives.jsx";
import {
  MEALS, useFoodLog, makeEntry, amounts, entriesFor, totals, isQuickRef, newQuickRef,
  copySourceCandidates, copyEntries, syncMacroLog, suggestions, pinsForMeal, mutedForMeal, allMealPins, alcoholOf,
} from "./foodStore.js";
import FoodSearch from "./FoodSearch.jsx";
import RecipesPanel from "./RecipesPanel.jsx";
import FoodsPanel from "./FoodsPanel.jsx";
import { Faces } from "../components/Faces.jsx";
import { TABBAR_H } from "../components/TabBar.jsx";
import { NUTRITION_SUBS, faceOf } from "../lib/navigation.js";
import { mealNow } from "../lib/mealNow.js";
import { BalanceView } from "./BalanceView.jsx";
import { DepenseView, CaloriesView } from "../screens/perf/PerformanceTab.jsx";
import { say, sayStable } from "../lib/jeffrey.js";
import { waterTargetFor } from "@rawcare/core/targets";

// Cibles PROTOCOLE (protein/carbs/fat/fiber) → noms internes du module (prot/gluc/lip/fib).
const TARGET_KEY = { prot: "protein", gluc: "carbs", lip: "fat", fib: "fiber" };
const MACRO_NAME = { prot: "Protéines", gluc: "Glucides", lip: "Lipides", fib: "Fibres" };
const HABITS_SHOWN = 4;
const ADD_BAR_H = 68;

// Deux faces (piste B, 23/12/2026) : Agir (le journal ; Recettes et Mes aliments s'ouvrent par
// « Autres façons d'ajouter ») et Analyser (BalanceView, puis Dépense et Calories en détail). La
// dernière page ouverte est retenue pendant la session.
//
// Journal refait au lot 4 : ce qu'il reste en grand, UN repas ouvert (lib/mealNow.js), les autres en
// une ligne, et la barre d'ajout sous le pouce, qui ajoute toujours au repas ouvert.
let lastNutritionTab = "journal";

const n0 = (x) => Math.round(x);
const n1 = (x) => Math.round(x * 10) / 10;
const mono = { fontFamily: T.f.num, fontVariantNumeric: "tabular-nums" };

const roundBtn = { borderRadius: "var(--r-pill)", background: T.c.raised, color: T.c.text, borderColor: "transparent" };
const sheetRow = { background: T.c.raised, borderRadius: "var(--r-md)" };

function Bar({ pct, color = T.c.accent, h = 6 }) {
  return (
    <div style={{ background: T.c.raised, borderRadius: 99, height: h, overflow: "hidden" }}>
      <div style={{ background: color, width: `${Math.max(0, Math.min(100, pct))}%`, height: "100%", borderRadius: 99 }} />
    </div>
  );
}

function EntryRow({ e, onUpdate, onRemove, corrected = false }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState(String(e.q));
  const [meal, setMeal] = useState(e.meal);
  const a = amounts(e);
  // Alcool (26/11/2026, demande de Yoann) : grammes et kcal, seulement s'il y en a.
  const alc = alcoholOf(e);
  // Une saisie libre stocke la portion telle quelle (q = 100) : proposer d'en changer les
  // grammes n'aurait aucun sens. Le repas, en revanche, reste modifiable dans tous les cas.
  const isQuick = isQuickRef(e.ref);
  const qNum = Number(q);
  const valid = isQuick || (Number.isFinite(qNum) && qNum > 0);
  const changed = meal !== e.meal || (!isQuick && qNum !== e.q);
  const commit = () => { if (!changed || !valid) return; onUpdate(e.id, { q: isQuick ? e.q : qNum, meal }); setOpen(false); };
  const toggle = () => { if (!open) { setQ(String(e.q)); setMeal(e.meal); } setOpen(!open); };
  return (
    <div style={{ borderBottom: `1px solid ${T.c.lineSoft}` }}>
      <button type="button" className="p-tap" onClick={toggle} aria-expanded={open}
        style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", minHeight: 56, padding: "8px 0",
          background: "none", border: "none", color: T.c.text, textAlign: "left", fontFamily: "inherit" }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          {/* Astérisque accent = valeurs corrigées à la main (V6). Une correction
              rétroactive ne doit jamais être invisible sur les lignes qu'elle modifie. */}
          <div style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.3 }}>
            {e.name}{corrected && <span title="valeurs corrigées" style={{ color: T.c.accent, fontWeight: 800 }}> *</span>}
          </div>
          <div style={{ ...mono, display: "flex", flexWrap: "wrap", columnGap: 10, marginTop: 3, fontSize: 13, color: T.c.text2 }}>
            <span>{isQuick ? "portion" : `${e.q} g`}</span>
            <span>P{a.prot ?? "—"}</span><span>G{a.gluc ?? "—"}</span><span>L{a.lip ?? "—"}</span><span>Fib{a.fib ?? "—"}</span>
            {alc && <span>Alcool {alc.g} g · {alc.kcal} kcal</span>}
          </div>
        </div>
        <span style={{ ...mono, fontSize: 16, fontWeight: 700, color: T.c.accent }}>{a.kcal ?? "—"}</span>
        {open ? <ChevronDown size={18} color={T.c.muted} aria-hidden="true" /> : <ChevronRight size={18} color={T.c.muted} aria-hidden="true" />}
      </button>
      {open && (
        <div style={{ padding: "4px 0 14px", display: "grid", gap: 12 }}>
          {!isQuick && (
            <div style={{ display: "grid", gap: 6 }}>
              <Eyebrow>Quantité</Eyebrow>
              <NumberField value={q} onChange={setQ} unit="g" step={10} min={1} inputMode="numeric"
                label="Quantité en grammes" onEnter={commit} />
            </div>
          )}
          <div style={{ display: "grid", gap: 6 }}>
            <Eyebrow>Repas</Eyebrow>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {MEALS.map((m) => <Chip key={m.key} on={meal === m.key} onClick={() => setMeal(m.key)}>{m.label}</Chip>)}
            </div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <Button variant="primary" style={{ flex: 1 }} disabled={!changed || !valid} onClick={commit}>Enregistrer</Button>
            <IconButton label={`Supprimer ${e.name}`} tone="danger" size={52} onClick={() => onRemove(e.id)}>
              <Trash2 size={20} aria-hidden="true" />
            </IconButton>
          </div>
        </div>
      )}
    </div>
  );
}

// "Copier un repas" (M4) : liste des jours qui ont déjà ce repas rempli, tap = copie
// immédiate. Panneau inline (pas une feuille plein écran) — c'est un choix rapide parmi
// peu d'options, pas une recherche.
function CopyPanel({ candidates, onPick, onClose }) {
  return (
    <div style={{ display: "grid", gap: 4 }}>
      <Eyebrow>Copier depuis le…</Eyebrow>
      {candidates.length === 0 ? (
        <div className="p-sec" style={{ padding: "8px 0" }}>{sayStable("noOtherDay")}</div>
      ) : candidates.map((c) => (
        <button key={c.date} type="button" className="p-tap" onClick={() => onPick(c.date)} style={{
          display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, minHeight: 52,
          padding: "0 4px", background: "none", border: "none", borderBottom: `1px solid ${T.c.lineSoft}`,
          color: T.c.text, fontFamily: "inherit", fontSize: 15, textAlign: "left",
        }}>
          <span>{fmt(c.date)}</span>
          <span style={{ ...mono, fontSize: 13, color: T.c.text2 }}>
            {c.count} aliment{c.count > 1 ? "s" : ""} · {c.kcal} kcal{c.missing > 0 ? " +?" : ""}
          </span>
        </button>
      ))}
      <Button variant="plain" block onClick={onClose} style={{ marginTop: 6 }}>Annuler</Button>
    </div>
  );
}

// « Comme hier » (U3 étape 2, demande de Yoann) : le même repas de la veille, chaque aliment
// coché au départ — on décoche ce qu'on ne reprend pas, puis on ajoute. Comme CopyPanel,
// n'AJOUTE que des lignes, ne remplace jamais rien.
function YesterdayPanel({ entries, onConfirm, onClose }) {
  const [kept, setKept] = useState(() => new Set(entries.map((e) => e.id)));
  const toggle = (id) => { const n = new Set(kept); if (n.has(id)) n.delete(id); else n.add(id); setKept(n); };
  const chosen = entries.filter((e) => kept.has(e.id));
  const kcal = n0(totals(chosen).kcal);
  return (
    <div style={{ display: "grid", gap: 4 }}>
      <Eyebrow>Hier · décoche ce que tu ne reprends pas</Eyebrow>
      {entries.map((e) => {
        const on = kept.has(e.id);
        const a = amounts(e);
        return (
          <button key={e.id} type="button" role="checkbox" aria-checked={on} className="p-tap p-check" onClick={() => toggle(e.id)}>
            <span className="p-check__box">{on && <Check size={18} strokeWidth={3} aria-hidden="true" />}</span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: "block", fontWeight: 600 }}>{e.name}</span>
              <span style={{ ...mono, display: "block", fontSize: 13, color: on ? T.c.text2 : T.c.muted }}>
                {isQuickRef(e.ref) ? "portion" : `${e.q} g`} · {a.kcal ?? "—"} kcal
              </span>
            </span>
          </button>
        );
      })}
      <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
        <Button variant="primary" style={{ flex: 1 }} disabled={!chosen.length} onClick={() => onConfirm(chosen)}>
          {chosen.length ? `Ajouter ${chosen.length} · ${kcal} kcal` : "Rien de coché"}
        </Button>
        <Button variant="plain" onClick={onClose}>Annuler</Button>
      </div>
    </div>
  );
}

// Dupliquer la journée affichée vers une autre date (M4, sens inverse de CopyPanel :
// ici on part du jour courant pour choisir où COLLER, plutôt que de choisir d'où TIRER).
// Fusion, jamais d'écrasement : copyEntries ne fait qu'AJOUTER des lignes, ce qui suffit
// à garantir qu'un aliment déjà présent sur le jour cible n'est jamais touché.
function DuplicatePanel({ entries, date, onConfirm, onClose }) {
  const [checked, setChecked] = useState(
    () => new Set(MEALS.filter((m) => entries.some((e) => e.meal === m.key)).map((m) => m.key)),
  );
  const [target, setTarget] = useState("");
  const allChecked = checked.size === MEALS.length;
  const toggle = (key) => {
    const next = new Set(checked);
    if (next.has(key)) next.delete(key); else next.add(key);
    setChecked(next);
  };
  const count = entries.filter((e) => checked.has(e.meal)).length;
  const canConfirm = target && target !== date && checked.size > 0;

  return (
    <div style={{ display: "grid", gap: 10 }}>
      <Eyebrow>Repas à copier</Eyebrow>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {MEALS.map((m) => <Chip key={m.key} on={checked.has(m.key)} onClick={() => toggle(m.key)}>{m.label}</Chip>)}
        <Chip on={allChecked} onClick={() => setChecked(allChecked ? new Set() : new Set(MEALS.map((m) => m.key)))}>Toute la journée</Chip>
      </div>
      <Eyebrow>Vers le</Eyebrow>
      <input type="date" value={target} onChange={(e) => setTarget(e.target.value)} className="p-field" aria-label="Date de destination" />
      <div className="p-sec">
        {count} aliment{count > 1 ? "s" : ""} {count > 1 ? "seront ajoutés" : "sera ajouté"} au jour choisi — l'existant n'est jamais remplacé.
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <Button variant="primary" style={{ flex: 1 }} disabled={!canConfirm} onClick={() => onConfirm([...checked], target)}>Copier</Button>
        <Button variant="plain" onClick={onClose}>Annuler</Button>
      </div>
    </div>
  );
}

// Bandeau « Ajouté · Annuler » (5 s) pour les ajouts en un tap : un doigt qui glisse sur un
// habituel ne doit pas obliger à rouvrir la ligne pour la supprimer. Fixé juste au-dessus
// de la barre d'onglets (TABBAR_H + zone système).
function UndoBar({ undo, onUndo }) {
  // La bulle Jeffrey (J1.3) remonte de cette hauteur pour ne jamais cacher « Annuler ».
  useEffect(() => {
    const root = document.documentElement.style;
    if (undo) root.setProperty("--undo-bar-h", "68px"); else root.removeProperty("--undo-bar-h");
    return () => root.removeProperty("--undo-bar-h");
  }, [!!undo]);
  if (!undo) return null;
  return (
    <div role="status" style={{
      position: "fixed", left: 12, right: 12, zIndex: 40,
      bottom: `calc(${TABBAR_H + ADD_BAR_H}px + 8px + var(--session-bar-h, 0px) + var(--safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)))`,
      display: "flex", alignItems: "center", gap: 10, padding: "6px 6px 6px 14px",
      background: T.c.raised, border: `1px solid ${T.c.accent}`, borderRadius: 14,
      boxShadow: "0 8px 24px rgba(0,0,0,.5)", fontFamily: T.f.body,
    }}>
      <Check size={18} color={T.c.accent} aria-hidden="true" />
      <span style={{ flex: 1, minWidth: 0, fontSize: 14, color: T.c.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{undo.text}</span>
      <Button variant="outline" onClick={onUndo} style={{ minHeight: 44 }}>Annuler</Button>
    </div>
  );
}

export default function NutritionTab({ targetsFor, macros, save, training, ai, targets, weight, phase, palier, onApplyPalier, ask, onAsked }) {
  const [date, setDate] = useState(today());
  const [sub, setSubState] = useState(ask?.sub ?? lastNutritionTab);
  const setSub = (k) => { lastNutritionTab = k; setSubState(k); };
  // Page demandée par une tuile (Bord, widget), même si Nutrition est déjà ouverte.
  useEffect(() => { if (ask) { setSub(ask.sub); onAsked?.(); } }, [ask]); // eslint-disable-line react-hooks/exhaustive-deps
  const [openMeal, setOpenMeal] = useState(null);
  // Distinct de openMeal : "Macro rapide" ouvre la même feuille mais directement sur la
  // saisie libre, sans passer par la recherche — c'est justement la recherche qu'on
  // veut éviter pour un ajout rapide de macros sans aliment précis en tête.
  const [quickAdd, setQuickAdd] = useState(false);
  // Scanner direct (31/10/2026, demande de Yoann) : ouvre la même feuille et lance le scan
  // tout de suite ; annulé, on reste sur la recherche.
  const [scanFirst, setScanFirst] = useState(false);
  // Photo d'un plat directe (04/11/2026, demande de Yoann), même principe que le scan.
  const [photoFirst, setPhotoFirst] = useState(false);
  const [copyMeal, setCopyMeal] = useState(null);
  const [yesterdayMeal, setYesterdayMeal] = useState(null);
  const [duplicating, setDuplicating] = useState(false);
  const [more, setMore] = useState(false); // feuille « Autres façons d'ajouter »
  const [picked, setPicked] = useState(null); // repas ouvert à la main, pour le jour affiché
  const [allHabits, setAllHabits] = useState(false);
  const [undo, setUndo] = useState(null); // { ids, text }
  const undoTimer = useRef(null);
  const food = useFoodLog();

  // BASCULE M6 : recalcule les totaux macroLog pour CHAQUE date présente dans foodLog à
  // chaque changement du journal, quelle que soit la date affichée à l'écran — une
  // copie/duplication peut très bien modifier un autre jour que celui-ci ("Dupliquer
  // cette journée" cible explicitement une AUTRE date). deriveMacroLog ne renvoie que les
  // dates qui ont des entrées, jamais la liste complète : un jour qui n'existe que dans
  // l'historique Cronometer (avant le module) n'est donc jamais recalculé ni écrasé.
  // Comparaison avant écriture pour ne déclencher un save.macros que si quelque chose a
  // réellement changé (évite une boucle de re-render/écriture à chaque frappe).
  // Jour vidé de ses aliments (audit du 10/11/2026, point 6) : une date VUE dans le journal pendant
  // que l'onglet est ouvert, puis absente, perd ses totaux (l'eau reste). `syncMacroLog` (cœur).
  const seenDates = useRef(new Set());
  useEffect(() => {
    if (!food.ready) return;
    const r = syncMacroLog(macros, food.log, [...seenDates.current]);
    seenDates.current = new Set(food.log.map((e) => e.date));
    if (r.changed) save.macros(r.macros);
    // food.log et macros suffisent à déterminer si une dérivation est nécessaire ; save
    // est stable (vient de App.jsx), l'omettre évite une boucle de dépendances inutile.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [food.log, food.ready, macros]);

  useEffect(() => () => clearTimeout(undoTimer.current), []);
  const offerUndo = (ids, text) => {
    clearTimeout(undoTimer.current);
    setUndo({ ids, text });
    undoTimer.current = setTimeout(() => setUndo(null), 5000);
  };
  const runUndo = () => {
    if (!undo) return;
    food.removeMany(undo.ids);
    clearTimeout(undoTimer.current);
    setUndo(null);
  };

  const dayEntries = useMemo(() => entriesFor(food.log, date), [food.log, date]);
  const t = useMemo(() => totals(dayEntries), [dayEntries]);
  const yesterday = shiftDateKey(date, -1);
  const yesterdayEntries = useMemo(() => entriesFor(food.log, yesterday), [food.log, yesterday]);

  const tg = targetsFor(date);
  // Fibres comptées (2 kcal/g, règlement UE 1169/2011) : sans ça, la cible était
  // systématiquement sous-évaluée par rapport aux calories réelles consommées (qui, elles,
  // comptent déjà les fibres via la table CIQUAL) — corrigé le 05/08/2026.
  const kcalTarget = Math.round(tg.protein * 4 + tg.carbs * 4 + tg.fat * 9 + (tg.fiber ?? 0) * 2);
  const left = kcalTarget - t.kcal;

  // Eau : PAS une donnée du module Nutrition. `macroLog.water` existe déjà (saisie
  // manuelle + synchro Health Connect via runHealthSync dans App.jsx) — on l'affiche
  // simplement ici aussi, pour éviter d'avoir à changer d'onglet, sans dupliquer ni
  // déplacer la donnée. Même cible que partout (dont le bonus basket +0,5 L, `waterTargetFor`, porté par
  // targetsFor via targetsForDate).
  const curMacro = macros.find((m) => m.date === date) || {};
  const water = curMacro.water ?? 0;
  const basketDay = training.some((tr) => tr.type === "Basket" && tr.date === date);
  const waterTgt = waterTargetFor(tg.water, basketDay);
  const kcalColor = progressColor(t.kcal, kcalTarget, "limit");
  const waterColor = progressColor(water, waterTgt, "goal");
  const addWater = (ml) => {
    const next = Math.max(0, (macros.find((m) => m.date === date)?.water ?? 0) + ml);
    save.macros(upsert(macros, { date, water: next, source: "manual" }));
  };

  // Ne ferme plus le tiroir de recherche (01/09/2026) : "Ajouter" ramène désormais à l'écran
  // précédent À L'INTÉRIEUR du tiroir (voir QtyPanel/FreeEntry dans FoodSearch.jsx), pour
  // pouvoir enchaîner plusieurs ajouts sans revenir sur cet onglet à chaque fois. Seul le
  // bouton "X" (closeSearch) referme le tiroir désormais.
  const add = (f, q) => {
    food.add(makeEntry({ date, meal: openMeal, food: f, q }));
  };

  // Habituel en un tap (U3 étape 2) : dernière quantité utilisée, comme le + de la liste
  // « Vos aliments habituels » dans la recherche.
  const addHabit = (mealKey, s) => {
    const q = s.lastQ ?? 100;
    const entry = makeEntry({ date, meal: mealKey, food: s, q });
    food.add(entry);
    offerUndo([entry.id], say("added", { x: `${s.name} · ${q} g` }));
  };

  // Carte resto : le reste de macros envoyé à l'IA et la date d'enregistrement sont ceux
  // du jour AFFICHÉ (`date`), exactement comme "Ajouter"/"Saisie libre" juste à côté dans
  // FoodSearch — pas forcément aujourd'hui. Corrigé le 05/08/2026 : la toute première
  // version forçait `today()`, donc un test sur "demain" (navigation par date) se
  // retrouvait silencieusement loggé sur aujourd'hui.
  const remainingResto = {
    kcal: kcalTarget - t.kcal,
    prot: tg.protein - t.prot,
    gluc: tg.carbs - t.gluc,
    lip: tg.fat - t.lip,
    fib: (tg.fiber ?? 0) - t.fib,
  };
  // Une estimation IA n'est pas une mesure CIQUAL/OFF : le suffixe la rend visible sur
  // chaque ligne du journal (même esprit que le `*` des corrections V6), et `newQuickRef`
  // réutilise exactement le même circuit que "Macro rapide" (portion figée, pas de grammage
  // éditable) puisqu'un plat de restaurant n'a pas de `per100` qui aurait un sens.
  // TOUJOURS food.addMany (jamais food.add en boucle) : `add` capture `raw` par fermeture
  // au moment du render, donc deux appels synchrones (ex. logger une suggestion à deux
  // plats) perdraient silencieusement le premier — bug réel trouvé au test le 05/08/2026.
  const logRestoDishes = (items) => {
    food.addMany(items.map(({ name, macros: m, meal }) => makeEntry({
      date,
      meal,
      food: {
        ref: newQuickRef(),
        name: `${name} (estimé IA)`,
        per100: { kcal: m.kcal, prot: m.prot, gluc: m.gluc, lip: m.lip, fib: m.fib },
      },
      q: 100,
    })));
  };
  const closeSearch = () => { setOpenMeal(null); setQuickAdd(false); setScanFirst(false); setPhotoFirst(false); };
  // Ouvre la feuille d'un repas : recherche, ou directement scan / photo d'un plat / macro rapide.
  const openSheet = (mealKey, how) => {
    setOpenMeal(mealKey); setQuickAdd(how === "quick"); setScanFirst(how === "scan"); setPhotoFirst(how === "photo");
  };

  const copyFrom = (mealKey, fromDate) => {
    const entries = food.log.filter((e) => e.date === fromDate && e.meal === mealKey);
    const copies = copyEntries(entries, { date, meal: mealKey });
    food.addMany(copies);
    setCopyMeal(null);
    offerUndo(copies.map((e) => e.id), say("copied", { x: `${copies.length} aliment${copies.length > 1 ? "s" : ""} copié${copies.length > 1 ? "s" : ""}` }));
  };

  const addFromYesterday = (mealKey, chosen) => {
    const copies = copyEntries(chosen, { date, meal: mealKey });
    food.addMany(copies);
    setYesterdayMeal(null);
    offerUndo(copies.map((e) => e.id), say("fromYesterday", { x: `${copies.length} aliment${copies.length > 1 ? "s" : ""} repris d'hier` }));
  };

  const duplicateTo = (mealKeys, targetDate) => {
    const toAdd = mealKeys.flatMap((mealKey) =>
      copyEntries(dayEntries.filter((e) => e.meal === mealKey), { date: targetDate, meal: mealKey }));
    if (toAdd.length) food.addMany(toAdd);
    setDuplicating(false);
    // Après la copie, on affiche le jour cible, en haut de l'écran (demande du 29/10/2026).
    setDate(targetDate);
    document.querySelector("main")?.scrollTo(0, 0);
  };

  // Le changement de jour au doigt (03/08/2026) a été retiré le 29/10/2026 à la demande de
  // Yoann : seules les flèches de la barre du jour changent de jour.
  // Barre du jour collante (05/08/2026, refaite en U3) : le jour affiché reste visible en
  // scrollant, avec flèches veille/lendemain de 48 px (30 % des repas sont saisis à l'avance,
  // mesuré en U1). Toucher la date ouvre le calendrier. Écart de jours en arithmétique
  // locale pure (mêmes `new Date(y,m-1,d)` que `shiftDateKey`), jamais par un instant UTC.
  const dayDiff = (key) => {
    const [y, m, d] = key.split("-").map(Number);
    const [ty, tm, td] = today().split("-").map(Number);
    return Math.round((new Date(y, m - 1, d) - new Date(ty, tm - 1, td)) / 86400000);
  };
  const diff = dayDiff(date);
  const dayName = diff === 0 ? "Aujourd'hui" : diff === -1 ? "Hier" : diff === 1 ? "Demain"
    : diff < 0 ? `Il y a ${-diff} jours` : `Dans ${diff} jours`;

  // Le repas ouvert : celui touché, sinon celui du moment.
  const hm = new Date().toTimeString().slice(0, 5);
  const current = picked?.date === date ? picked.key : mealNow({ hm, isToday: diff === 0, filled: dayEntries.map((e) => e.meal) });
  const toMeal = () => setTimeout(() => document.querySelector(`section[aria-label="${meal.label}"]`)?.scrollIntoView({ block: "center" }), 50);
  const openMealRow = (key) => { setPicked({ date, key }); setCopyMeal(null); setYesterdayMeal(null); setAllHabits(false); };
  const meal = MEALS.find((m) => m.key === current);
  const inMeal = meal.label.toLowerCase();
  const yCurrent = yesterdayEntries.filter((e) => e.meal === current);

  return (
    // `minmax(0, 1fr)` (27/10/2026) : une ligne trop large ne peut plus élargir tout l'écran
    // (défilement horizontal constaté avec la police d'Android agrandie).
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 12, fontFamily: T.f.body, color: T.c.text }}>

      <Faces label="Nutrition" subs={NUTRITION_SUBS} value={sub} onChange={(k) => { setSub(k); document.querySelector("main")?.scrollTo(0, 0); }} />

      {sub === "bilan" && <BalanceView {...{ macros, targets, weight, phase, palier, onApplyPalier }} onOpen={(k) => { setSub(k); document.querySelector("main")?.scrollTo(0, 0); }} />}
      {sub === "depense" && <DepenseView macros={macros} targets={targets} weight={weight} phase={phase} />}
      {sub === "calories" && <CaloriesView macros={macros} targets={targets} />}

      {sub === "recettes" && (
        <RecipesPanel food={food} date={date} dayLabel={diff === 0 ? "aujourd'hui" : longDate(date)} onAdded={offerUndo} />
      )}
      {sub === "aliments" && <FoodsPanel food={food} />}

      {sub === "journal" && (<>
      {/* Barre du jour collante. Hors aujourd'hui elle passe en CITRON PLEIN, texte noir, avec le
          bouton « Aujourd'hui » à l'intérieur (25/10/2026, retour de Yoann : « beaucoup plus
          visible ») : en v2 elle restait sombre et seul le mot « Hier » changeait de couleur — on
          ne voyait plus en scrollant qu'on n'était pas sur le jour courant (c'était tout l'intérêt
          de la barre du 05/08/2026). */}
      {(() => {
        const away = diff !== 0;
        const fg = away ? T.c.onAccent : T.c.text;
        const arrow = away ? { color: T.c.onAccent, borderColor: "rgba(0,0,0,.35)" } : undefined;
        return (
          <div style={{
            position: "sticky", top: -14, zIndex: 5, margin: "0 -16px", padding: "10px 12px",
            display: "flex", alignItems: "center", gap: 8,
            background: away ? T.c.accent : T.c.bg,
            borderBottom: `1px solid ${away ? T.c.accent : T.c.lineSoft}`,
          }}>
            <IconButton label="Jour précédent" style={arrow} onClick={() => setDate((d) => shiftDateKey(d, -1))}><ChevronLeft size={22} aria-hidden="true" /></IconButton>
            <label style={{ position: "relative", flex: 1, minWidth: 0, textAlign: "center", cursor: "pointer", color: fg }}>
              <div style={{ fontSize: 17, fontWeight: 800 }}>{dayName}</div>
              <div style={{ fontSize: 13, fontWeight: away ? 700 : 400, color: away ? fg : T.c.text2 }}>{longDate(date)}</div>
              {/* Champ date invisible posé sur le libellé : le toucher ouvre le calendrier natif. */}
              <input type="date" value={date} aria-label="Choisir le jour"
                onChange={(e) => e.target.value && setDate(e.target.value)}
                style={{ position: "absolute", inset: 0, opacity: 0, width: "100%", cursor: "pointer" }} />
            </label>
            {away && (
              <button type="button" className="p-tap" onClick={() => setDate(today())} style={{
                minHeight: 44, padding: "0 12px", borderRadius: 10, border: "none", flexShrink: 0,
                background: T.c.onAccent, color: T.c.accent, fontFamily: "inherit", fontSize: 14, fontWeight: 700,
              }}>Aujourd'hui</button>
            )}
            <IconButton label="Jour suivant" style={arrow} onClick={() => setDate((d) => shiftDateKey(d, 1))}><ChevronRight size={22} aria-hidden="true" /></IconButton>
          </div>
        );
      })()}

      {/* Ce qu'il reste : l'information qu'on vient chercher en ouvrant l'app avant un repas. */}
      <section aria-label="Calories du jour" style={{ display: "grid", gap: 10, padding: "4px 2px 2px" }}>
        <div>
          <div style={{ ...mono, fontSize: "var(--t-giant)", fontWeight: 700, letterSpacing: "-0.06em", lineHeight: 1, color: left < 0 ? kcalColor : T.c.text }}>{n0(Math.abs(left)).toLocaleString("fr-FR")}</div>
          <div style={{ fontSize: 16, color: T.c.text2, marginTop: 6 }}>
            {left >= 0 ? "kcal restantes" : "kcal au-dessus de la cible"} · <span style={mono}>{n0(t.kcal).toLocaleString("fr-FR")}</span> sur <span style={mono}>{kcalTarget.toLocaleString("fr-FR")}</span>
          </div>
        </div>
        <Bar pct={(t.kcal / kcalTarget) * 100} color={kcalColor} h={8} />
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "12px 16px" }}>
          {["prot", "gluc", "lip", "fib"].map((m) => {
            const target = tg[TARGET_KEY[m]];
            // Protéines/fibres : bleu une fois la cible atteinte ; glucides/lipides : orange puis
            // rouge au-delà (lib/progress.js, même règle partout).
            const col = progressColor(t[m], target, MACRO_KIND[m]);
            return (
              <div key={m} style={{ display: "grid", gap: 5, minWidth: 0 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 6, fontSize: 14, color: T.c.text2 }}>
                  <span>{MACRO_NAME[m]}</span>
                  <span style={{ ...mono, whiteSpace: "nowrap" }}>
                    <b style={{ color: col === COLORS.accent ? T.c.text : col }}>{n0(t[m])}</b>
                    {/* Une donnée absente de la table ne doit pas se cacher derrière un total d'apparence exacte. */}
                    {t.missing[m] > 0 && <span title={`${t.missing[m]} aliment(s) sans cette donnée`}>+?</span>}
                    <span style={{ fontSize: 13 }}>/{target}</span>
                  </span>
                </div>
                <Bar pct={target ? (t[m] / target) * 100 : 0} color={col} />
              </div>
            );
          })}
        </div>
      </section>

      {/* Le repas ouvert */}
      {(() => {
        const entries = dayEntries.filter((e) => e.meal === current);
        const mt = totals(entries);
        // 8 habituels de CE repas (3 jusqu'au 31/10/2026), même classement que la recherche, sans ceux
        // déjà présents dans le repas du jour affiché ; quatre visibles, le reste à une touche.
        const present = new Set(entries.map((e) => e.ref));
        const habits = suggestions(food.log, { meal: current, pins: pinsForMeal(food.mealPins, current), muted: mutedForMeal(food.mealMuted, current), date })
          .filter((s) => !present.has(s.ref)).slice(0, 8);
        const shown = allHabits ? habits : habits.slice(0, HABITS_SHOWN);
        const panelOpen = copyMeal === current || yesterdayMeal === current;
        return (
          <Panel aria-label={meal.label}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
              <h2 style={{ margin: 0, fontSize: 24, fontWeight: 700, letterSpacing: "-0.02em" }}>{meal.label}</h2>
              <span style={{ ...mono, fontSize: 16, fontWeight: 700, color: entries.length ? T.c.accent : T.c.muted }}>
                {entries.length ? `${n0(mt.kcal)} kcal` : "vide"}
              </span>
            </div>
            {entries.length > 0 && (
              <div style={{ ...mono, display: "flex", flexWrap: "wrap", columnGap: 12, fontSize: 13, color: T.c.text2, marginTop: -8 }}>
                <span>P{n1(mt.prot)}</span><span>G{n1(mt.gluc)}</span><span>L{n1(mt.lip)}</span><span>Fib{n1(mt.fib)}</span>
              </div>
            )}
            {entries.length > 0 && (
              <div>
                {entries.map((e) => (
                  <EntryRow key={e.id} e={e} onUpdate={food.update} onRemove={food.remove}
                    corrected={!!food.overrides?.[e.ref]} />
                ))}
              </div>
            )}

            {copyMeal === current && (
              <CopyPanel
                candidates={copySourceCandidates(food.log, { meal: current, excludeDate: date })}
                onPick={(d) => copyFrom(current, d)}
                onClose={() => setCopyMeal(null)}
              />
            )}
            {yesterdayMeal === current && (
              <YesterdayPanel entries={yCurrent} onConfirm={(chosen) => addFromYesterday(current, chosen)} onClose={() => setYesterdayMeal(null)} />
            )}

            {!panelOpen && entries.length === 0 && yCurrent.length > 0 && (
              <Button variant="plain" block onClick={() => { setYesterdayMeal(current); setCopyMeal(null); }}>
                <History size={18} aria-hidden="true" />Comme hier
              </Button>
            )}
            {!panelOpen && habits.length > 0 && (
              <div role="group" aria-label={`Aliments habituels · ${meal.label}`} style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
                {shown.map((s) => (
                  <button type="button" key={s.ref} className="p-tap" onClick={() => addHabit(current, s)} aria-label={`Ajouter ${s.name}, ${s.lastQ ?? 100} grammes`}
                    style={{ minHeight: 58, padding: "8px 12px", borderRadius: "var(--r-md)", border: "none", background: T.c.raised, color: T.c.text, fontFamily: "inherit", textAlign: "left", display: "grid", gap: 2, alignContent: "center", minWidth: 0 }}>
                    <span style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.2, overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>{s.name}</span>
                    <span style={{ ...mono, fontSize: 13, color: T.c.text2, display: "flex", alignItems: "center", gap: 4 }}><Plus size={14} color={T.c.accent} aria-hidden="true" />{s.lastQ ?? 100} g</span>
                  </button>
                ))}
                {habits.length > shown.length && (
                  <Button variant="plain" style={{ gridColumn: "1 / -1", background: "transparent", color: T.c.text2, fontSize: 14, minHeight: 48 }} onClick={() => setAllHabits(true)}>
                    {habits.length - shown.length} autres habituels
                  </Button>
                )}
              </div>
            )}
          </Panel>
        );
      })()}

      {/* Eau en une seule rangée (25/10/2026, « beaucoup trop grosse ») : valeur + barre fine à
          gauche, trois boutons compacts de 44 px à droite. Bleu une fois la cible atteinte. */}
      <Panel aria-label="Eau" style={{ padding: "10px 12px", gap: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Droplet size={18} color={waterColor} aria-hidden="true" style={{ flexShrink: 0 }} />
          <div style={{ flex: 1, minWidth: 0, display: "grid", gap: 5 }}>
            {/* La cible passe sous la valeur quand la place manque (police agrandie, 27/10/2026). */}
            <span style={{ ...mono, fontSize: 15, fontWeight: 700, color: waterColor === COLORS.accent ? T.c.text : waterColor }}>
              {(water / 1000).toFixed(2)}<span style={{ fontSize: 13, color: T.c.text2, whiteSpace: "nowrap" }}> / {(waterTgt / 1000).toFixed(1)} L</span>
            </span>
            <Bar pct={(water / waterTgt) * 100} color={waterColor} h={4} />
          </div>
          {[[250, "+250"], [500, "+500"], [-250, "−250"]].map(([ml, l]) => (
            <button key={ml} type="button" className="p-tap" onClick={() => addWater(ml)} aria-label={ml > 0 ? `Ajouter ${ml} ml d'eau` : "Retirer 250 ml d'eau"}
              style={{ minWidth: 44, height: 44, padding: "0 6px", borderRadius: 10, border: `1px solid ${T.c.line}`, background: T.c.raised,
                color: T.c.text, fontFamily: T.f.num, fontSize: 14, fontWeight: 700, flexShrink: 0 }}>{l}</button>
          ))}
        </div>
      </Panel>

      {/* Les autres repas : une ligne chacun, toucher l'ouvre à la place du repas affiché. */}
      <Panel aria-label="Autres repas" style={{ gap: 0, padding: "4px 16px" }}>
        {MEALS.filter((m) => m.key !== current).map((m, k) => {
          const entries = dayEntries.filter((e) => e.meal === m.key);
          return (
            <button key={m.key} type="button" className="p-tap" onClick={() => openMealRow(m.key)}
              aria-label={`Ouvrir ${m.label}${entries.length ? `, ${n0(totals(entries).kcal)} kcal` : ", vide"}`}
              style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", minHeight: 52, padding: 0, background: "none", border: "none", borderTop: k ? `1px solid ${T.c.lineSoft}` : "none", color: T.c.text, fontFamily: "inherit", textAlign: "left" }}>
              <span style={{ flex: 1, fontSize: 16, fontWeight: 600 }}>{m.label}</span>
              {entries.length > 0
                ? <><span className="p-sec">{entries.length} aliment{entries.length > 1 ? "s" : ""}</span><span style={{ ...mono, fontSize: 16, fontWeight: 700 }}>{n0(totals(entries).kcal)}</span></>
                : <Plus size={20} color={T.c.text2} aria-hidden="true" />}
            </button>
          );
        })}
      </Panel>

      {dayEntries.length === 0 && <div className="p-sec" style={{ textAlign: "center", padding: "8px 0" }}>{sayStable("noFoodDay")}</div>}

      {/* Barre d'ajout, toujours sous le pouce : ajoute au repas ouvert. */}
      <div role="group" aria-label={`Ajouter au ${inMeal}`} style={{
        position: "sticky", bottom: -24, zIndex: 6, margin: "0 -16px -24px", padding: "12px 12px 8px", minHeight: ADD_BAR_H, boxSizing: "border-box",
        display: "flex", alignItems: "center", gap: 8, background: `linear-gradient(180deg, transparent, ${T.c.bg} 28%)`,
      }}>
        <Button variant="primary" style={{ flex: 1, minWidth: 0, borderRadius: "var(--r-pill)", paddingInline: 12, justifyContent: "flex-start" }} aria-label={`Chercher un aliment · ${meal.label}`} onClick={() => openSheet(current)}>
          <Search size={20} aria-hidden="true" style={{ flexShrink: 0 }} />
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{Capacitor.isNativePlatform() ? meal.label : `Ajouter · ${meal.label}`}</span>
        </Button>
        {Capacitor.isNativePlatform() && (
          <IconButton label={`Scanner un code-barres · ${meal.label}`} size={52} style={roundBtn} onClick={() => openSheet(current, "scan")}><ScanBarcode size={22} aria-hidden="true" /></IconButton>
        )}
        <IconButton label={`Photo d'un plat · ${meal.label}`} size={52} style={roundBtn} onClick={() => openSheet(current, "photo")}><Camera size={22} aria-hidden="true" /></IconButton>
        <IconButton label="Autres façons d'ajouter" size={52} style={roundBtn} onClick={() => setMore(true)}><Ellipsis size={22} aria-hidden="true" /></IconButton>
      </div>

      {more && (
        <Sheet title={`Ajouter · ${meal.label}`} onClose={() => setMore(false)}>
          <div style={{ display: "grid", gap: 8 }}>
            {yCurrent.length > 0 && <LinkRow style={sheetRow} title="Comme hier" note={`${yCurrent.length} aliment${yCurrent.length > 1 ? "s" : ""} à cocher`} onClick={() => { setMore(false); setYesterdayMeal(current); setCopyMeal(null); toMeal(); }} />}
            <LinkRow style={sheetRow} title="Macro rapide" note="Un nom et des macros, sans chercher" onClick={() => { setMore(false); openSheet(current, "quick"); }} />
            <LinkRow style={sheetRow} title="Copier depuis un autre jour" note="Le même repas, un jour déjà rempli" onClick={() => { setMore(false); setCopyMeal(current); setYesterdayMeal(null); toMeal(); }} />
            <LinkRow style={sheetRow} title="Mes recettes" note="Voir, modifier, ajouter une portion" onClick={() => { setMore(false); setSub("recettes"); document.querySelector("main")?.scrollTo(0, 0); }} />
            <LinkRow style={sheetRow} title="Mes aliments" note="Épinglés, masqués, portions, valeurs corrigées" onClick={() => { setMore(false); setSub("aliments"); document.querySelector("main")?.scrollTo(0, 0); }} />
            <LinkRow style={sheetRow} title="Dupliquer cette journée" note="Vers un autre jour" onClick={() => { setMore(false); setDuplicating(true); }} />
          </div>
        </Sheet>
      )}
      {duplicating && (
        <Sheet title="Dupliquer cette journée" onClose={() => setDuplicating(false)}>
          <DuplicatePanel entries={dayEntries} date={date} onConfirm={duplicateTo} onClose={() => setDuplicating(false)} />
        </Sheet>
      )}

      </>)}

      <UndoBar undo={faceOf(NUTRITION_SUBS, sub) === "agir" ? undo : null} onUndo={runUndo} />

      {openMeal && (
        <FoodSearch
          meal={openMeal}
          mealLabel={MEALS.find((m) => m.key === openMeal).label}
          date={date}
          log={food.log}
          pins={pinsForMeal(food.mealPins, openMeal)}
          muted={mutedForMeal(food.mealMuted, openMeal)}
          allPins={allMealPins(food.mealPins)}
          portions={food.portions}
          recipes={food.recipes}
          overrides={food.overrides}
          onAdd={add}
          onSaveOverride={food.saveOverride}
          onClearOverride={food.clearOverride}
          onTogglePin={(f) => food.togglePin(openMeal, f)}
          onMute={(ref) => food.muteFromSuggestions(openMeal, ref)}
          onSavePortion={food.savePortion}
          onRemovePortion={food.removePortion}
          onCreateRecipe={food.addRecipe}
          onRemoveRecipe={food.removeRecipe}
          onUpdateRecipe={food.updateRecipe}
          ai={ai}
          remaining={remainingResto}
          onLogDishes={logRestoDishes}
          onClose={closeSearch}
          startFree={quickAdd}
          startScan={scanFirst}
          startPhoto={photoFirst}
        />
      )}
    </div>
  );
}
