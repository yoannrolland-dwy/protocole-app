# Bilan des douleurs du matin et séances adaptées (23/12/2026)

Pour la session JEFFREY. **État** : partie PROTOCOLE livrée dans la v3.219.0 (installation notée au journal
du 23/12/2026). Partie JEFFREY à faire ; aucune installation de JEFFREY avant le 24/12/2026 à 9 h 30.
Règles complètes : `docs/douleurs/2026-12-23-cadre.md`.

Tout est **additif** : `pont` reste 1, aucun champ existant ne change de forme, un ancien JEFFREY continue
de marcher. Sans douleur notée, les réponses sont identiques à avant.

## 1. Ce qui change sans rien faire dans JEFFREY

- **Moment du brief.** À l'écran, PROTOCOLE envoie « brief prêt » quand le bilan des quatre zones est rempli
  (genou, dos, Achille, coude), plus dès le genou seul. Le signal ne change pas de forme.
- **Genou noté à la voix** : le brief part tout de suite, comme avant. Les autres zones ne sont pas demandées.
- **Signal de santé du genou** : mêmes règles, même contenu. À l'écran, `brief_du_jour: "a_faire"` n'y est
  que si le bilan est rempli ; la touche « Valider » écrit le bilan avant le genou, donc il l'est.
- **Séance démarrée par JEFFREY** : adaptée comme à l'écran. Les exercices lus sont déjà les bons.

## 2. Champs nouveaux, seulement quand ils servent

| Où | Champ | Contenu |
|---|---|---|
| `aujourdhui`, `demain` (séance du jour) | `douleurs` | Texte : « Dos moyen, coude un peu » |
| une ligne de `propositions` | `adaptation` | Phrase toute faite : « Séance adaptée (Dos fort) : Presse à cuisses à la place de Squat sur sécurités, sans … » |
| une séance de l'historique ou de la semaine | `adaptee_douleur` | `{ zones: ["dos"], retires: ["Soulevé de terre roumain"] }` |
| un exercice de cette séance | `adapte` | `true` |

Zones possibles : `dos`, `achille`, `coude`. Dans `adaptation`, un exercice peut être remplacé, retiré,
allégé, renforcé, ajouté ou passé en premier : la phrase le dit, rien à calculer.

Règles pour JEFFREY :
- dire la phrase `adaptation` telle quelle ou la résumer ; ne pas inventer d'autre adaptation ;
- un exercice retiré pour une douleur n'est **pas** « sauté » : ne pas le reprocher ;
- un exercice `adapte` n'a ni tendance ni plateau : ne pas parler de baisse. Un vrai record compte ;
- « déconseillé » (`a_eviter`) n'est pas « interdit » : Yoann décide ;
- pas de diagnostic. Les signes d'alerte et le conseil de consulter sont affichés par PROTOCOLE.

## 3. À décider plus tard : noter les zones à la voix

Pas codé des deux côtés. Proposition : une action `agir` « noter_bilan_douleurs » avec
`{ dos: 0-3, achille: 0-3, coude: 0-3 }` (0 = rien, 1 un peu, 2 moyen, 3 fort), relue avant d'être écrite comme
les autres actions. PROTOCOLE pourrait alors faire attendre le brief aussi à la voix. Accord de Yoann nécessaire.

## 4. À vérifier en réel

1. Bilan rempli à l'écran le matin : le brief part une seule fois, après « Valider » ou « Rien ne fait mal ».
2. Genou noté à la voix : le brief part comme avant.
3. Dos noté fort, puis « démarre Lower A » : pas de squat ni de roumain.
