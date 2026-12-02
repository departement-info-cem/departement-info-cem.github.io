import { describe, expect, it } from "vitest";
import { angle, bloque, deplacer, distanceAssis, faces, hauteurEcran, lieu, obstacles, poseAssise, poseDebout, posteAPortee, postes, reperes, type Pose } from "@/lib/salle";

const ecranH = hauteurEcran(1280, 800);
const liste = postes();
const murs = obstacles();
const moi = liste.find((p) => p.place === "moi")!;
const reseau = liste.find((p) => p.place === "reseau")!;
const debout = (x: number, z: number, lacet: number): Pose => ({ x, y: 160, z, lacet, tangage: 0, champ: 72 });

describe("écran et pose assise", () => {
  it("garde les proportions de la fenêtre", () => expect(hauteurEcran(1280, 800)).toBe(20));
  // L'écran de 20 cm doit remplir les 28° du champ de vue assis
  it("place les yeux à la distance où l'écran remplit la vue", () => {
    const d = distanceAssis(ecranH);
    expect((2 * Math.atan(ecranH / 2 / d) * 180) / Math.PI).toBeCloseTo(28);
  });
  it.each([["sa place", moi], ["le terminal de la salle réseau", reseau]])("met les yeux à la hauteur du centre de l'écran, droit devant (%s)", (_, p) => {
    const pose = poseAssise(p, ecranH);
    const { ecran } = reperes(p, ecranH);
    expect(pose.y).toBe(ecran.y);
    expect(Math.hypot(pose.x - ecran.x, pose.z - ecran.z)).toBeCloseTo(distanceAssis(ecranH));
    // Le regard va droit sur l'écran
    const vise = (Math.atan2(-(ecran.x - pose.x), -(ecran.z - pose.z)) * 180) / Math.PI;
    expect(angle(vise - pose.lacet)).toBeCloseTo(0);
    expect(pose.tangage).toBe(0);
  });
});

describe("disposition", () => {
  const eleves = liste.filter((p) => p.place !== "reseau" && !p.texte.startsWith("Correction"));
  it("a 24 postes d'élèves et celui du prof", () => {
    expect(eleves).toHaveLength(24);
    expect(liste).toHaveLength(26);
  });
  it("surélève les 12 postes du fond", () => {
    const hauts = eleves.filter((p) => p.haut);
    expect(hauts).toHaveLength(12);
    expect(Math.min(...hauts.map((p) => p.z))).toBeGreaterThan(Math.max(...eleves.filter((p) => !p.haut).map((p) => p.z)));
  });
  it("assoit les élèves de côté par rapport aux tableaux", () => {
    expect(eleves.every((p) => p.vers === "gauche" || p.vers === "droite")).toBe(true);
  });
});

describe("obstacles", () => {
  it.each([["sa place", moi], ["le terminal de la salle réseau", reseau]])("laisse de la place pour se lever derrière sa chaise (%s)", (_, poste) => {
    const p = poseDebout(poste, ecranH);
    expect(bloque(p.x, p.z, murs)).toBe(false);
  });
  it("met chaque chaise hors des tables, dans une allée", () => {
    for (const p of liste) {
      const { siege } = reperes(p, ecranH);
      expect(bloque(siege.x, siege.z, murs)).toBe(false);
    }
  });
  it("laisse passer par la porte de la salle réseau, au bout de l'allée entre les deux blocs", () => {
    let pos = { x: 0, z: 105 };
    for (let i = 0; i < 60; i++) pos = deplacer(pos.x, pos.z, 10, 0, murs);
    expect(pos.x).toBeGreaterThan(500);
    expect(lieu(pos.x)).toBe("C:\\DEPINFO\\RESEAU>");
  });
  it("arrête au mur à côté de la porte", () => {
    let pos = { x: 600, z: -50 };
    for (let i = 0; i < 20; i++) pos = deplacer(pos.x, pos.z, -10, 0, murs);
    expect(lieu(pos.x)).toBe("C:\\DEPINFO\\RESEAU>");
  });
  it("fait glisser le long d'un mur au lieu d'arrêter net", () => {
    const pos = deplacer(0, 370, 10, 10, murs);
    expect(pos).toEqual({ x: 10, z: 370 });
  });
});

describe("s'asseoir", () => {
  it("propose sa place quand on vient de se lever, tourné vers son écran", () => {
    expect(posteAPortee(poseDebout(moi, ecranH), liste, ecranH)).toBe(moi);
  });
  it("ne la propose pas si on regarde ailleurs", () => {
    const p = poseDebout(moi, ecranH);
    expect(posteAPortee({ ...p, lacet: angle(p.lacet + 180) }, liste, ecranH)).toBeNull();
  });
  it("ne la propose pas de trop loin", () => expect(posteAPortee(debout(moi.x, 0, 0), liste, ecranH)).toBeNull());
  it("propose le terminal de la salle réseau, face au mur du fond", () => {
    const { siege } = reperes(reseau, ecranH);
    expect(posteAPortee(debout(siege.x, siege.z, 180), liste, ecranH)).toBe(reseau);
  });
});

describe("angle", () => {
  it.each([[190, -170], [-190, 170], [360, 0], [45, 45]])("%d° -> %d°", (a, attendu) => expect(angle(a)).toBe(attendu));
});

describe("faces", () => {
  it("décrit une salle complète, sans dimension nulle", () => {
    const toutes = faces(ecranH);
    expect(toutes.length).toBeGreaterThan(100);
    expect(toutes.every((f) => f.l > 0 && f.h > 0)).toBe(true);
  });
  it("a deux tableaux blancs", () => expect(faces(ecranH).filter((f) => f.classe === "tableau")).toHaveLength(2));
  // L'écran de l'ordinateur où l'on est assis est la copie du site : il n'est pas dessiné éteint
  it.each(["moi", "reseau"] as const)("laisse l'écran de l'ordinateur où l'on est assis pour le site (%s)", (assis) => {
    expect(faces(ecranH, assis).filter((f) => f.classe.includes("ecran-eteint"))).toHaveLength(liste.length - 1);
  });
});
