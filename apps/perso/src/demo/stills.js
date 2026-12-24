// Images fixes des démonstrations 3D (piste B, lot 2b, 23/12/2026) : une image par exercice, montrée
// tout de suite dans la séance, en attendant le modèle animé (DemoLive.jsx), ou à sa place. Écrites par
// `node apps/perso/scripts/demo-images.mjs`, à relancer quand une démonstration change.
import { hasDemo } from "./demos.js";

/** « Core — Planche » → « core-planche ». */
export const stillName = (nom) => nom.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
/** Adresse de l'image d'un exercice, ou null s'il n'a pas de démonstration. */
export const stillOf = (nom) => (hasDemo(nom) ? `/demo/${stillName(nom)}.webp` : null);
