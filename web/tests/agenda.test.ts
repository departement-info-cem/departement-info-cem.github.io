import { describe, expect, it } from "vitest";
import type { Prof } from "@/app/_types/prof";
import { agendasDesGroupes, cheminAgendaProf, echapper, evenementsDuProf, examensDuGroupe, fichierAgenda, replier, seancesDuGroupe, texteAgenda } from "@/lib/agenda";
import { chemin } from "@/lib/chemins";
import { calendrierScolaire } from "@/lib/donnees";
import type { DonneesMesCours, GroupeCours } from "@/lib/mes-cours";

const groupe: GroupeCours = {
  cours: "420-5N6-EM",
  prof: "joris.deguet",
  groupe: "1020",
  session: "A2026",
  seances: [
    { jour: "lundi", debut: "15:00", fin: "18:00", local: "D-0624" },
    { jour: "mercredi", debut: "9:00", fin: "12:00", local: "D-0605" },
  ],
};
const donnees: DonneesMesCours = {
  groupes: { "420-5N6-EM": [groupe, { ...groupe, groupe: "1010", seances: [{ jour: "mardi", debut: "08:00", fin: "11:00" }] }] },
  profs: {
    "joris.deguet": {
      nom: "Joris Deguet",
      session: "A2026",
      cours: ["420-5N6-EM"],
      aide: [],
      dispos: [],
      calendrier: [
        { date: "2026-11-02", type: "absence" },
        { date: "2026-11-09", type: "absence", cours: "420-5N6-EM", groupe: "1010" },
        { date: "2026-12-10", remplace: "2026-12-02", type: "deplacement", cours: "420-5N6-EM", groupe: "1020" },
      ],
    },
  },
  cours: { "420-5N6-EM": { no: "420-5N6-EM", nom: "Applications mobiles", url: "https://exemple.org/5n6" } },
};
const seances = seancesDuGroupe(groupe, donnees, calendrierScolaire());
const le = (date: string) => seances.filter((s) => s.date === date);

describe("seancesDuGroupe", () => {
  it("une séance par jour de cours, avec titre, local, prof et rappel", () => {
    expect(le("2026-08-31")).toEqual([
      expect.objectContaining({ debut: "15:00", fin: "18:00", titre: "5N6 gr. 1020 · Applications mobiles", lieu: "D-0624", rappel: 15, url: "https://exemple.org/5n6" }),
    ]);
    expect(le("2026-08-31")[0].description).toContain("Prof : Joris Deguet");
    expect(le("2026-09-02")[0]).toMatchObject({ debut: "09:00", fin: "12:00", lieu: "D-0605" });
  });
  it("rien les jours de congé ni pendant la relâche", () => {
    expect(le("2026-09-07")).toEqual([]);
    for (const d of ["2026-10-12", "2026-10-14"]) expect(le(d)).toEqual([]);
  });
  it("suit l'horaire d'un autre jour", () => expect(le("2026-10-06")).toEqual([expect.objectContaining({ debut: "15:00" })]));
  it("une absence du prof annule la séance, sans rappel", () => {
    expect(le("2026-11-02")).toEqual([expect.objectContaining({ titre: "Annulé : 5N6 gr. 1020 · Applications mobiles", rappel: undefined })]);
  });
  it("l'absence d'un autre groupe ne change rien", () => expect(le("2026-11-09")[0].rappel).toBe(15));
  it("un cours déplacé paraît à sa nouvelle date", () => {
    expect(le("2026-12-02")[0]).toMatchObject({ titre: "Déplacé : 5N6 gr. 1020 · Applications mobiles", rappel: undefined });
    expect(le("2026-12-10")).toEqual([expect.objectContaining({ debut: "09:00", fin: "12:00", lieu: "D-0605", rappel: 15 })]);
    expect(le("2026-12-10")[0].description).toContain("Reprise du cours du mercredi 2 décembre.");
  });
  it("rien hors de la session", () => expect(seances.every((s) => s.date >= "2026-08-24" && s.date <= "2026-12-24")).toBe(true));
  it("des UID uniques et stables d'un build à l'autre", () => {
    expect(new Set(seances.map((s) => s.uid)).size).toBe(seances.length);
    expect(seancesDuGroupe(groupe, donnees, calendrierScolaire()).map((s) => s.uid)).toEqual(seances.map((s) => s.uid));
    expect(le("2026-08-31")[0].uid).toBe("2026-08-31-1500-A2026-5N6-1020@info.cegepmontpetit.ca");
  });
});

describe("examensDuGroupe", () => {
  const avecExamens: DonneesMesCours = {
    ...donnees,
    profs: {
      "joris.deguet": {
        ...donnees.profs["joris.deguet"],
        calendrier: [
          { date: "2026-12-18", titre: "Examen final", type: "examen", cours: "420-5N6-EM", groupe: "1020", debut: "8:00", fin: "11:00", local: "D-0602", evaluation: "sommative" },
          { date: "2026-12-18", titre: "Examen final", type: "examen", cours: "420-5N6-EM", groupe: "1010", debut: "11:30", fin: "14:30", local: "D-0602" },
          { date: "2026-11-20", titre: "Quiz 2", type: "examen", cours: "420-5N6-EM" },
          { date: "2026-11-20", titre: "Remise du TP2", type: "remise", cours: "420-5N6-EM" },
        ],
      },
    },
  };
  const examens = examensDuGroupe(groupe, avecExamens);
  it("les examens de son groupe et ceux de tous les groupes, pas ceux d'un autre groupe ni les remises", () => {
    expect(examens.map((e) => [e.date, e.debut])).toEqual([["2026-12-18", "08:00"], ["2026-11-20", undefined]]);
  });
  it("avec une heure : à cette heure, avec le local et un rappel", () => {
    expect(examens[0]).toMatchObject({ titre: "Examen final : 5N6 gr. 1020 · Applications mobiles", fin: "11:00", lieu: "D-0602", rappel: 15 });
    expect(examens[0].libre).toBeUndefined();
    expect(examens[0].uid).toBe("2026-12-18-0800-A2026-5N6-1020-examen-examen-final@info.cegepmontpetit.ca");
    expect(examens[0].description).toBe(`Évaluation sommative.\nProf : Joris Deguet\nLocal : D-0602\nPage du prof : https://info.cegepmontpetit.ca${chemin("/joris.deguet/")}\nSite du cours : https://exemple.org/5n6`);
  });
  it("sans heure : toute la journée, sans rendre occupé ni rappel", () => {
    expect(examens[1]).toMatchObject({ titre: "Quiz 2 : 5N6 gr. 1020 · Applications mobiles", libre: true });
    expect([examens[1].debut, examens[1].rappel]).toEqual([undefined, undefined]);
  });
  it("paraissent dans l'agenda du groupe, à leur date, avec des UID uniques", () => {
    const evenements = agendasDesGroupes(avecExamens, calendrierScolaire()).get("A2026-5N6-1020.ics")!.evenements;
    expect(evenements.filter((e) => e.date === "2026-12-18").map((e) => e.titre)).toEqual(["Examen final : 5N6 gr. 1020 · Applications mobiles"]);
    expect(evenements.map((e) => e.date)).toEqual(evenements.map((e) => e.date).sort());
    expect(new Set(evenements.map((e) => e.uid)).size).toBe(evenements.length);
    const texte = texteAgenda("5N6 gr. 1020", evenements, new Date("2026-11-27T15:04:05Z")).replace(/\r\n /g, "");
    expect(texte).toContain("DTSTART;TZID=America/Toronto:20261218T080000\r\nDTEND;TZID=America/Toronto:20261218T110000\r\nSUMMARY:Examen final : 5N6 gr. 1020 · Applications mobiles\r\n");
    expect(texte).toContain("DTSTART;VALUE=DATE:20261120\r\nDTEND;VALUE=DATE:20261121\r\nSUMMARY:Quiz 2 : 5N6 gr. 1020 · Applications mobiles\r\n");
  });
});

describe("fichierAgenda", () => {
  it("un fichier par groupe et par session", () => expect(fichierAgenda(groupe)).toBe("A2026-5N6-1020.ics"));
  it("pas de fichier sans horaire ou sans session", () => {
    expect(fichierAgenda({ ...groupe, seances: [] })).toBeNull();
    expect(fichierAgenda({ ...groupe, session: undefined })).toBeNull();
  });
  it("agendasDesGroupes donne un agenda par groupe", () => {
    const agendas = agendasDesGroupes(donnees, calendrierScolaire());
    expect([...agendas.keys()]).toEqual(["A2026-5N6-1020.ics", "A2026-5N6-1010.ics"]);
    expect(agendas.get("A2026-5N6-1020.ics")?.nom).toBe("5N6 gr. 1020 · Applications mobiles");
  });
});

describe("format iCalendar", () => {
  it("échappe le texte", () => expect(echapper("a,b;c\\d\ne")).toBe("a\\,b\\;c\\\\d\\ne"));

  const octets = (s: string) => new TextEncoder().encode(s).length;
  const deplier = (s: string) => s.replace(/\r\n /g, "");
  it("replie les lignes à 75 octets sans couper un caractère", () => {
    for (const ligne of ["DESCRIPTION:" + "a".repeat(200), "SUMMARY:" + "é".repeat(100), "SUMMARY:" + "📅é".repeat(40)]) {
      const replie = replier(ligne);
      expect(replie.split("\r\n").every((l) => octets(l) <= 75)).toBe(true);
      expect(replie.split("\r\n").slice(1).every((l) => l.startsWith(" "))).toBe(true);
      expect(deplier(replie)).toBe(ligne);
    }
    expect(replier("SUMMARY:court")).toBe("SUMMARY:court");
  });

  const texte = texteAgenda("5N6 gr. 1020 · Applications mobiles", seances, new Date("2026-11-27T15:04:05.678Z"));
  it("un calendrier complet, en lignes CRLF de 75 octets au plus", () => {
    expect(texte.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
    expect(texte.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(texte.replace(/\r\n/g, "").includes("\n")).toBe(false);
    expect(texte.split("\r\n").every((l) => octets(l) <= 75)).toBe(true);
    expect(texte).toContain("X-WR-CALNAME:5N6 gr. 1020 · Applications mobiles\r\n");
    expect(texte).toContain("BEGIN:VTIMEZONE\r\nTZID:America/Toronto\r\n");
  });
  it("chaque séance a son heure de Montréal et son rappel", () => {
    const evenements = deplier(texte).split("BEGIN:VEVENT").slice(1);
    expect(evenements).toHaveLength(seances.length);
    const premier = evenements[0];
    expect(premier).toContain("UID:2026-08-24-1500-A2026-5N6-1020@info.cegepmontpetit.ca\r\n");
    expect(premier).toContain("DTSTAMP:20261127T150405Z\r\n");
    expect(premier).toContain("DTSTART;TZID=America/Toronto:20260824T150000\r\n");
    expect(premier).toContain("DTEND;TZID=America/Toronto:20260824T180000\r\n");
    expect(premier).toContain("LOCATION:D-0624\r\n");
    expect(premier).toContain(`DESCRIPTION:Prof : Joris Deguet\\nLocal : D-0624\\nPage du prof : https://info.cegepmontpetit.ca${chemin("/joris.deguet/")}\\nSite du cours : https://exemple.org/5n6\r\n`);
    expect(premier).toContain("BEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:5N6 gr. 1020 · Applications mobiles (D-0624)\r\nTRIGGER:-PT15M\r\nEND:VALARM\r\n");
  });
  it("pas de rappel pour une séance annulée", () => {
    const annulee = deplier(texte).split("BEGIN:VEVENT").find((e) => e.includes("20261102T"))!;
    expect(annulee).toContain("SUMMARY:Annulé : 5N6 gr. 1020 · Applications mobiles\r\n");
    expect(annulee).not.toContain("VALARM");
  });
});

describe("evenementsDuProf", () => {
  const unProf: Pick<Prof, "id" | "session" | "horaire" | "calendrier"> = {
    id: "joris.deguet",
    session: "A2026",
    horaire: {
      debut: "08:00",
      fin: "18:00",
      plages: [
        { jour: "lundi", debut: "15:00", fin: "18:00", type: "cours", cours: "420-5n6-em", groupe: "1020", local: "D-0624" },
        { jour: "lundi", debut: "13:00", fin: "14:00", type: "dispo", local: "E-211" },
        { jour: "mardi", debut: "11:00", fin: "12:00", type: "centre-aide", local: "D-0008" },
        { jour: "mercredi", debut: "12:00", fin: "14:00", type: "reunion", titre: "Réunion de département" },
        { jour: "mercredi", debut: "9:00", fin: "12:00", type: "cours", cours: "360-4A3-EM", groupe: "1010", titre: "Projet scientifique" },
      ],
    },
    calendrier: [
      { date: "2026-11-02", type: "absence" },
      { date: "2026-11-04", type: "absence" },
      { date: "2026-12-10", remplace: "2026-11-30", type: "deplacement", cours: "420-5N6-EM", groupe: "1020" },
      { date: "2026-11-20", titre: "Remise du TP3", type: "remise", cours: "420-5N6-EM", debut: "23:59" },
      { date: "2026-12-01", titre: "Examen final", type: "examen", cours: "420-5N6-EM", evaluation: "sommative" },
    ],
  };
  const evenements = evenementsDuProf(unProf, calendrierScolaire(), donnees.cours);
  const le = (date: string) => evenements.filter((e) => e.date === date).map(({ debut, fin, titre, lieu, libre }) => ({ debut, fin, titre, lieu, libre }));

  it("toute la semaine, sur chaque jour de la session : cours, dispos, centre d'aide, réunions", () => {
    expect(le("2026-08-31")).toEqual([
      { debut: "13:00", fin: "14:00", titre: "🔵 Disponibilité", lieu: "E-211", libre: false },
      { debut: "15:00", fin: "18:00", titre: "🟢 5N6 gr. 1020 · Applications mobiles", lieu: "D-0624", libre: false },
    ]);
    expect(le("2026-09-01")).toEqual([{ debut: "11:00", fin: "12:00", titre: "🟡 Centre d'aide", lieu: "D-0008", libre: false }]);
    // Un cours hors du catalogue prend le titre de sa plage
    expect(le("2026-09-02").map((e) => e.titre)).toEqual(["🟢 360-4A3 gr. 1010 · Projet scientifique", "⚪ Réunion de département"]);
    expect(evenements.find((e) => e.date === "2026-08-31" && e.debut === "15:00")?.url).toBe("https://exemple.org/5n6");
  });
  it("rien de la semaine les jours de congé ni pendant la relâche ; l'horaire d'un autre jour quand il change", () => {
    expect(le("2026-09-07")).toEqual([{ debut: undefined, fin: undefined, titre: "🔴 Fête du Travail (congé)", lieu: undefined, libre: true }]);
    expect(le("2026-10-14").filter((e) => e.debut)).toEqual([]);
    expect(le("2026-10-06").map((e) => e.titre)).toEqual(["🔵 Horaire du lundi", "🔵 Disponibilité", "🟢 5N6 gr. 1020 · Applications mobiles"]);
  });
  it("une absence annule les cours et les dispos, sans rendre occupé ; une réunion reste", () => {
    expect(le("2026-11-02")).toEqual([
      { debut: undefined, fin: undefined, titre: "🔴 Absence", lieu: undefined, libre: false },
      { debut: "13:00", fin: "14:00", titre: "🔵 Annulé : Disponibilité", lieu: "E-211", libre: true },
      { debut: "15:00", fin: "18:00", titre: "🟢 Annulé : 5N6 gr. 1020 · Applications mobiles", lieu: "D-0624", libre: true },
    ]);
    expect(le("2026-11-04").map((e) => [e.titre, e.libre])).toEqual([
      ["🔴 Absence", false],
      ["🟢 Annulé : 360-4A3 gr. 1010 · Projet scientifique", true],
      ["⚪ Réunion de département", false],
    ]);
  });
  it("un cours déplacé paraît aussi à sa nouvelle date, à son heure et dans son local", () => {
    expect(le("2026-11-30").find((e) => e.debut === "15:00")).toMatchObject({ titre: "🟢 Déplacé : 5N6 gr. 1020 · Applications mobiles", libre: true });
    const reprise = evenements.find((e) => e.date === "2026-12-10" && e.debut);
    expect(reprise).toMatchObject({ debut: "15:00", fin: "18:00", titre: "🟡 5N6 gr. 1020 · Applications mobiles", lieu: "D-0624", libre: false });
    expect(reprise?.description).toContain("Reprise du cours du lundi 30 novembre.");
  });
  it("ses dates : à leur heure, ou toute la journée sans rendre occupé", () => {
    expect(le("2026-11-20")).toContainEqual({ debut: "23:59", fin: undefined, titre: "🟠 5N6 · Remise du TP3", lieu: undefined, libre: undefined });
    const examen = evenements.find((e) => e.titre === "🔴 5N6 · Examen final");
    expect(examen?.debut).toBeUndefined();
    expect(examen).toMatchObject({ date: "2026-12-01", libre: true, description: "Évaluation sommative.\nSite du cours : https://exemple.org/5n6" });
  });
  it("le calendrier scolaire, sur toute la durée de chaque journée", () => {
    expect(evenements.find((e) => e.titre === "🟢 Semaine de relâche")).toMatchObject({ date: "2026-10-12", au: "2026-10-16", libre: true });
    expect(evenements.some((e) => e.date.startsWith("2027"))).toBe(true);
  });
  it("pas les évaluations terminales (EC, EUL, EHR) : ses examens à lui sont dans ses dates", () => {
    expect(evenements.filter((e) => /Évaluations terminales|Épreuve uniforme/.test(e.titre))).toEqual([]);
    // Pas de cours réguliers pour autant les jours EC et EUL ; l'horaire régulier un jour EHR
    expect(evenements.filter((e) => e.date === "2026-12-15" && e.debut)).toEqual([]);
    expect(evenements.some((e) => e.date === "2026-12-14" && e.titre.startsWith("🟢 5N6"))).toBe(true);
    expect(evenements.some((e) => e.titre.endsWith("Journée particulière d'enseignement (reprises)"))).toBe(true);
  });
  it("des UID uniques, stables d'un build à l'autre et propres au prof", () => {
    expect(new Set(evenements.map((e) => e.uid)).size).toBe(evenements.length);
    expect(evenementsDuProf(unProf, calendrierScolaire(), donnees.cours).map((e) => e.uid)).toEqual(evenements.map((e) => e.uid));
    expect(evenements.find((e) => e.date === "2026-08-31" && e.debut === "15:00")?.uid).toBe("2026-08-31-1500-5n6-1020-prof-joris.deguet@info.cegepmontpetit.ca");
    expect(evenements.every((e) => e.uid.endsWith("-prof-joris.deguet@info.cegepmontpetit.ca"))).toBe(true);
  });
  it("les couleurs du site : une pastille au début du titre, avec COLOR et CATEGORIES", () => {
    const de = (debut: string, date = "2026-08-31") => evenements.find((e) => e.date === date && e.debut === debut)!;
    expect(de("15:00")).toMatchObject({ couleur: "yellowgreen", categorie: "Cours" });
    expect(de("13:00")).toMatchObject({ couleur: "lightskyblue", categorie: "Disponibilité" });
    expect(de("11:00", "2026-09-01")).toMatchObject({ couleur: "gold", categorie: "Centre d'aide" });
    expect(de("12:00", "2026-09-02")).toMatchObject({ couleur: "silver", categorie: "Réunion" });
    expect(de("15:00", "2026-12-10")).toMatchObject({ couleur: "gold", categorie: "Cours déplacé" });
    expect(evenements.find((e) => e.titre.endsWith("Fête du Travail (congé)"))).toMatchObject({ couleur: "crimson", categorie: "Calendrier scolaire" });
    expect(evenements.every((e) => /^(🟢|🔵|🟡|⚪|🟠|🔴) /u.test(e.titre))).toBe(true);
    // Les agendas des groupes n'ont qu'une sorte d'événement : pas de pastille
    expect(seances.every((s) => !s.couleur && !/^\p{Extended_Pictographic}/u.test(s.titre))).toBe(true);
  });
  it("une adresse par prof, la même d'une session à l'autre", () => expect(cheminAgendaProf("joris.deguet")).toBe(chemin("/joris.deguet/agenda.ics")));

  const texte = texteAgenda("Horaire de Joris Deguet", evenements, new Date("2026-11-27T15:04:05.678Z")).replace(/\r\n /g, "");
  const vevent = (morceau: string) => texte.split("BEGIN:VEVENT").find((e) => e.includes(morceau))!;
  it("une journée entière finit le lendemain (exclu) et ne rend pas occupé", () => {
    expect(vevent("Semaine de relâche")).toContain("DTSTART;VALUE=DATE:20261012\r\nDTEND;VALUE=DATE:20261017\r\n");
    expect(vevent("Semaine de relâche")).toContain("TRANSP:TRANSPARENT\r\n");
    expect(vevent("SUMMARY:🔴 Absence")).not.toContain("TRANSP");
  });
  it("COLOR et CATEGORIES dans le fichier", () => expect(vevent("SUMMARY:🟡 Centre d'aide")).toContain("CATEGORIES:Centre d'aide\r\nCOLOR:gold\r\n"));
  it("une remise sans heure de fin n'a pas de durée ; aucun rappel", () => {
    expect(vevent("Remise du TP3")).toContain("DTSTART;TZID=America/Toronto:20261120T235900\r\nSUMMARY:");
    expect(texte).not.toContain("VALARM");
  });
});
