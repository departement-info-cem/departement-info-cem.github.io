// La salle 3D du mode rétro (voir components/retro/salle-3d.tsx) : une classe et sa salle réseau, décrites
// en centimètres. x va vers la droite, y vers le haut (0 = le plancher), z vers le fond de la classe ;
// on regarde les tableaux quand on fait face aux z négatifs. Ce fichier ne dessine rien : il décrit les faces,
// les obstacles et les places où on peut s'asseoir, et fait les calculs de déplacement.
//
// La classe, vue de haut, les tableaux en haut (▓ : tables, o : chaises) :
//
//   ┌──────[ TABLEAU ]──[ TABLEAU ]──────┐
//   │         [ BUREAU DU PROF ]         │
//   │                                    │
//   │▓▓o      o▓▓▓▓o      o▓▓▓▓o      o▓▓│   12 postes, tables ordinaires
//   │▓▓o      o▓▓▓▓o      o▓▓▓▓o      o▓▓│
//   │                                        ← porte de la salle réseau
//   │▓▓o      o▓▓▓▓o      o▓▓▓▓o      o▓▓│   12 postes surélevés, chaises hautes
//   │▓▓o      o▓▓▓▓o      o▓▓▓▓o      o▓▓│
//   └────────────────────────────────────┘
//
// Les tables partent du mur des tableaux vers le fond, deux postes chacune : contre les murs de côté, une table
// simple ; entre les deux, des tables dos à dos, écran contre écran. On est donc assis de côté par rapport aux
// tableaux, comme dans les vrais laboratoires.

export type Orientation = "avant" | "arriere" | "gauche" | "droite" | "haut" | "bas";
export type Cote = "avant" | "arriere" | "gauche" | "droite";

/** Un rectangle de la salle : centre (x, y, z), largeur l et hauteur h, tourné vers `vers`
 * (avant : vers les z positifs, gauche : vers les x négatifs, haut : vers le plafond...). */
export type Face = { x: number; y: number; z: number; l: number; h: number; vers: Orientation; classe: string; contenu?: string };

/** Obstacle au sol, en plan : on ne peut pas y entrer. */
export type Obstacle = { x1: number; z1: number; x2: number; z2: number };

/** Les deux ordinateurs où l'on peut s'asseoir : le sien, qui affiche le site, et le terminal de la salle réseau. */
export type Place = "moi" | "reseau";

/** Un ordinateur sur une table, centré dans sa moitié de table. vers : le côté vers lequel regarde l'écran, celui
 * où est la chaise. haut : poste surélevé (table haute, chaise haute). texte : ce qu'affiche l'écran. */
export type Poste = { x: number; z: number; vers: Cote; haut?: boolean; texte: string; place?: Place };

/** Position et regard de la caméra. lacet : vers la gauche en degrés (0 = vers les tableaux) ; tangage : vers le haut ;
 * champ : angle de vue vertical. */
export type Pose = { x: number; y: number; z: number; lacet: number; tangage: number; champ: number };

export const ECRAN_LARGEUR = 32;
export const HAUTEUR = 280;
export const YEUX_DEBOUT = 160;
export const RAYON = 22;
/** Champ de vue assis : étroit, pour qu'on soit à 40 cm d'un écran qui remplit la vue. Debout : large. */
export const CHAMP_ASSIS = 28;
export const CHAMP_DEBOUT = 72;

const CLASSE = { x1: -480, x2: 480, z1: -400, z2: 400 };
// La porte de la salle réseau, dans le mur de droite, au bout de l'allée entre les deux blocs de postes
const PORTE = { z1: 55, z2: 155, haut: 210 };
const RESEAU = { x1: 480, x2: 830, z1: -125, z2: 255 };
const TABLE_Y = 72;
const TABLE_HAUTE = 100;
// Une table pour un poste : sa profondeur (de l'écran à la chaise) et sa largeur
const PROFONDEUR = 75;
const LARGEUR_POSTE = 120;
// Les deux blocs de postes, de l'avant vers le fond : où commencent leurs tables (elles ont deux postes de long)
const BLOCS = [
  { z1: -190, haut: false },
  { z1: CLASSE.z2 - 2 * LARGEUR_POSTE, haut: true },
];
// Le milieu des tables dos à dos, de chaque côté de l'allée centrale
const DOS_A_DOS = 160;
// Les rangées de postes, de droite à gauche : le milieu de leur table (x) et le côté vers lequel regardent les écrans
const RANGEES: { x: number; vers: Cote }[] = [
  { x: CLASSE.x2 - PROFONDEUR / 2, vers: "gauche" },
  { x: DOS_A_DOS + PROFONDEUR / 2, vers: "droite" },
  { x: DOS_A_DOS - PROFONDEUR / 2, vers: "gauche" },
  { x: -DOS_A_DOS + PROFONDEUR / 2, vers: "droite" },
  { x: -DOS_A_DOS - PROFONDEUR / 2, vers: "gauche" },
  { x: CLASSE.x1 + PROFONDEUR / 2, vers: "droite" },
];
// Les tables, en x : une contre chaque mur de côté, deux paires dos à dos
const TABLES: [number, number][] = [
  [CLASSE.x2 - PROFONDEUR, CLASSE.x2],
  [DOS_A_DOS - PROFONDEUR, DOS_A_DOS + PROFONDEUR],
  [-DOS_A_DOS - PROFONDEUR, -DOS_A_DOS + PROFONDEUR],
  [CLASSE.x1, CLASSE.x1 + PROFONDEUR],
];
// Sa place : au fond, la rangée qui regarde vers la porte de la salle réseau, du côté de l'allée centrale
const MA_PLACE = { bloc: 1, rangee: 2, rang: 0 };
const BUREAU_PROF = { x: 0, z: -290, l: 200, p: 80 };
const TABLE_RESEAU = { x: 655, z: 220 };
const BAIES = { x1: 730, x2: 830, z1: -85, z2: 115 };

export const ECRANS_ELEVES = [
  "C:\\> dir\n\nMAIN.PY\nNOTES.TXT\nTP1.ZIP",
  "Hello, world!\nHello, world!\nHello, world!\n_",
  "C:\\> git commit\n-m \"ça marche\"",
  "ERREUR LIGNE 42\nPoint-virgule\nmanquant",
  "C:\\> ping\n10.0.0.1\nRéponse : 3 ms",
  "while True:\n    pass\n\n(ça tourne)",
  "TETRIS\n\n  ##\n   ##\n\nSCORE 1985",
  "C:\\> cd PROJET\nC:\\PROJET> _",
  "Compilation...\n████████░░ 80 %",
  "SELECT *\nFROM cours\nWHERE fun = 1;",
  "C:\\> format A:\nÊtes-vous sûr ?\n(O/N) _",
  "C:\\> python TP2.PY\nIndentationError:\nunexpected indent",
  "Segmentation fault\n(core dumped)",
  "C:\\> ver\n\nMS-DOS 3.30",
];

/** Les postes : deux blocs de douze (celui du fond surélevé), celui du prof, et le terminal de la salle réseau. */
export function postes(): Poste[] {
  const liste: Poste[] = [];
  let i = 0;
  BLOCS.forEach((bloc, b) => {
    RANGEES.forEach((r, n) => {
      for (const rang of [0, 1]) {
        const moi = b === MA_PLACE.bloc && n === MA_PLACE.rangee && rang === MA_PLACE.rang;
        liste.push({
          x: r.x,
          z: bloc.z1 + LARGEUR_POSTE * (rang + 0.5),
          vers: r.vers,
          haut: bloc.haut,
          texte: moi ? "C:\\DEPINFO> _" : ECRANS_ELEVES[i++ % ECRANS_ELEVES.length],
          place: moi ? "moi" : undefined,
        });
      }
    });
  });
  liste.push({ x: BUREAU_PROF.x, z: BUREAU_PROF.z, vers: "arriere", texte: "Correction...\n\nCopie 1 / 24\nNote : 98 %" });
  liste.push({
    x: TABLE_RESEAU.x,
    z: TABLE_RESEAU.z,
    vers: "arriere",
    place: "reseau",
    texte: "C:\\> ping 10.0.0.1\nDélai d'attente\ndépassé.\n\n** PANNE **\nAssieds-toi pour\nréparer_",
  });
  return liste;
}

/** Hauteur de l'écran (sa largeur est fixe), pour qu'il ait les proportions de la fenêtre du navigateur. */
export function hauteurEcran(largeurFenetre: number, hauteurFenetre: number): number {
  return (ECRAN_LARGEUR * hauteurFenetre) / largeurFenetre;
}

const DIRECTIONS: Record<Cote, { dx: number; dz: number }> = {
  avant: { dx: 0, dz: 1 },
  arriere: { dx: 0, dz: -1 },
  droite: { dx: 1, dz: 0 },
  gauche: { dx: -1, dz: 0 },
};
const OPPOSES: Record<Cote, Cote> = { avant: "arriere", arriere: "avant", droite: "gauche", gauche: "droite" };

/** Le lacet de qui regarde l'écran d'un poste (il fait face à l'opposé de l'écran). */
function lacetDevant(p: Poste): number {
  const { dx, dz } = DIRECTIONS[p.vers];
  return angle((Math.atan2(dx, dz) * 180) / Math.PI);
}

// Mesures d'un poste, à partir du centre de sa table : l'écran est vers l'avant de la table, la chaise derrière.
// pt(v, u) : le point à v cm vers la chaise et u cm de côté.
function mesures(p: Poste, ecranH: number) {
  const { dx, dz } = DIRECTIONS[p.vers];
  const pt = (v: number, u = 0) => ({ x: p.x + dx * v + dz * u, z: p.z + dz * v - dx * u });
  const table = p.haut ? TABLE_HAUTE : TABLE_Y;
  return { pt, table, moniteurH: ecranH + 13, ecranY: table + 14 + 6 + ecranH / 2, ecran: pt(3.5), siege: pt(72) };
}

/** Distance entre les yeux et l'écran quand on est assis : l'écran remplit alors exactement la vue. */
export function distanceAssis(ecranH: number): number {
  return ecranH / 2 / Math.tan(((CHAMP_ASSIS / 2) * Math.PI) / 180);
}

/** La caméra assise devant un poste : les yeux à la hauteur du centre de l'écran, droit devant. */
export function poseAssise(p: Poste, ecranH: number): Pose {
  const m = mesures(p, ecranH);
  const yeux = m.pt(3.5 + distanceAssis(ecranH));
  return { x: yeux.x, y: m.ecranY, z: yeux.z, lacet: lacetDevant(p), tangage: 0, champ: CHAMP_ASSIS };
}

/** Debout, un pas derrière sa chaise, qui regarde son écran d'un peu plus haut. */
export function poseDebout(p: Poste, ecranH: number): Pose {
  const m = mesures(p, ecranH);
  const recul = 72 + 63;
  const pieds = m.pt(recul);
  const tangage = (-Math.atan2(YEUX_DEBOUT - m.ecranY, recul - 3.5) * 180) / Math.PI;
  return { x: pieds.x, y: YEUX_DEBOUT, z: pieds.z, lacet: lacetDevant(p), tangage: tangage * 0.85, champ: CHAMP_DEBOUT };
}

/** Le centre de l'écran d'un poste, un point juste derrière (pour le fond noir de l'écran du site), et l'endroit
 * où il faut se tenir pour s'y asseoir. */
export function reperes(p: Poste, ecranH: number) {
  const m = mesures(p, ecranH);
  return { ecran: { ...m.ecran, y: m.ecranY }, derriere: m.pt(3), siege: m.siege };
}

// ---------- Faces ----------

function boite(faces: Face[], x: number, y: number, z: number, l: number, h: number, p: number, classe: string, sans: Orientation[] = ["bas"]) {
  const f = (face: Omit<Face, "classe">) => !sans.includes(face.vers) && faces.push({ ...face, classe });
  f({ x, y: y + h, z, l, h: p, vers: "haut" });
  f({ x, y, z, l, h: p, vers: "bas" });
  f({ x, y: y + h / 2, z: z + p / 2, l, h, vers: "avant" });
  f({ x, y: y + h / 2, z: z - p / 2, l, h, vers: "arriere" });
  f({ x: x + l / 2, y: y + h / 2, z, l: p, h, vers: "droite" });
  f({ x: x - l / 2, y: y + h / 2, z, l: p, h, vers: "gauche" });
}

// Le plancher en dalles d'environ 1,5 m : leurs arêtes lumineuses dessinent le quadrillage. De longues bandes fines
// pour les lignes faisaient clignoter la salle (voir « Salle 3D » dans globals.css).
function dalles(faces: Face[], x1: number, x2: number, z1: number, z2: number) {
  const nx = Math.max(1, Math.round((x2 - x1) / 150));
  const nz = Math.max(1, Math.round((z2 - z1) / 150));
  const l = (x2 - x1) / nx;
  const p = (z2 - z1) / nz;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) faces.push({ x: x1 + l * (i + 0.5), y: 0, z: z1 + p * (j + 0.5), l, h: p, vers: "haut", classe: "plancher" });
}

// Un mur percé d'une porte, vu d'un seul côté : deux pans et le linteau au-dessus.
function murAvecPorte(faces: Face[], x: number, z1: number, z2: number, vers: Orientation) {
  const pan = (a: number, b: number) => faces.push({ x, y: HAUTEUR / 2, z: (a + b) / 2, l: b - a, h: HAUTEUR, vers, classe: "mur" });
  pan(z1, PORTE.z1);
  pan(PORTE.z2, z2);
  faces.push({ x, y: (PORTE.haut + HAUTEUR) / 2, z: (PORTE.z1 + PORTE.z2) / 2, l: PORTE.z2 - PORTE.z1, h: HAUTEUR - PORTE.haut, vers, classe: "mur" });
}

// Un poste : boîtier, moniteur, clavier et chaise, décrits de face (largeur de côté, profondeur vers la chaise),
// puis tournés vers p.vers. assis : on y est assis, et son écran est la copie du site (voir salle-3d.tsx).
function poste(faces: Face[], p: Poste, ecranH: number, assis: boolean) {
  const m = mesures(p, ecranH);
  const devant = p.vers;
  const derriere = OPPOSES[p.vers];
  const deCote = devant === "gauche" || devant === "droite";
  const boiteP = (v: number, y: number, l: number, h: number, pr: number, classe: string, sans: Orientation[]) => {
    const c = m.pt(v);
    boite(faces, c.x, y, c.z, deCote ? pr : l, h, deCote ? l : pr, classe, sans);
  };
  const dessus = (v: number, y: number, l: number, pr: number, classe: string) => {
    const c = m.pt(v);
    faces.push({ x: c.x, y, z: c.z, l: deCote ? pr : l, h: deCote ? l : pr, vers: "haut", classe });
  };
  // Une face debout, tournée vers la chaise ou à l'opposé : sa largeur est de côté
  const debout = (v: number, u: number, y: number, l: number, h: number, vers: Orientation, classe: string, contenu?: string) => {
    const c = m.pt(v, u);
    faces.push({ x: c.x, y, z: c.z, l, h, vers, classe, contenu });
  };

  // Le boîtier du PC, et le moniteur posé dessus (comme les IBM PC de l'époque) : le dessus du boîtier est caché
  boiteP(-10, m.table, 42, 14, 40, "boitier", ["bas", "haut"]);
  boiteP(-12, m.table + 14, 38, m.moniteurH, 34, "moniteur", ["bas", devant]);
  const face = -12 + 34 / 2;
  if (assis) {
    // Le cadre autour de l'écran en quatre bandes : l'écran (le site lui-même) est un peu en retrait, dans le trou.
    const ecranBas = m.table + 14 + 6;
    const cote = (38 - ECRAN_LARGEUR) / 2;
    debout(face, 0, m.table + 14 + 3, 38, 6, devant, "moniteur");
    debout(face, 0, ecranBas + ecranH + 3.5, 38, 7, devant, "moniteur");
    for (const u of [-1, 1]) debout(face, u * (38 / 2 - cote / 2), ecranBas + ecranH / 2, cote, ecranH, devant, "moniteur");
  } else {
    debout(face, 0, m.table + 14 + m.moniteurH / 2, 38, m.moniteurH, devant, "moniteur ecran-eteint", p.texte);
  }
  dessus(22, m.table + 2.5, 44, 15, "clavier");

  // La chaise : un siège, un dossier vu des deux côtés, un pied. Aux postes surélevés, une chaise haute, avec son
  // repose-pieds.
  const siege = p.haut ? 72 : 46;
  dessus(72, siege, 44, 42, "chaise");
  const dossier = p.haut ? { y: siege + 22, h: 30 } : { y: 71, h: 42 };
  for (const vers of [devant, derriere]) debout(95, 0, dossier.y, 42, dossier.h, vers, "chaise");
  for (const vers of [devant, derriere]) debout(72, 0, siege / 2, 5, siege, vers, "chaise");
  if (p.haut) dessus(72, 28, 40, 40, "chaise repose-pied");
}

// Une table : le plateau ; le long des grands côtés, un bandeau sous le plateau ; aux deux bouts, un panneau jusqu'au sol.
function table(faces: Face[], x1: number, x2: number, z1: number, z2: number, y = TABLE_Y) {
  const x = (x1 + x2) / 2;
  const z = (z1 + z2) / 2;
  const lx = x2 - x1;
  const lz = z2 - z1;
  faces.push({ x, y, z, l: lx, h: lz, vers: "haut", classe: "table" });
  const bandeau = (cx: number, cz: number, l: number, vers: Orientation) => faces.push({ x: cx, y: y - 6, z: cz, l, h: 12, vers, classe: "table" });
  const panneau = (cx: number, cz: number, l: number, vers: Orientation) => faces.push({ x: cx, y: y / 2, z: cz, l, h: y, vers, classe: "table" });
  const [long, bout] = lx >= lz ? [bandeau, panneau] : [panneau, bandeau];
  long(x, z2, lx, "avant");
  long(x, z1, lx, "arriere");
  bout(x2, z, lz, "droite");
  bout(x1, z, lz, "gauche");
}

/** Toutes les faces de la salle. ecranH : hauteur des écrans, selon les proportions de la fenêtre ;
 * assis : l'ordinateur où l'on est assis, dont l'écran est la copie du site. */
export function faces(ecranH: number, assis: Place = "moi"): Face[] {
  const f: Face[] = [];
  const largeurClasse = CLASSE.x2 - CLASSE.x1;
  const profondeurClasse = CLASSE.z2 - CLASSE.z1;
  const largeurReseau = RESEAU.x2 - RESEAU.x1;
  const profondeurReseau = RESEAU.z2 - RESEAU.z1;

  // La classe : plancher quadrillé, murs (celui de droite percé de la porte de la salle réseau). Pas de plafond :
  // il serait noir comme le fond ; on ne voit que ses néons, et ça fait une face géante de moins à afficher.
  dalles(f, CLASSE.x1, CLASSE.x2, CLASSE.z1, CLASSE.z2);
  f.push({ x: 0, y: HAUTEUR / 2, z: CLASSE.z1, l: largeurClasse, h: HAUTEUR, vers: "avant", classe: "mur" });
  f.push({ x: 0, y: HAUTEUR / 2, z: CLASSE.z2, l: largeurClasse, h: HAUTEUR, vers: "arriere", classe: "mur" });
  f.push({ x: CLASSE.x1, y: HAUTEUR / 2, z: 0, l: profondeurClasse, h: HAUTEUR, vers: "droite", classe: "mur" });
  murAvecPorte(f, CLASSE.x2, CLASSE.z1, CLASSE.z2, "gauche");

  // La salle réseau, de l'autre côté de la porte
  const cx = (RESEAU.x1 + RESEAU.x2) / 2;
  const cz = (RESEAU.z1 + RESEAU.z2) / 2;
  dalles(f, RESEAU.x1, RESEAU.x2, RESEAU.z1, RESEAU.z2);
  f.push({ x: cx, y: HAUTEUR / 2, z: RESEAU.z1, l: largeurReseau, h: HAUTEUR, vers: "avant", classe: "mur", contenu: "schema" });
  f.push({ x: cx, y: HAUTEUR / 2, z: RESEAU.z2, l: largeurReseau, h: HAUTEUR, vers: "arriere", classe: "mur" });
  f.push({ x: RESEAU.x2, y: HAUTEUR / 2, z: cz, l: profondeurReseau, h: HAUTEUR, vers: "gauche", classe: "mur" });
  murAvecPorte(f, RESEAU.x1, RESEAU.z1, RESEAU.z2, "droite");
  // L'embrasure de la porte (l'épaisseur du mur)
  const e = 12;
  f.push({ x: CLASSE.x2 + e / 2 - 6, y: PORTE.haut / 2, z: PORTE.z1, l: e, h: PORTE.haut, vers: "avant", classe: "cadre" });
  f.push({ x: CLASSE.x2 + e / 2 - 6, y: PORTE.haut / 2, z: PORTE.z2, l: e, h: PORTE.haut, vers: "arriere", classe: "cadre" });
  f.push({ x: CLASSE.x2 + e / 2 - 6, y: PORTE.haut, z: (PORTE.z1 + PORTE.z2) / 2, l: e, h: PORTE.z2 - PORTE.z1, vers: "bas", classe: "cadre" });

  // Néons au plafond, au-dessus des allées
  for (const z of [-240, 0, 240]) for (const x of [-320, 0, 320]) f.push({ x, y: HAUTEUR - 1, z, l: 30, h: 120, vers: "bas", classe: "neon" });
  f.push({ x: cx, y: HAUTEUR - 1, z: cz, l: 30, h: 120, vers: "bas", classe: "neon" });

  // Les deux tableaux blancs derrière le bureau du prof et leur rebord, les fenêtres (la nuit dehors), les affiches,
  // l'horloge, l'écriteau de la porte
  for (const [x, contenu] of [[-170, "tableau-1"], [170, "tableau-2"]] as const) f.push({ x, y: 150, z: CLASSE.z1 + 1, l: 320, h: 120, vers: "avant", classe: "tableau", contenu });
  f.push({ x: 0, y: 88, z: CLASSE.z1 + 4, l: 660, h: 6, vers: "haut", classe: "table" });
  for (const z of [-250, -40]) f.push({ x: CLASSE.x1 + 1, y: 175, z, l: 160, h: 110, vers: "droite", classe: "fenetre" });
  f.push({ x: CLASSE.x1 + 1, y: 200, z: 190, l: 70, h: 95, vers: "droite", classe: "affiche", contenu: "rtfm" });
  f.push({ x: CLASSE.x1 + 1, y: 200, z: 310, l: 90, h: 95, vers: "droite", classe: "affiche", contenu: "binaire" });
  f.push({ x: CLASSE.x2 - 1, y: 180, z: -100, l: 110, h: 70, vers: "gauche", classe: "affiche", contenu: "manger" });
  f.push({ x: 0, y: 225, z: CLASSE.z2 - 1, l: 70, h: 30, vers: "arriere", classe: "affiche", contenu: "horloge" });
  f.push({ x: CLASSE.x2 - 1, y: 238, z: (PORTE.z1 + PORTE.z2) / 2, l: 110, h: 26, vers: "gauche", classe: "affiche", contenu: "porte" });

  // Tables, postes et bureau du prof
  for (const bloc of BLOCS) for (const [x1, x2] of TABLES) table(f, x1, x2, bloc.z1, bloc.z1 + 2 * LARGEUR_POSTE, bloc.haut ? TABLE_HAUTE : TABLE_Y);
  table(f, BUREAU_PROF.x - BUREAU_PROF.l / 2, BUREAU_PROF.x + BUREAU_PROF.l / 2, BUREAU_PROF.z - BUREAU_PROF.p / 2, BUREAU_PROF.z + BUREAU_PROF.p / 2);
  table(f, TABLE_RESEAU.x - 80, TABLE_RESEAU.x + 80, TABLE_RESEAU.z - 35, TABLE_RESEAU.z + 35);
  for (const p of postes()) poste(f, p, ecranH, p.place === assis);

  // Baies de serveurs, tournées vers la porte : leurs façades clignotent (voir salle-3d.tsx)
  const largeurBaie = (BAIES.z2 - BAIES.z1) / 3;
  for (let i = 0; i < 3; i++) {
    const z = BAIES.z1 + largeurBaie * (i + 0.5);
    boite(f, (BAIES.x1 + BAIES.x2) / 2, 0, z, BAIES.x2 - BAIES.x1, 200, largeurBaie - 4, "baie", ["bas", "gauche"]);
    f.push({ x: BAIES.x1, y: 100, z, l: largeurBaie - 4, h: 200, vers: "gauche", classe: "baie facade", contenu: i === 1 ? "baie-panneau" : "baie" });
  }
  return f;
}

// ---------- Déplacements ----------

/** Les obstacles : murs (avec l'ouverture de la porte), tables et baies. */
export function obstacles(): Obstacle[] {
  const mur = (x1: number, z1: number, x2: number, z2: number): Obstacle => ({ x1: x1 - 1, z1: z1 - 1, x2: x2 + 1, z2: z2 + 1 });
  const liste: Obstacle[] = [
    mur(CLASSE.x1, CLASSE.z1, CLASSE.x2, CLASSE.z1),
    mur(CLASSE.x1, CLASSE.z2, CLASSE.x2, CLASSE.z2),
    mur(CLASSE.x1, CLASSE.z1, CLASSE.x1, CLASSE.z2),
    mur(CLASSE.x2, CLASSE.z1, CLASSE.x2, PORTE.z1),
    mur(CLASSE.x2, PORTE.z2, CLASSE.x2, CLASSE.z2),
    mur(RESEAU.x1, RESEAU.z1, RESEAU.x2, RESEAU.z1),
    mur(RESEAU.x1, RESEAU.z2, RESEAU.x2, RESEAU.z2),
    mur(RESEAU.x2, RESEAU.z1, RESEAU.x2, RESEAU.z2),
    { x1: BAIES.x1, z1: BAIES.z1, x2: BAIES.x2, z2: BAIES.z2 },
    { x1: BUREAU_PROF.x - BUREAU_PROF.l / 2, z1: BUREAU_PROF.z - BUREAU_PROF.p / 2, x2: BUREAU_PROF.x + BUREAU_PROF.l / 2, z2: BUREAU_PROF.z + BUREAU_PROF.p / 2 },
    { x1: TABLE_RESEAU.x - 80, z1: TABLE_RESEAU.z - 35, x2: TABLE_RESEAU.x + 80, z2: TABLE_RESEAU.z + 35 },
  ];
  for (const bloc of BLOCS) for (const [x1, x2] of TABLES) liste.push({ x1, z1: bloc.z1, x2, z2: bloc.z1 + 2 * LARGEUR_POSTE });
  return liste;
}

export function bloque(x: number, z: number, liste: Obstacle[], rayon = RAYON): boolean {
  return liste.some((o) => x > o.x1 - rayon && x < o.x2 + rayon && z > o.z1 - rayon && z < o.z2 + rayon);
}

/** Avance de (dx, dz) sans traverser les obstacles : on glisse le long d'un mur au lieu de s'y arrêter net. */
export function deplacer(x: number, z: number, dx: number, dz: number, liste: Obstacle[]): { x: number; z: number } {
  if (!bloque(x + dx, z, liste)) x += dx;
  if (!bloque(x, z + dz, liste)) z += dz;
  return { x, z };
}

/** Ramène un angle entre -180 et 180 degrés. */
export function angle(a: number): number {
  return ((((a + 180) % 360) + 360) % 360) - 180;
}

/** Le poste devant lequel on peut s'asseoir : assez proche de sa chaise et tourné vers son écran. */
export function posteAPortee(pose: Pose, liste: Poste[], ecranH: number): Poste | null {
  for (const p of liste) {
    if (!p.place) continue;
    const { ecran, siege } = reperes(p, ecranH);
    if (Math.hypot(pose.x - siege.x, pose.z - siege.z) > 85) continue;
    // Lacet qui regarde droit vers l'écran : 0 vers les z négatifs, positif vers la gauche
    const vise = (Math.atan2(-(ecran.x - pose.x), -(ecran.z - pose.z)) * 180) / Math.PI;
    if (Math.abs(angle(vise - pose.lacet)) < 55) return p;
  }
  return null;
}

/** Dans quelle salle on se trouve, pour l'invite affichée en haut de l'écran. */
export function lieu(x: number): string {
  return x > CLASSE.x2 ? "C:\\DEPINFO\\RESEAU>" : "C:\\DEPINFO\\CLASSE>";
}
