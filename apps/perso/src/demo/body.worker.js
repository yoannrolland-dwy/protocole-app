// Sculpture du mannequin hors du fil de l'écran (24/12/2026) : environ 0,4 s de calcul pendant lesquelles
// l'appli continue de répondre. Lancé par prepareBody (bodyAsync.js), une seule fois par ouverture de l'appli.
import { sculptParts, buffersOf } from "./body.js";

const parts = sculptParts();
self.postMessage(parts, buffersOf(parts));
