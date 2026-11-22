// L29 — Veille et enrichissement régulier du contenu.
//
// Source UNIQUE de ce que la veille ajoute ou corrige sur le site :
//  - DECOUVERTES : nouvelles espèces, études, films et documentaires, chacun avec
//    ses sources en ligne citées et datées (date de publication de la page) ;
//  - REVISIONS : corrections de fiches espèces, appliquées par-dessus le seed et
//    l'import PaleoBioDB (species.ts), chacune avec sa date, sa raison et ses sources ;
//  - REVUE : date de la dernière passe de veille et rythme des passes suivantes.
//
// Règles (consigne de Sylvain du 02-10, tests : scripts/veille.test.mjs) :
//  - aucun fait sans source https datée ; une page qui change (Wikipedia) est datée du
//    jour où elle a été consultée ;
//  - aucune image ajoutée ici : les images candidates sont listées dans
//    docs/veille/images-a-valider.md et attendent la validation de Sylvain ;
//  - à chaque passe : relire les fiches révisées, ajouter les découvertes, avancer
//    REVUE.derniere (la page /decouvertes/ et la barre latérale l'affichent).
// Module pur en .mjs (comme format-count.mjs) : importable par node --test.

/** Passe de veille : date de la dernière, rythme des suivantes. */
export const REVUE = {
  derniere: '2026-11-22',
  rythmeMois: 3,
  rythme: 'trimestrielle',
};

/**
 * Date de la prochaine passe (« YYYY-MM-DD ») : dernière + rythme, au même jour du mois
 * (ramené au dernier jour du mois quand il n'existe pas, 30 novembre + 3 mois → 28 février).
 * @param {string} derniere @param {number} mois @returns {string}
 */
export function prochaineRevue(derniere = REVUE.derniere, mois = REVUE.rythmeMois) {
  const [y, m, d] = derniere.split('-').map(Number);
  const total = m - 1 + mois;
  const ny = y + Math.floor(total / 12);
  const nm = total % 12;
  const lastDay = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
  const nd = Math.min(d, lastDay);
  return `${ny}-${String(nm + 1).padStart(2, '0')}-${String(nd).padStart(2, '0')}`;
}

/** Mois en toutes lettres : « février 2027 ». @param {string} day @returns {string} */
export function moisAnnee(day) {
  return new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(`${day}T12:00:00Z`));
}

export const KIND_LABELS = {
  espece: 'Nouvelle espèce',
  etude: 'Étude',
  film: 'Cinéma',
  documentaire: 'Documentaire',
};

/**
 * Découvertes et actualités, de la plus récente à la plus ancienne.
 * `date` = date de la source la plus ancienne (l'annonce).
 */
export const DECOUVERTES = [
  {
    id: 'jurassic-world-suite-sans-gareth-edwards',
    kind: 'film',
    date: '2026-08-06',
    title: 'La suite de Jurassic World : Rebirth change de réalisateur',
    text:
      'Gareth Edwards ne réalisera pas la suite de Rebirth : Universal évoque des divergences créatives. ' +
      'Le scénario est déjà écrit par David Koepp, auteur du premier Jurassic Park, et Scarlett Johansson, ' +
      'Mahershala Ali et Jonathan Bailey devraient revenir. Un nouveau réalisateur est recherché ; ' +
      'ni titre ni date de sortie officiels à ce jour.',
    filmIds: ['rebirth-2025'],
    sources: [
      {
        label: 'TheWrap — « Jurassic World » sequel loses director Gareth Edwards',
        url: 'https://www.thewrap.com/industry-news/business/jurassic-world-rebirth-sequel-gareth-edward-exits-why/',
        date: '2026-08-06',
      },
    ],
  },
  {
    id: 'nagatitan-chaiyaphumensis',
    kind: 'espece',
    date: '2026-05-15',
    title: 'Nagatitan, le plus grand dinosaure d’Asie du Sud-Est',
    text:
      'Décrit dans la revue Scientific Reports par Thitiwoot Sethapanichsakul (University College London) ' +
      'et des équipes thaïlandaises, Nagatitan chaiyaphumensis est un sauropode du Crétacé inférieur, ' +
      'vieux de 100 à 120 millions d’années, trouvé dans la formation de Khok Kruat au nord-est de la Thaïlande. ' +
      'Environ 27 m de long et 27 tonnes, le poids de neuf éléphants d’Asie.',
    speciesIds: ['nagatitan-chaiyaphumensis'],
    sources: [
      {
        label: 'ScienceDaily (University College London) — Scientists discover giant “last titan” dinosaur',
        url: 'https://www.sciencedaily.com/releases/2026/05/260515002121.htm',
        date: '2026-05-15',
      },
      {
        label: 'CNN — New species of giant dinosaur identified from remains found in Thailand',
        url: 'https://www.cnn.com/2026/05/15/science/titan-new-dinosaur-discovered-thailand-intl-scli',
        date: '2026-05-15',
      },
    ],
  },
  {
    id: 'spinosaurus-mirabilis',
    kind: 'espece',
    date: '2026-02-19',
    title: 'Une seconde espèce de Spinosaure, à crête en cimeterre',
    text:
      'Une équipe de vingt chercheurs menée par Paul Sereno (université de Chicago) décrit dans la revue Science ' +
      'Spinosaurus mirabilis, trouvé au Niger dans des roches vieilles d’environ 95 millions d’années, ' +
      'loin des côtes de l’époque. Sa crête est la plus haute connue chez un théropode. Les auteurs y voient un ' +
      'géant échassier qui pêchait en eau peu profonde, ce qui relance le débat sur un Spinosaure nageur. ' +
      'Le spécimen mesurait environ 8 m, mais l’animal pouvait grandir encore.',
    speciesIds: ['spinosaurus-mirabilis', 'spinosaurus-aegyptiacus'],
    sources: [
      {
        label: 'Natural History Museum (Londres) — New sabre-crested Spinosaurus species named',
        url: 'https://www.nhm.ac.uk/discover/news/2026/february/new-sabre-crested-spinosaurus-species-named-from-desert-dinosaur-fossils.html',
        date: '2026-02-19',
      },
      {
        label: 'Université de Chicago, laboratoire Sereno — New “scimitar-crested” Spinosaurus species',
        url: 'https://paulsereno.uchicago.edu/news/new_scimitar_crested_spinosaurus_species_discovered_in_the_central_sahara/',
        date: '2026-02-23',
      },
    ],
  },
  {
    id: 'nanotyrannus-espece-valide',
    kind: 'etude',
    date: '2025-11-04',
    title: 'Nanotyrannus n’était pas un jeune T. rex',
    text:
      'Dans la revue Nature, Lindsay Zanno (université d’État de Caroline du Nord) et James Napoli (Stony Brook) ' +
      'concluent que Nanotyrannus est une espèce à part entière : le squelette des « Dueling Dinosaurs », trouvé ' +
      'dans le Montana, appartenait à un animal d’environ 20 ans, adulte. Ils nomment une seconde espèce, ' +
      'Nanotyrannus lethaeus. En décembre 2025, une étude de Christopher Griffin (Princeton) dans Science, ' +
      'fondée sur un os de la gorge du crâne de Cleveland trouvé en 1942, va dans le même sens.',
    speciesIds: ['nanotyrannus-lancensis', 'nanotyrannus-lethaeus', 'tyrannosaurus-rex'],
    sources: [
      {
        label: 'Stony Brook University — New analysis of a fossil discovery rewrites the story of the Tyrannosaurus rex',
        url: 'https://news.stonybrook.edu/newsroom/new-analysis-of-a-fossil-discovery-rewrites-the-story-of-the-tyrannosaurus-rex/',
        date: '2025-11-04',
      },
      {
        label: 'National Geographic — Nanotyrannus likely was a tiny adult dino and not a teen T. rex',
        url: 'https://www.nationalgeographic.com/science/article/nanotyranus-t-rex-throat-bone-cleveland',
        date: '2025-12-04',
      },
    ],
  },
  {
    id: 'walking-with-dinosaurs-2025',
    kind: 'documentaire',
    date: '2025-05-19',
    title: 'Walking With Dinosaurs revient sur la BBC',
    text:
      'Vingt-cinq ans après « Sur la terre des dinosaures », la BBC en diffuse une nouvelle version en six épisodes ' +
      'sur BBC One à partir du 25 mai 2025, racontée par Bertie Carvel. Chaque épisode suit un animal, ' +
      'dont Utahraptor, Albertosaurus, Pachyrhinosaurus et Spinosaurus.',
    speciesIds: ['spinosaurus-aegyptiacus'],
    sources: [
      {
        label: 'BBC Wildlife (Discover Wildlife) — How to watch Walking With Dinosaurs',
        url: 'https://www.discoverwildlife.com/tv/how-to-watch-walking-with-dinosaurs',
        date: '2025-05-19',
      },
    ],
  },
];

/**
 * Corrections de fiches. `patch` remplace les champs indiqués, par-dessus le seed et
 * l'import (species.ts) ; `note` dit ce qui a changé et pourquoi, affichée sur la fiche.
 */
export const REVISIONS = [
  {
    id: 'tyrannosaurus-rex',
    date: '2026-11-22',
    note:
      'Force de morsure donnée en newtons, l’unité des études publiées, à la place d’un chiffre sans source ; ' +
      'vitesse de course retirée, les estimations publiées divergent trop pour en retenir une.',
    patch: {
      blurb:
        'Roi prédateur de la toute fin du Crétacé. Sa morsure, estimée entre 35 000 et 57 000 newtons, ' +
        'est la plus puissante connue chez un animal terrestre. Les plus vieux spécimens, comme Sue, ' +
        'approchaient la trentaine.',
    },
    sources: [
      {
        label: 'Bates et Falkingham, « Estimating maximum bite performance in Tyrannosaurus rex », Biology Letters',
        url: 'https://doi.org/10.1098/rsbl.2012.0056',
        date: '2012-02-29',
      },
      {
        label: 'Wikipedia (en) — Tyrannosaurus, consultée',
        url: 'https://en.wikipedia.org/wiki/Tyrannosaurus',
        date: '2026-11-22',
      },
    ],
  },
  {
    id: 'spinosaurus-aegyptiacus',
    date: '2026-11-22',
    note:
      'Longueur ramenée de 15 à 14 m (estimation de 2022) ; « plus grand carnivore terrestre » et « semi-aquatique » ' +
      'nuancés : son mode de vie reste débattu, et une seconde espèce a été décrite en 2026.',
    patch: {
      lengthM: 14,
      blurb:
        'Un des plus grands théropodes connus : environ 14 m et plus de 7 tonnes d’après une étude de 2022. ' +
        'Voile dorsale, museau de crocodile, dents coniques de mangeur de poissons. Nageur ou échassier ? ' +
        'Le débat reste ouvert, relancé en 2026 par une seconde espèce trouvée au Niger.',
    },
    sources: [
      {
        label: 'Wikipedia (en) — Spinosaurus, consultée',
        url: 'https://en.wikipedia.org/wiki/Spinosaurus',
        date: '2026-11-22',
      },
      {
        label: 'Université de Chicago, laboratoire Sereno — New “scimitar-crested” Spinosaurus species',
        url: 'https://paulsereno.uchicago.edu/news/new_scimitar_crested_spinosaurus_species_discovered_in_the_central_sahara/',
        date: '2026-02-23',
      },
    ],
  },
  {
    id: 'nanotyrannus-lancensis',
    date: '2026-11-22',
    note: 'Texte réécrit : l’ancien se contredisait avec celui de N. lethaeus sur la famille du genre.',
    patch: {
      blurb:
        'Tyrannosaure de taille moyenne aux longues pattes, de la formation de Hell Creek, à la toute fin du Crétacé. ' +
        'Longtemps pris pour un jeune T. rex, il est reconnu depuis 2025 comme une espèce adulte à part entière.',
    },
    sources: [
      {
        label: 'Stony Brook University — New analysis of a fossil discovery rewrites the story of the Tyrannosaurus rex',
        url: 'https://news.stonybrook.edu/newsroom/new-analysis-of-a-fossil-discovery-rewrites-the-story-of-the-tyrannosaurus-rex/',
        date: '2025-11-04',
      },
    ],
  },
  {
    id: 'nanotyrannus-lethaeus',
    date: '2026-11-22',
    note: 'Texte réécrit : l’ancien se contredisait avec celui de N. lancensis sur la famille du genre.',
    patch: {
      blurb:
        'Seconde espèce de Nanotyrannus, nommée en 2025 d’après un squelette jusque-là pris pour un T. rex adolescent. ' +
        'Adulte, elle devait être un peu plus grande que Nanotyrannus lancensis.',
    },
    sources: [
      {
        label: 'Stony Brook University — New analysis of a fossil discovery rewrites the story of the Tyrannosaurus rex',
        url: 'https://news.stonybrook.edu/newsroom/new-analysis-of-a-fossil-discovery-rewrites-the-story-of-the-tyrannosaurus-rex/',
        date: '2025-11-04',
      },
    ],
  },
  {
    id: 'aberratiodontus-wui',
    date: '2026-11-22',
    note: 'Texte faux corrigé : il parlait de « poissons » ; Aberratiodontus est un oiseau, probablement un Yanornis.',
    patch: {
      blurb:
        'Oiseau à dents du Crétacé inférieur de Chine (Liaoning), connu par un spécimen mal conservé. ' +
        'Plusieurs études y voient en réalité un Yanornis martini, oiseau mangeur de poissons vieux d’environ ' +
        '120 millions d’années.',
    },
    sources: [
      {
        label: 'Wikipedia (en) — Yanornis (synonyme : Aberratiodontus wui), consultée',
        url: 'https://en.wikipedia.org/wiki/Yanornis',
        date: '2026-11-22',
      },
    ],
  },
  {
    id: 'spinosaurus-mirabilis',
    date: '2026-11-22',
    note: 'Fiche ajoutée par la veille : espèce décrite en février 2026.',
    sources: [
      {
        label: 'Natural History Museum (Londres) — New sabre-crested Spinosaurus species named',
        url: 'https://www.nhm.ac.uk/discover/news/2026/february/new-sabre-crested-spinosaurus-species-named-from-desert-dinosaur-fossils.html',
        date: '2026-02-19',
      },
    ],
  },
  {
    id: 'nagatitan-chaiyaphumensis',
    date: '2026-11-22',
    note: 'Fiche ajoutée par la veille : espèce décrite en mai 2026.',
    sources: [
      {
        label: 'ScienceDaily (University College London) — Scientists discover giant “last titan” dinosaur',
        url: 'https://www.sciencedaily.com/releases/2026/05/260515002121.htm',
        date: '2026-05-15',
      },
    ],
  },
];

/** @param {string} speciesId */
export function revisionOf(speciesId) {
  return REVISIONS.find((r) => r.id === speciesId);
}

/** @param {string} speciesId */
export function decouvertesOf(speciesId) {
  return DECOUVERTES.filter((d) => d.speciesIds?.includes(speciesId));
}

/** @param {string} filmId */
export function decouvertesOfFilm(filmId) {
  return DECOUVERTES.filter((d) => d.filmIds?.includes(filmId));
}
