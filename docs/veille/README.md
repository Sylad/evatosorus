# Veille du contenu (L29)

Consigne de Sylvain du 02-10 : rechercher des informations à jour (découvertes et publications
paléontologiques récentes, nouvelles espèces, films et documentaires), les vérifier sur des
sources en ligne citées et datées, compléter et corriger les fiches et les pages, et afficher
la date de dernière mise à jour.

## Où vit la veille

- `frontend/src/data/veille.mjs` — source unique :
  - `REVUE` : date de la dernière passe et rythme (trimestriel) ; la page `/decouvertes/`
    et le bas de la barre latérale affichent « Contenu revu le … » et le mois de la prochaine ;
  - `DECOUVERTES` : nouvelles espèces, études, films, documentaires, chacun avec ses sources ;
  - `REVISIONS` : corrections de fiches (`patch` appliqué par-dessus le seed et l'import dans
    `species.ts`), avec la raison et les sources, affichées sur la fiche (« Fiche revue le … »).
- Une nouvelle espèce entre dans `species.seed.ts` (source de vérité curée), avec sa révision.
- `scripts/veille.test.mjs` refuse un fait sans source https datée, une source datée après la
  revue, une fiche ou un film inconnu, une image posée par la veille, et contrôle le site construit.

## Rythme : une passe tous les 3 mois

Prochaine passe : **février 2027**. À chaque passe :

1. Chercher les espèces nommées depuis la dernière passe (page Wikipedia
   « <année> in archosaur paleontology », communiqués des musées et universités), les études qui
   changent une fiche existante, les films et documentaires annoncés ou sortis.
2. Lire chaque source (pas seulement un résumé de moteur de recherche) ; noter sa date de
   publication ; une page qui change (Wikipedia) est datée du jour de la consultation.
3. Ajouter les découvertes, corriger les fiches (`REVISIONS`), relire les points « à vérifier »
   ci-dessous, puis avancer `REVUE.derniere`.
4. Images : ne rien mettre en ligne ; lister les candidates dans `images-a-valider.md`.
5. Entrée Nouveautés avec capture.

## Passe du 22 novembre 2026

Ajouté : Spinosaurus mirabilis et Nagatitan chaiyaphumensis (fiches), Nanotyrannus reconnu
comme espèce (étude), suite de Jurassic World : Rebirth (réalisateur), Walking With Dinosaurs 2025.
Corrigé : Tyrannosaure (morsure en newtons, chiffre sans source retiré), Spinosaure (longueur,
mode de vie débattu), Nanotyrannus lancensis et lethaeus (textes contradictoires),
Aberratiodontus (texte faux), et sur toutes les fiches sans image le cadre vide légendé
« Référence muséale » devient « Pas encore d'illustration libre de droits ».
Vérifié sans changement : durée de Rebirth (134 min, Wikipedia en, consultée le 22-11-2026).

### À vérifier à la prochaine passe (source primaire non lue cette fois)

- **Dinevenator robustus** (troodontidé, formation de Kirtland, Nouveau-Mexique, 2026, Jasinski et
  Sullivan) : listé par Wikipedia « 2026 in archosaur paleontology », mais le communiqué
  (sourcenm.com, 5 août 2026) a refusé la lecture ; revue et date de l'article à trouver.
- **Doolysaurus huhmin** (Corée du Sud, 2026) : seule une source étudiante l'annonce.
- Suite de Rebirth : un titre ou une date de sortie officiels ? (rien d'officiel au 22-11-2026.)
- Fiches générées par l'IA locale (1 422 textes) : d'autres textes faux comme celui
  d'Aberratiodontus sont probables ; en relire un échantillon à chaque passe.
