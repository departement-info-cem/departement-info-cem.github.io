// Agendas à s'abonner (Google Agenda, Outlook, Calendrier d'Apple...) : des fichiers iCalendar (RFC 5545) générés au build.
//  - Un par groupe (app/agenda/[fichier]/route.ts). L'étudiant s'y abonne depuis la page « Mes cours » : son appli d'agenda
//    montre chaque séance de la session et chaque examen du groupe, avec un rappel 15 minutes avant.
//  - Un par prof (app/[prof]/agenda.ics/route.ts), pour le prof lui-même : toute sa semaine (cours, dispos, centre d'aide,
//    réunions) sur les dates de la session, ses dates à lui et le calendrier scolaire. Son adresse ne change pas d'une session à l'autre.
// L'appli relit le fichier de temps en temps : congés, cours annulés ou déplacés et changements de la fiche suivent tout seuls.
// Rien n'est envoyé : le fichier est le même pour tous ceux qui s'y abonnent.
import type { CalendrierScolaire, TypeJourScolaire } from "@/app/_types/divers";
import { LIBELLES_TYPES_PLAGE, TYPES_PLAGE, type Prof, type TypeEvenement, type TypePlage } from "@/app/_types/prof";
import { construireCalendrier } from "@/lib/calendrier";
import { chemin } from "@/lib/chemins";
import { estDispo } from "@/lib/horaire";
import { choixDe, court, libelle, rencontresDuGroupe, type DonneesMesCours, type GroupeCours } from "@/lib/mes-cours";
import { dateDepuisIso, heureEnMinutes, isoDepuisDate, minutesEnHeure } from "@/lib/temps";

export const ORIGINE = "https://info.cegepmontpetit.ca";
const DOMAINE = new URL(ORIGINE).host;
export const RAPPEL_MINUTES = 15;

export type EvenementAgenda = {
  /** identifiant stable d'un build à l'autre : l'agenda met à jour la séance au lieu de la dupliquer */
  uid: string;
  /** AAAA-MM-JJ */
  date: string;
  /** dernier jour (compris) d'un événement de plusieurs jours, sans heure */
  au?: string;
  /** "08:00", heure de Montréal ; sans heure, l'événement dure toute la journée */
  debut?: string;
  /** sans fin, l'événement n'a pas de durée (une remise à 23:59) */
  fin?: string;
  titre: string;
  lieu?: string;
  description?: string;
  url?: string;
  /** minutes avant le début */
  rappel?: number;
  /** ne rend pas occupé (séance annulée, journée de congé...) : le moment reste libre pour qui cherche une heure de rencontre */
  libre?: boolean;
  /** nom de couleur CSS (RFC 7986) : peu d'applis s'en servent, d'où aussi la pastille au début du titre */
  couleur?: string;
  /** la sorte d'événement (« Cours », « Examen »...) : Outlook la colore si une catégorie du même nom existe */
  categorie?: string;
};

/** Le fichier d'un groupe, « A2026-5N6-1020.ics », ou null s'il n'a pas d'horaire (ou pas de session pour le placer). */
export function fichierAgenda(g: GroupeCours): string | null {
  if (!g.session || g.seances.length === 0) return null;
  return `${g.session}-${court(g.cours)}-${g.groupe ?? g.prof}.ics`.replace(/[^A-Za-z0-9.-]/g, "-");
}

/**
 * Les séances d'un groupe pour l'agenda, d'après ses rencontres datées (rencontresDuGroupe) : une séance annulée
 * ou déplacée reste visible, sans rappel ; la reprise d'un cours déplacé paraît à sa nouvelle date.
 */
export function seancesDuGroupe(g: GroupeCours, donnees: DonneesMesCours, scolaire: CalendrierScolaire): EvenementAgenda[] {
  const nomCours = donnees.cours[g.cours]?.nom;
  const titre = `${libelle(choixDe(g))}${nomCours ? ` · ${nomCours}` : ""}`;
  const pageProf = `${ORIGINE}${chemin(`/${g.prof}/`)}`;
  const siteCours = donnees.cours[g.cours]?.url;
  const prof = donnees.profs[g.prof]?.nom;
  const base = fichierAgenda(g)!.replace(/\.ics$/, "");
  const prefixe = { prevue: "", reprise: "", annulee: "Annulé : ", deplacee: "Déplacé : " } as const;

  return rencontresDuGroupe(g, donnees.profs, scolaire).map((r) => ({
    uid: `${r.date}-${r.debut.replace(":", "")}-${base}${r.statut === "reprise" ? "-reprise" : ""}@${DOMAINE}`,
    date: r.date,
    debut: r.debut,
    fin: r.fin,
    titre: `${prefixe[r.statut]}${titre}`,
    lieu: r.local,
    description: [
      r.statut === "annulee" && "Cours annulé.",
      r.statut === "deplacee" && `Cours ${r.note}.`,
      r.statut === "reprise" && r.note,
      prof && `Prof : ${prof}`,
      r.local && `Local : ${r.local}`,
      `Page du prof : ${pageProf}`,
      siteCours && `Site du cours : ${siteCours}`,
    ]
      .filter(Boolean)
      .join("\n"),
    url: siteCours ?? pageProf,
    rappel: r.numero ? RAPPEL_MINUTES : undefined,
    libre: !r.numero,
  }));
}

/**
 * Les examens d'un groupe pour l'agenda : les dates « examen » de la fiche de son prof, pour ce cours et ce groupe
 * (ou tous ses groupes). Avec une heure : à cette heure, avec un rappel ; sans heure : toute la journée, sans rendre occupé.
 */
export function examensDuGroupe(g: GroupeCours, donnees: DonneesMesCours): EvenementAgenda[] {
  const nomCours = donnees.cours[g.cours]?.nom;
  const titre = `${libelle(choixDe(g))}${nomCours ? ` · ${nomCours}` : ""}`;
  const pageProf = `${ORIGINE}${chemin(`/${g.prof}/`)}`;
  const siteCours = donnees.cours[g.cours]?.url;
  const prof = donnees.profs[g.prof]?.nom;
  const base = fichierAgenda(g)!.replace(/\.ics$/, "");
  const hhmm = (h: string) => minutesEnHeure(heureEnMinutes(h)!);
  const evenements: EvenementAgenda[] = [];
  const uids = new Set<string>();
  const examens = (donnees.profs[g.prof]?.calendrier ?? []).filter((e) => e.type === "examen" && e.cours === g.cours && (!e.groupe || !g.groupe || e.groupe === g.groupe));
  for (const e of examens) {
    const commun = {
      titre: `${e.titre ?? "Examen"} : ${titre}`,
      lieu: e.local,
      description: [
        e.evaluation && `Évaluation ${e.evaluation}.`,
        e.description,
        prof && `Prof : ${prof}`,
        e.local && `Local : ${e.local}`,
        `Page du prof : ${pageProf}`,
        siteCours && `Site du cours : ${siteCours}`,
      ]
        .filter(Boolean)
        .join("\n"),
      url: siteCours ?? pageProf,
    };
    // Distinct de la séance du même jour à la même heure (un examen pendant le cours)
    const uid = (iso: string, heure: string) => {
      let u = `${iso}-${heure}-${base}-examen-${slug(e.titre ?? "")}`;
      for (let n = 2; uids.has(u); n++) u = `${iso}-${heure}-${base}-examen-${slug(e.titre ?? "")}-${n}`;
      uids.add(u);
      return `${u}@${DOMAINE}`;
    };
    if (!e.debut) {
      evenements.push({ uid: uid(e.date, "jour"), date: e.date, au: e.au, ...commun, libre: true });
      continue;
    }
    // Avec une heure : à cette heure, chaque jour
    for (let iso = e.date; iso <= (e.au ?? e.date); iso = lendemain(iso)) {
      evenements.push({ uid: uid(iso, hhmm(e.debut).replace(":", "")), date: iso, debut: hhmm(e.debut), fin: e.fin && hhmm(e.fin), ...commun, rappel: RAPPEL_MINUTES });
    }
  }
  return evenements;
}

/** Tous les agendas à générer : nom du fichier -> nom de l'agenda, ses séances et ses examens. */
export function agendasDesGroupes(donnees: DonneesMesCours, scolaire: CalendrierScolaire): Map<string, { nom: string; evenements: EvenementAgenda[] }> {
  const agendas = new Map<string, { nom: string; evenements: EvenementAgenda[] }>();
  for (const g of Object.values(donnees.groupes).flat()) {
    const fichier = fichierAgenda(g);
    // Un groupe donné par deux profs (inscrit dans les deux fiches) : un seul fichier, celui du premier
    if (!fichier || agendas.has(fichier)) continue;
    const nomCours = donnees.cours[g.cours]?.nom;
    const evenements = [...seancesDuGroupe(g, donnees, scolaire), ...examensDuGroupe(g, donnees)].sort((a, b) => a.date.localeCompare(b.date) || (a.debut ?? "").localeCompare(b.debut ?? ""));
    agendas.set(fichier, { nom: `${libelle(choixDe(g))}${nomCours ? ` · ${nomCours}` : ""}`, evenements });
  }
  return agendas;
}

// ---------- Agenda d'un prof : /<prof>/agenda.ics ----------

/** L'adresse de l'agenda d'un prof, /joris.deguet/agenda.ics : la même d'une session à l'autre. */
export const cheminAgendaProf = (id: string) => chemin(`/${id}/agenda.ics`);

/** Le nom de l'agenda dans l'appli */
export const nomAgendaProf = (nom: string) => `Horaire de ${nom}`;

/** « Réunion de département » -> « reunion-de-departement » : des UID lisibles et stables d'un build à l'autre */
const slug = (texte: string) =>
  texte
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/**
 * Google Agenda, Outlook et le Calendrier d'Apple donnent une seule couleur à un agenda abonné : la couleur de chaque événement,
 * comme sur le site, passe par une pastille au début de son titre. COLOR, pour les rares applis qui la lisent, est un nom CSS (RFC 7986).
 */
const TEINTES = {
  vert: { pastille: "🟢", couleur: "yellowgreen" },
  bleu: { pastille: "🔵", couleur: "lightskyblue" },
  jaune: { pastille: "🟡", couleur: "gold" },
  gris: { pastille: "⚪", couleur: "silver" },
  orange: { pastille: "🟠", couleur: "darkorange" },
  rouge: { pastille: "🔴", couleur: "crimson" },
} as const;
type Teinte = keyof typeof TEINTES;

/** Les teintes du site : l'horaire de la semaine (COULEURS_TYPES, lib/horaire.ts) et le calendrier (STYLES, components/calendrier-mois.tsx). */
const TEINTE_PLAGE: Record<TypePlage, Teinte> = { cours: "vert", dispo: "bleu", "centre-aide": "jaune", reunion: "gris", autre: "orange" };
const TEINTE_DATE: Record<TypeEvenement | TypeJourScolaire, Teinte> = {
  remise: "orange",
  examen: "rouge",
  absence: "rouge",
  cours: "vert",
  deplacement: "jaune",
  activite: "bleu",
  autre: "bleu",
  conge: "rouge",
  suspension: "rouge",
  pedagogique: "jaune",
  "mise-a-jour": "jaune",
  encadrement: "jaune",
  relache: "vert",
  "horaire-modifie": "bleu",
  reprise: "bleu",
  evaluations: "bleu",
  "evaluations-horaire": "bleu",
  limite: "gris",
  info: "gris",
};
/** Les évaluations terminales (EC, EUL, EHR) : pas dans l'agenda d'un prof, où ses examens à lui sont déjà (ses dates). */
const EVALUATIONS_TERMINALES: TypeJourScolaire[] = ["evaluations", "evaluations-horaire"];
const CATEGORIE_DATE: Record<TypeEvenement, string> = {
  remise: "Remise",
  examen: "Examen",
  absence: "Absence",
  cours: "Cours",
  deplacement: "Cours déplacé",
  activite: "Activité",
  autre: "Autre",
};

/** « 🟢 5N6 gr. 1020 · Applications mobiles », avec sa couleur et sa catégorie */
const colorer = (teinte: Teinte, titre: string, categorie: string) => ({ titre: `${TEINTES[teinte].pastille} ${titre}`, couleur: TEINTES[teinte].couleur, categorie });

/**
 * Tout l'agenda d'un prof :
 *  - sa semaine (cours, dispos, centre d'aide, réunions...) sur chaque jour de sa session, d'après le calendrier scolaire :
 *    rien les jours sans cours, l'horaire d'un autre jour quand il change. Une absence annule ses cours et ses dispos,
 *    qui restent visibles sans le rendre occupé ; un cours déplacé paraît aussi à sa nouvelle date ;
 *  - ses dates (remises, examens, absences...) et les journées du calendrier scolaire, sur toute leur durée,
 *    sauf les évaluations terminales (EC, EUL, EHR).
 * Chaque titre commence par une pastille de la couleur du site (vert : cours, bleu : dispo, jaune : centre d'aide...).
 * Pas de rappel : chacun règle les siens dans son appli, pour tout l'agenda.
 */
export function evenementsDuProf(
  p: Pick<Prof, "id" | "session" | "horaire" | "calendrier">,
  scolaire: CalendrierScolaire,
  cours: Record<string, { nom: string; url?: string }>,
): EvenementAgenda[] {
  const uids = new Set<string>();
  // Le prof dans chaque UID : le même congé dans les agendas de deux profs reste deux événements
  const uid = (cle: string) => {
    let u = `${cle}-prof-${p.id}`;
    for (let n = 2; uids.has(u); n++) u = `${cle}-${n}-prof-${p.id}`;
    uids.add(u);
    return `${u}@${DOMAINE}`;
  };
  const hhmm = (h: string) => minutesEnHeure(heureEnMinutes(h)!);
  const infoCours = (no?: string) => (no ? cours[no.toUpperCase()] : undefined);
  const sigle = (no: string, groupe?: string) => libelle({ cours: no.toUpperCase(), groupe });
  /** « 5N6 gr. 1020 · Applications mobiles » ; un cours hors du catalogue prend le titre de la plage */
  const titreCours = (no: string, groupe?: string, titre?: string) => {
    const nom = infoCours(no)?.nom ?? titre;
    return `${sigle(no, groupe)}${nom ? ` · ${nom}` : ""}`;
  };
  const evenements: EvenementAgenda[] = [];

  // 1. La semaine, projetée sur la session
  const jours = construireCalendrier(scolaire, { plages: p.horaire?.plages, evenements: p.calendrier, sessionId: p.session, types: TYPES_PLAGE });
  for (const j of [...jours.values()].sort((a, b) => a.iso.localeCompare(b.iso))) {
    for (const e of j.evenements) {
      const reprise = e.source === "prof" && e.type === "deplacement";
      if (e.source !== "seance" && !reprise) continue;
      const type = e.plage?.type ?? "cours";
      const [debut, fin] = (e.heure ?? "").split("–").map((h) => (h && heureEnMinutes(h) !== null ? hhmm(h) : undefined));
      // Une absence annule les cours et les dispos ; une réunion a lieu sans le prof
      const annulee = type === "cours" || estDispo({ type }) ? e.annulee : undefined;
      const deplacee = annulee?.startsWith("déplacé");
      const estCours = type === "cours" && e.cours;
      const titre = estCours ? titreCours(e.cours!, e.groupe, e.plage?.titre) : (e.plage?.titre ?? LIBELLES_TYPES_PLAGE[type]);
      const site = estCours ? infoCours(e.cours)?.url : undefined;
      evenements.push({
        uid: uid(`${j.iso}-${(debut ?? "").replace(":", "")}-${slug(estCours ? `${court(e.cours!.toUpperCase())} ${e.groupe ?? ""}` : type)}${reprise ? "-reprise" : ""}`),
        date: j.iso,
        // Un cours repris sans heure (ni la sienne, ni celle d'origine) : toute la journée
        debut: debut && fin ? debut : undefined,
        fin: debut && fin ? fin : undefined,
        // La reprise d'un cours déplacé est en jaune, comme dans le calendrier du site
        ...colorer(reprise ? TEINTE_DATE.deplacement : TEINTE_PLAGE[type], `${deplacee ? "Déplacé : " : annulee ? "Annulé : " : ""}${titre}`, reprise ? CATEGORIE_DATE.deplacement : LIBELLES_TYPES_PLAGE[type]),
        lieu: e.local,
        description:
          [deplacee && `Cours ${annulee}.`, reprise && e.description, e.local && `Local : ${e.local}`, site && `Site du cours : ${site}`].filter(Boolean).join("\n") || undefined,
        url: site,
        libre: Boolean(annulee),
      });
    }
  }

  // 2. Ses dates. Un déplacement est déjà là : la reprise du cours, à son heure.
  for (const e of p.calendrier ?? []) {
    if (e.type === "deplacement") continue;
    const titre = e.type === "absence" ? `Absence${e.cours ? ` · ${sigle(e.cours, e.groupe)}` : ""}` : `${e.cours ? `${sigle(e.cours, e.groupe)} · ` : ""}${e.titre ?? ""}`;
    const site = infoCours(e.cours)?.url;
    const commun = {
      ...colorer(TEINTE_DATE[e.type], titre, CATEGORIE_DATE[e.type]),
      lieu: e.local,
      description: [e.evaluation && `Évaluation ${e.evaluation}.`, e.description, site && `Site du cours : ${site}`].filter(Boolean).join("\n") || undefined,
      url: site,
    };
    const cle = slug(`${e.type} ${e.cours ? court(e.cours.toUpperCase()) : ""} ${e.groupe ?? ""} ${e.titre ?? ""}`);
    if (!e.debut) {
      // Toute la journée : une absence rend occupé, une remise ou un examen non (ils ont leur heure, ou c'est celle du cours)
      evenements.push({ uid: uid(`${e.date}-${cle}`), date: e.date, au: e.au, ...commun, libre: e.type !== "absence" });
      continue;
    }
    // Avec une heure : à cette heure, chaque jour
    for (let iso = e.date; iso <= (e.au ?? e.date); iso = lendemain(iso)) {
      evenements.push({ uid: uid(`${iso}-${hhmm(e.debut).replace(":", "")}-${cle}`), date: iso, debut: hhmm(e.debut), fin: e.fin && hhmm(e.fin), ...commun });
    }
  }

  // 3. Le calendrier scolaire : congés, journées pédagogiques, horaires modifiés, dates limites... sauf les évaluations terminales
  for (const s of scolaire.journees.filter((s) => !EVALUATIONS_TERMINALES.includes(s.type))) {
    evenements.push({ uid: uid(`${s.date}-${slug(s.titre)}`), date: s.date, au: s.au, ...colorer(TEINTE_DATE[s.type], s.titre, "Calendrier scolaire"), description: "Calendrier scolaire du cégep.", libre: true });
  }

  return evenements.sort((a, b) => a.date.localeCompare(b.date) || (a.debut ?? "").localeCompare(b.debut ?? ""));
}

// ---------- Format iCalendar ----------

/** Texte d'une propriété (SUMMARY, DESCRIPTION...) : \ ; , et les retours de ligne sont échappés. */
export function echapper(texte: string): string {
  return texte.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

const octets = (c: string) => {
  const n = c.codePointAt(0)!;
  return n < 0x80 ? 1 : n < 0x800 ? 2 : n < 0x10000 ? 3 : 4;
};

/** Replie une ligne trop longue : 75 octets au plus par ligne, la suite commence par une espace. Un caractère n'est jamais coupé. */
export function replier(ligne: string): string {
  const lignes: string[] = [];
  let courante = "";
  let taille = 0;
  for (const c of ligne) {
    // la suite commence par une espace, qui compte dans ses 75 octets
    if (taille + octets(c) > (lignes.length ? 74 : 75)) {
      lignes.push(courante);
      courante = "";
      taille = 0;
    }
    courante += c;
    taille += octets(c);
  }
  lignes.push(courante);
  return lignes.join("\r\n ");
}

/** Fuseau de Montréal (heure avancée du 2e dimanche de mars au 1er dimanche de novembre) */
const FUSEAU = "America/Toronto";
const VTIMEZONE = [
  "BEGIN:VTIMEZONE",
  `TZID:${FUSEAU}`,
  "BEGIN:DAYLIGHT",
  "TZOFFSETFROM:-0500",
  "TZOFFSETTO:-0400",
  "TZNAME:EDT",
  "DTSTART:19700308T020000",
  "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU",
  "END:DAYLIGHT",
  "BEGIN:STANDARD",
  "TZOFFSETFROM:-0400",
  "TZOFFSETTO:-0500",
  "TZNAME:EST",
  "DTSTART:19701101T020000",
  "RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU",
  "END:STANDARD",
  "END:VTIMEZONE",
];

const dateHeure = (iso: string, heure: string) => `${iso.replace(/-/g, "")}T${heure.replace(":", "")}00`;

/** Le lendemain : la fin d'un événement d'une journée entière est exclue (RFC 5545) */
function lendemain(iso: string): string {
  const d = dateDepuisIso(iso);
  d.setDate(d.getDate() + 1);
  return isoDepuisDate(d);
}

const moments = (e: EvenementAgenda) =>
  e.debut
    ? [`DTSTART;TZID=${FUSEAU}:${dateHeure(e.date, e.debut)}`, ...(e.fin ? [`DTEND;TZID=${FUSEAU}:${dateHeure(e.date, e.fin)}`] : [])]
    : [`DTSTART;VALUE=DATE:${e.date.replace(/-/g, "")}`, `DTEND;VALUE=DATE:${lendemain(e.au ?? e.date).replace(/-/g, "")}`];

/** Le fichier .ics : lignes repliées, terminées par CRLF. */
export function texteAgenda(nom: string, evenements: EvenementAgenda[], maintenant: Date): string {
  const horodatage = maintenant.toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const lignes = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//${DOMAINE}//Agenda//FR`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${echapper(nom)}`,
    `X-WR-TIMEZONE:${FUSEAU}`,
    // Fréquence de relecture suggérée (Calendrier d'Apple ; Google décide lui-même)
    "REFRESH-INTERVAL;VALUE=DURATION:PT6H",
    "X-PUBLISHED-TTL:PT6H",
    ...VTIMEZONE,
    ...evenements.flatMap((e) => [
      "BEGIN:VEVENT",
      `UID:${e.uid}`,
      `DTSTAMP:${horodatage}`,
      ...moments(e),
      `SUMMARY:${echapper(e.titre)}`,
      ...(e.lieu ? [`LOCATION:${echapper(e.lieu)}`] : []),
      ...(e.description ? [`DESCRIPTION:${echapper(e.description)}`] : []),
      ...(e.url ? [`URL:${e.url}`] : []),
      ...(e.categorie ? [`CATEGORIES:${echapper(e.categorie)}`] : []),
      ...(e.couleur ? [`COLOR:${e.couleur}`] : []),
      ...(e.libre ? ["TRANSP:TRANSPARENT"] : []),
      ...(e.rappel === undefined
        ? []
        : ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${echapper(e.lieu ? `${e.titre} (${e.lieu})` : e.titre)}`, `TRIGGER:-PT${e.rappel}M`, "END:VALARM"]),
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ];
  return lignes.map(replier).join("\r\n") + "\r\n";
}
