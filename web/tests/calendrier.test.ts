import { describe, expect, it } from "vitest";
import { construireCalendrier, semainesDuMois } from "@/lib/calendrier";
import { calendrierScolaire, laboratoires, profs, profsHoraire } from "@/lib/donnees";
import { positionnerPlages } from "@/lib/horaire";
import { analyserCalendrier, type TextePdf } from "@/lib/calendrier-pdf";
import { fusionnerDispos } from "@/lib/horaire";
import { etatLabo, etatProf, joursExamensCommuns, occupationsDuJour, occupationsLocal, normaliserLocal, prochainCours, prochaineDispo, profsUtiles, resumeMaintenant } from "@/lib/maintenant";
import fixture from "./fixtures/calendrier-2026-2027.json";
import type { Plage } from "@/app/_types/prof";

const plages: Plage[] = [
  { jour: "lundi", debut: "08:00", fin: "11:00", type: "cours", cours: "420-1P6-EM" },
  { jour: "mardi", debut: "13:00", fin: "16:00", type: "cours", cours: "420-2P6-EM" },
  { jour: "lundi", debut: "13:00", fin: "14:00", type: "dispo" },
];
const cal = construireCalendrier(calendrierScolaire(), {
  plages,
  evenements: [{ date: "2026-11-03", au: "2026-11-04", titre: "Colloque", type: "absence" }],
  sessionId: "A2026",
});
const seances = (iso: string) => cal.get(iso)?.evenements.filter((e) => e.source === "seance").map((e) => e.cours) ?? [];

describe("construireCalendrier", () => {
  it("place les cours un jour normal", () => {
    expect(seances("2026-08-31")).toEqual(["420-1P6-EM"]);
    expect(seances("2026-09-01")).toEqual(["420-2P6-EM"]);
  });
  it("ne projette que les cours, pas les dispos", () => expect(seances("2026-08-31")).toHaveLength(1));
  it("pas de cours un jour férié", () => {
    expect(cal.get("2026-09-07")?.sansCours).toBe(true);
    expect(seances("2026-09-07")).toEqual([]);
  });
  it("mardi 6 octobre suit l'horaire du lundi", () => expect(seances("2026-10-06")).toEqual(["420-1P6-EM"]));
  it("rien hors de la session", () => expect(seances("2027-01-11")).toEqual([]));
  it("étale un événement sur plusieurs jours", () => {
    for (const d of ["2026-11-03", "2026-11-04"]) expect(cal.get(d)?.evenements.some((e) => e.titre === "Cours annulé")).toBe(true);
  });
});

it("semainesDuMois commence un lundi et couvre le mois", () => {
  for (let m = 0; m < 12; m++) {
    const s = semainesDuMois(2026, m);
    expect(s[0][0].getDay()).toBe(1);
    const jours = s.flat().filter((d) => d.getMonth() === m).length;
    expect(jours).toBe(new Date(2026, m + 1, 0).getDate());
  }
});

it("positionnerPlages met côte à côte les plages qui se chevauchent", () => {
  const p = positionnerPlages([
    { jour: "vendredi", debut: "08:00", fin: "11:00", type: "cours" },
    { jour: "vendredi", debut: "10:00", fin: "11:00", type: "centre-aide" },
    { jour: "vendredi", debut: "11:00", fin: "12:00", type: "dispo" },
  ]).vendredi;
  expect(p.map((x) => [x.colonne, x.colonnes])).toEqual([[0, 2], [1, 2], [0, 1]]);
});

// ---------- Calendrier officiel (PDF) ----------
const textes: TextePdf[] = (fixture as [number, number, number, number, string][]).map(([x, y, l, h, t]) => ({ x, y, l, h, t }));

describe("analyserCalendrier", () => {
  const c = analyserCalendrier(textes);
  const du = (iso: string) => c.journees.filter((j) => j.date <= iso && iso <= (j.au ?? j.date)).map((j) => j.code ?? j.type);
  it("lit les sessions et la date de révision", () => {
    expect(c).toMatchObject({ annee: "2026-2027", revise: "2026-11-17" });
    expect(c.sessions).toMatchObject([
      { id: "A2026", debut: "2026-08-24", fin: "2026-12-24" },
      { id: "H2027", debut: "2027-01-25", fin: "2027-06-01" },
    ]);
  });
  it("lit la relâche, les JR et les EC", () => {
    expect(du("2026-10-14")).toEqual(["relache", "JM"]);
    expect(du("2027-03-16")).toEqual(["relache", "JP"]);
    expect(du("2026-11-11")).toEqual(["JR*"]);
    for (const d of ["2026-12-10", "2027-04-07", "2027-05-18", "2027-05-19"]) expect(du(d)).toEqual(["JR"]);
    for (const d of ["2026-12-15", "2026-12-18", "2026-12-21", "2027-05-24", "2027-05-27", "2027-05-28"]) expect(du(d)).toEqual(["EC"]);
    expect(du("2026-12-16").sort()).toEqual(["EC", "EUL"]);
  });
  it("lit les horaires modifiés et la journée marquée d'une image", () => {
    expect(c.journees.filter((j) => j.horaireDu).map((j) => [j.date, j.horaireDu])).toEqual([["2026-10-06", "lundi"], ["2027-03-30", "vendredi"], ["2027-04-23", "mercredi"], ["2027-05-10", "mercredi"]]);
    expect(du("2027-04-21")).toEqual(["suspension"]);
  });
  it("nomme les congés", () => expect(c.journees.find((j) => j.date === "2027-03-26")?.titre).toContain("Vendredi saint"));
  it("refuse un PDF dont une case ne tombe pas sur le bon jour", () => {
    const faux = textes.map((t) => (t.t === "11 JR*" ? { ...t, t: "12 JR*" } : t));
    expect(() => analyserCalendrier(faux)).toThrow("2026-11-11");
  });
});

describe("absences et déplacements", () => {
  const c = construireCalendrier(calendrierScolaire(), {
    plages,
    sessionId: "A2026",
    evenements: [
      { date: "2026-11-11", remplace: "2026-11-09", type: "deplacement", cours: "420-1P6-EM" },
      { date: "2026-11-17", type: "absence", titre: "Maladie" },
    ],
  });
  it("marque le cours d'origine et l'ajoute en JR, à la même heure", () => {
    expect(c.get("2026-11-09")?.evenements.find((e) => e.source === "seance")?.annulee).toContain("déplacé au mercredi 11 novembre");
    expect(c.get("2026-11-11")?.evenements.find((e) => e.type === "deplacement")).toMatchObject({ heure: "08:00–11:00", cours: "420-1P6-EM" });
  });
  it("annule les cours pendant une absence", () => expect(c.get("2026-11-17")?.evenements.find((e) => e.source === "seance")?.annulee).toBe("annulé"));
});

describe("en ce moment", () => {
  const scolaire = calendrierScolaire();
  const p = (type: Plage["type"], jour: string, debut: string, fin: string, local: string, cours?: string): Plage => ({ type, jour, debut, fin, local, cours });
  const prof = { session: "A2026", plages: [p("centre-aide", "vendredi", "10:00", "11:00", "D-0008"), p("dispo", "vendredi", "11:00", "12:00", "D-0008"), p("dispo", "vendredi", "13:00", "15:00", "E-211"), p("cours", "lundi", "08:00", "11:00", "D-0704", "420-5N6-EM")] };
  it("fusionne les disponibilités qui se suivent dans le même local", () => {
    expect(fusionnerDispos(prof.plages).map((d) => [d.debut, d.fin, d.local])).toEqual([["10:00", "12:00", "D-0008"], ["13:00", "15:00", "E-211"]]);
  });
  it("dit où est le prof", () => {
    expect(etatProf(prof, scolaire, new Date(2026, 10, 27, 10, 30))).toMatchObject({ etat: "dispo", local: "D-0008", fin: "12:00" });
    expect(etatProf(prof, scolaire, new Date(2026, 10, 23, 9, 0))).toMatchObject({ etat: "en-classe", local: "D-0704" });
    expect(etatProf(prof, scolaire, new Date(2026, 9, 16, 10, 30)).etat).toBe("inconnu"); // relâche
    expect(etatProf({ ...prof, calendrier: [{ date: "2026-11-27", type: "absence" }] }, scolaire, new Date(2026, 10, 27, 10, 30)).etat).toBe("absent");
    expect(prochaineDispo(prof, scolaire, new Date(2026, 10, 27, 12, 0))).toMatchObject({ iso: "2026-11-27", debut: "13:00", local: "E-211" });
  });
  it("ne dit « libre » que si l'horaire du labo est complet", () => {
    const profs = [{ id: "a.b", nom: "A B", ...prof }];
    const labo = { local: "D-704", session: "A2026", complet: true, ouverture: "08:00", fermeture: "18:00", occupations: [] };
    expect(etatLabo(labo, profs, scolaire, new Date(2026, 10, 23, 9, 0))).toMatchObject({ etat: "occupe", jusqua: "11:00" });
    expect(etatLabo(labo, profs, scolaire, new Date(2026, 10, 23, 12, 0))).toMatchObject({ etat: "libre", jusqua: "18:00" });
    expect(etatLabo({ ...labo, complet: false }, profs, scolaire, new Date(2026, 10, 23, 12, 0)).etat).toBe("inconnu");
  });
  it("une date d'un prof avec local et heures occupe le local, même un jour sans cours réguliers", () => {
    const examen = { date: "2026-12-18", titre: "Examen final", type: "examen" as const, cours: "420-1P6-EM", debut: "08:00", fin: "11:00", local: "D-704" };
    const profs = [
      { id: "a.b", nom: "A B", ...prof, calendrier: [{ ...examen, groupe: "1010" }] },
      { id: "c.d", nom: "C D", ...prof, calendrier: [{ ...examen, groupe: "1020" }, { date: "2026-12-18", type: "absence" as const, local: "D-0704", debut: "12:00", fin: "13:00" }] },
    ];
    const labo = { local: "D-0704", session: "A2026", complet: true, ouverture: "08:00", fermeture: "18:00", occupations: [] };
    // Le 18 décembre : évaluations terminales communes. Les deux groupes du même examen sont réunis.
    expect(etatLabo(labo, profs, scolaire, new Date(2026, 11, 18, 7, 55))).toMatchObject({ etat: "occupe", jusqua: "11:00", occupation: { titre: "Examen final", groupe: "1010, 1020", prof: "A B, C D" } });
    // En dehors de ses examens, le labo reste ouvert aux étudiants
    expect(etatLabo(labo, profs, scolaire, new Date(2026, 11, 18, 12, 30))).toMatchObject({ etat: "libre", jusqua: "18:00" });
    expect(prochainCours(labo, profs, scolaire, new Date(2026, 11, 17, 18))).toMatchObject({ iso: "2026-12-18", occupation: { debut: "08:00", cours: "420-1P6-EM" } });
    expect(resumeMaintenant(profs, [labo], scolaire, new Date(2026, 11, 18, 9)).prochainLibre).toEqual({ local: "D-0704", heure: "11:00" });
    // Un jour JR, on ne sait pas : le labo n'est pas dit libre
    const jr = { date: "2026-12-10", titre: "Reprise", type: "deplacement" as const, cours: "420-1P6-EM", debut: "08:00", fin: "11:00", local: "D-0704" };
    expect(etatLabo(labo, [{ id: "a.b", nom: "A B", ...prof, calendrier: [jr] }], scolaire, new Date(2026, 11, 10, 12))).toMatchObject({ etat: "inconnu", raison: "Journée particulière d'enseignement (reprises)" });
    expect(resumeMaintenant([{ id: "a.b", nom: "A B", ...prof, calendrier: [jr] }], [labo], scolaire, new Date(2026, 11, 10, 9)).prochainLibre).toBeUndefined();
  });
});

describe("horaire officiel des locaux (A2026)", () => {
  const scolaire = calendrierScolaire();
  const a = (jour: number, h: number, m = 0) => resumeMaintenant(profsHoraire(), laboratoires(), scolaire, new Date(2026, 10, jour, h, m));
  const libres = (jour: number, h: number, m = 0) => a(jour, h, m).libres.map(({ l }) => l.local).sort();
  it("liste les locaux sans cours", () => {
    expect(libres(23, 11, 30)).toEqual(["D-0007", "D-0008", "D-0604", "D-0605", "D-0620", "D-0622", "D-0624", "D-0704"]); // lundi
    expect(libres(25, 13, 0)).toHaveLength(12); // mercredi : trou de l'horaire
  });
  it("ne compte pas la pause de 10 minutes entre deux cours", () => {
    expect(a(24, 15, 5).etats.find(({ l }) => l.local === "D-0003")!.e).toMatchObject({ etat: "occupe", jusqua: "18:00" });
    expect(a(23, 8, 2).etats.find(({ l }) => l.local === "D-0003")!.e).toMatchObject({ etat: "occupe", jusqua: "13:00" });
  });
  it("ne compte pas deux fois le cours d'une fiche de prof", () => {
    const labo = laboratoires().find((l) => l.local === "D-0003")!;
    expect(occupationsLocal("D-0003", "A2026", labo, profsHoraire())).toHaveLength(labo.occupations.length);
  });
  it("n'affiche aucun local libre un jour de JR, la fin de semaine ou à une autre session", () => {
    expect(a(11, 12)).toMatchObject({ libres: [], raison: expect.stringContaining("pas de cours réguliers") });
    expect(a(28, 12)).toMatchObject({ libres: [], raison: "C'est la fin de semaine" });
    expect(resumeMaintenant([], laboratoires(), scolaire, new Date(2027, 1, 8, 12)).libres).toEqual([]);
  });
  it("les groupes du soir occupent leur local même un jour sans cours réguliers", () => {
    expect(a(11, 19).etats.find(({ l }) => l.local === "D-0620")!.e).toMatchObject({ etat: "occupe", jusqua: "23:00" });
    expect(a(11, 12).etats.find(({ l }) => l.local === "D-0620")!.e.etat).toBe("inconnu");
  });
  it("donne le prochain cours de chaque local", () => {
    const prochain = (local: string, mois: number, jour: number, h: number, m = 0) =>
      prochainCours(laboratoires().find((l) => l.local === local)!, profsHoraire(), scolaire, new Date(2026, mois - 1, jour, h, m));
    expect(prochain("D-0003", 11, 23, 7)).toMatchObject({ iso: "2026-11-23", occupation: { debut: "08:10", groupe: "1030" } });
    expect(prochain("D-0003", 11, 23, 9)).toMatchObject({ iso: "2026-11-23", occupation: { debut: "10:30", groupe: "1040" } });
    // À 8:02, le cours de 8:10 est déjà affiché comme « occupé »
    expect(prochain("D-0003", 11, 23, 8, 2)).toMatchObject({ iso: "2026-11-23", occupation: { debut: "10:30" } });
    expect(prochain("D-0003", 11, 23, 16)).toMatchObject({ iso: "2026-11-24", occupation: { debut: "09:10" } });
    // La fin de semaine, puis un JR (2026-12-10) : on passe à la prochaine journée de cours
    expect(prochain("D-0003", 11, 28, 12)).toMatchObject({ iso: "2026-11-30" });
    expect(prochain("D-0003", 12, 9, 18)).toMatchObject({ iso: "2026-12-11" });
    // Le 6 octobre (mardi) suit l'horaire du lundi ; le soir (AEC) suit le vrai jour
    expect(prochain("D-0003", 10, 6, 7)).toMatchObject({ iso: "2026-10-06", occupation: { debut: "08:10", groupe: "1030" } });
    expect(prochain("D-0620", 10, 6, 17, 30)).toMatchObject({ iso: "2026-10-06", occupation: { cours: "420-C73-RO" } });
    expect(prochain("D-0620", 11, 11, 12)).toMatchObject({ iso: "2026-11-11", occupation: { debut: "18:00" } });
    // Hors session
    expect(prochain("D-0003", 12, 30, 12)).toBeUndefined();
  });
  it("le soir, les locaux sans cours sont libres jusqu'à la fermeture", () => {
    expect(a(23, 21).libres.length).toBeGreaterThan(0);
    expect(a(23, 21).libres.every(({ e }) => e.jusqua === "23:00")).toBe(true);
    expect(a(23, 21)).toMatchObject({ prochainLibre: undefined, raison: undefined, heures: "Les labos ferment à 23h00." });
  });
  it("dit quand les labos ferment et rouvrent", () => {
    for (const [jour, h, m] of [[23, 23, 0], [24, 0, 30], [24, 6, 59]]) expect(a(jour, h, m)).toMatchObject({ libres: [], prochainLibre: undefined, raison: undefined, heures: "Les labos rouvrent à 7h00." });
    expect(a(24, 7)).toMatchObject({ heures: "Les labos ferment à 23h00." });
    expect(a(24, 22, 59)).toMatchObject({ heures: "Les labos ferment à 23h00." });
    // Vendredi soir et veille de JR : pas de promesse pour le lendemain
    expect(a(27, 23, 30).heures).toBe("Les labos sont fermés.");
    expect(a(10, 23, 30).heures).toBe("Les labos sont fermés.");
    // Fin de semaine et JR : rien
    expect(a(28, 12).heures).toBeUndefined();
    expect(a(11, 12).heures).toBeUndefined();
  });
  it("un groupe n'est jamais dans deux locaux à la fois", () => {
    const vus = new Map<string, string[]>();
    for (const l of laboratoires())
      for (const o of l.occupations) {
        if (!o.cours) continue;
        const cle = `${o.cours} ${o.groupe} ${o.jour}`;
        for (const autre of vus.get(cle) ?? []) expect(o.fin <= autre.slice(0, 5) || o.debut >= autre.slice(6), `${cle} ${o.debut} ${autre}`).toBe(true);
        vus.set(cle, [...(vus.get(cle) ?? []), `${o.debut}-${o.fin}`]);
      }
  });
});

describe("horaires de profs préremplis avec l'horaire des locaux", () => {
  const scolaire = calendrierScolaire();
  const preremplis = profs().filter((p) => p.horaire?.prerempli);
  it("chaque plage préremplie correspond à l'horaire officiel d'un local", () => {
    expect(preremplis.length).toBe(2);
    for (const p of preremplis)
      for (const x of p.horaire!.plages) {
        const labo = laboratoires().find((l) => normaliserLocal(l.local) === normaliserLocal(x.local!));
        const officielle = labo?.occupations.find((o) => o.jour === x.jour && o.cours === x.cours && o.groupe === x.groupe && o.fin === x.fin && o.debut.slice(0, 2) === x.debut.slice(0, 2));
        expect(officielle, `${p.id} ${x.jour} ${x.debut} ${x.cours}`).toBeDefined();
      }
  });
  it("deux cours de 5 h qui se suivent sont deux séances de 2 h 30", () => {
    const marsolais = profs().find((p) => p.id === "david.marsolais")!.horaire!.plages.filter((x) => x.jour === "lundi");
    expect(marsolais.map((x) => [x.debut, x.fin, x.groupe])).toEqual([["08:00", "10:30", "1030"], ["10:30", "13:00", "1040"]]);
    for (const l of laboratoires())
      for (const a of l.occupations) for (const b of l.occupations) expect(a !== b && a.jour === b.jour && a.debut < b.fin && b.debut < a.fin, `${l.local} ${a.jour} ${a.debut}`).toBe(false);
  });
  it("un cours prérempli ne rend jamais un prof « disponible »", () => {
    for (const p of preremplis) expect(resumeMaintenant([{ ...p, plages: p.horaire!.plages }], [], scolaire, new Date(2026, 10, 23, 11, 30)).dispos).toEqual([]);
  });
  it("dit où le prof est en classe", () => {
    const leduc = profsHoraire().find((p) => p.id === "kevin.leduc")!;
    expect(etatProf(leduc, scolaire, new Date(2026, 10, 23, 16, 0))).toMatchObject({ etat: "en-classe", local: "D-0003", cours: "420-SN1-RE" });
  });
  it("garde dans le bandeau seulement les profs utiles, sans rien changer au résultat", () => {
    const utiles = profsUtiles(profsHoraire(), laboratoires());
    expect(utiles.map((p) => p.id).sort()).toEqual(["joris.deguet", "po.brillant"]);
    for (const h of [9, 11, 13, 16]) {
      const [tous, reduits] = [profsHoraire(), utiles].map((l) => resumeMaintenant(l, laboratoires(), scolaire, new Date(2026, 10, 27, h, 30)));
      expect(reduits.libres).toEqual(tous.libres);
      expect(reduits.dispos).toEqual(tous.dispos);
    }
  });
  it("garde aussi un prof pour ses examens dans un labo, mais seulement eux", () => {
    // Ses cours sont tous dans l'horaire officiel : sans ses examens, il ne changerait rien au bandeau
    const leduc = profsHoraire().find((p) => p.id === "kevin.leduc")!;
    const examen = { date: "2026-12-18", titre: "Examen final", type: "examen" as const, cours: "420-SN1-RE", groupe: "1120", debut: "08:00", fin: "11:00", local: "D-0003" };
    const avecExamen = { ...leduc, calendrier: [examen, { date: "2026-12-07", titre: "Remise du TP3", type: "remise" as const, cours: "420-SN1-RE" }] };
    const tous = [...profsHoraire().filter((p) => p.id !== leduc.id), avecExamen];
    const utiles = profsUtiles(tous, laboratoires());
    expect(utiles.find((p) => p.id === leduc.id)).toMatchObject({ plages: [], calendrier: [examen] });
    for (const date of [new Date(2026, 10, 23, 16), new Date(2026, 11, 18, 9), new Date(2026, 11, 18, 12)])
      expect(resumeMaintenant(utiles, laboratoires(), scolaire, date).etats).toEqual(resumeMaintenant(tous, laboratoires(), scolaire, date).etats);
  });
});

describe("les labos les jours d'examens communs", () => {
  const scolaire = calendrierScolaire();
  it("trouve les jours d'évaluations terminales communes des 14 prochains jours", () => {
    expect(joursExamensCommuns(scolaire, "2026-12-11")).toEqual(["2026-12-15", "2026-12-16", "2026-12-18", "2026-12-21"]);
    expect(joursExamensCommuns(scolaire, "2026-12-02")).toEqual(["2026-12-15"]);
    expect(joursExamensCommuns(scolaire, "2026-12-01")).toEqual([]);
    expect(joursExamensCommuns(scolaire, "2026-12-22")).toEqual([]);
  });
  it("ces jours-là, les labos sont ouverts et libres en dehors des examens", () => {
    const a = (jour: number, h: number, m = 0) => resumeMaintenant(profsHoraire(), laboratoires(), scolaire, new Date(2026, 11, jour, h, m));
    expect(a(18, 13).libres).toHaveLength(12);
    expect(a(18, 13).etats.find(({ l }) => l.local === "D-0620")?.e).toMatchObject({ etat: "libre", jusqua: "18:00" }); // cours du soir (AEC)
    expect(a(18, 13)).toMatchObject({ examensCommuns: true, heures: "Les labos ferment à 23h00." });
    expect(a(17, 23, 30)).toMatchObject({ examensCommuns: false, heures: "Les labos rouvrent à 7h00." }); // la veille
    expect(a(23, 23, 30).heures).toBe("Les labos sont fermés."); // le 24 : journée de reprise
  });
  it("ces jours-là, un labo n'a que ses examens et ses groupes du soir", () => {
    const labo = laboratoires().find((l) => l.local === "D-0620")!;
    const examen = { date: "2026-12-15", titre: "Examen final", type: "examen" as const, cours: "420-5V6-EM", groupe: "1010", debut: "08:00", fin: "11:00", local: "D-0620" };
    const profs = [...profsHoraire(), { id: "a.b", nom: "A B", session: "A2026", plages: [], calendrier: [examen] }];
    const duJour = (iso: string) => occupationsDuJour(labo, profs, scolaire, iso).map((o) => `${o.debut} ${o.cours ?? o.titre}`);
    expect(duJour("2026-12-15")).toEqual(["08:00 420-5V6-EM", "18:00 420-C73-RO", "22:00 Occupé (cours non précisé dans le PDF)"]);
    // Le 14 décembre, évaluations selon l'horaire régulier : les cours du lundi ont lieu
    expect(duJour("2026-12-14")).toEqual(["08:10 420-3T5-EM", "12:10 420-3T5-EM", "15:10 420-1C5-EM", "18:00 420-AK5-RO"]);
    expect(duJour("2027-01-10")).toEqual([]); // entre deux sessions
  });
});
