"use client";
import { useState } from "react";
import Link from "next/link";
import { Star } from "lucide-react";
import type { Laboratoire } from "@/app/_types/divers";
import { useMaintenant } from "@/app/_hooks/use-maintenant";
import { useScolaire } from "@/app/_contexts/scolaire-context";
import { HoraireSemaine, type InfoCours } from "@/components/horaire-semaine";
import { useMesCours } from "@/app/_contexts/mes-cours-context";
import { joursExamensCommuns, occupationsDatees, occupationsLocal, presencesCentreAide, type ProfHoraire } from "@/lib/maintenant";
import { nomDuCours, profsDeLOccupation } from "@/lib/mes-cours";
import { formaterDate, heureEnMinutes, isoDepuisDate, minutesEnHeure } from "@/lib/temps";

// Horaire de la semaine d'un laboratoire, au choix.
export function HoraireLabos({ labos, profs, cours }: { labos: Laboratoire[]; profs: ProfHoraire[]; cours: InfoCours }) {
  const [local, setLocal] = useState(labos[0]?.local ?? "");
  const labo = labos.find((l) => l.local === local);

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-2">
        {labos.map((l) => (
          <button
            key={l.local}
            onClick={() => setLocal(l.local)}
            aria-pressed={l.local === local}
            title={l.centreAide ? "Centre d'aide" : undefined}
            className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-sm font-medium ${l.local === local ? "border-primary bg-primary text-primary-foreground" : "hover:bg-accent"}`}
          >
            {l.centreAide && <Star className="size-3.5 fill-cem-jaune text-cem-jaune" aria-label="Centre d'aide" />}
            {l.local}
          </button>
        ))}
      </div>
      {labo && (
        <>
          <p className="mb-3 text-sm">
            <Link href={`/locaux/${labo.local}`} className="text-primary underline">
              Page du {labo.local}
            </Link>
            {labo.centreAide && (
              <>
                {" · "}
                <Link href="/centre-aide" className="text-primary underline">
                  Centre d&apos;aide
                </Link>
              </>
            )}
          </p>
          <HoraireLabo labo={labo} profs={profs} cours={cours} />
        </>
      )}
    </div>
  );
}

const enumerer = (mots: string[]) => (mots.length > 1 ? `${mots.slice(0, -1).join(", ")} et ${mots.at(-1)}` : (mots[0] ?? ""));

/** ["2026-12-15", "2026-12-16", "2026-12-18"] -> « 15, 16 et 18 décembre » */
function joursEnClair(isos: string[]): string {
  const parMois = new Map<string, string[]>();
  for (const iso of isos) {
    const [, jour, mois] = formaterDate(iso).split(" ");
    parMois.set(mois, [...(parMois.get(mois) ?? []), jour]);
  }
  return enumerer([...parMois].map(([mois, jours]) => `${enumerer(jours)} ${mois}`));
}

// Horaire de la semaine d'un seul laboratoire.
export function HoraireLabo({ labo, profs, cours }: { labo: Laboratoire; profs: ProfHoraire[]; cours: InfoCours }) {
  const maintenant = useMaintenant(3_600_000);
  const scolaire = useScolaire();
  const donnees = useMesCours();
  if (!maintenant) return null;
  const iso = isoDepuisDate(maintenant);
  const session = scolaire.sessions.find((s) => iso <= s.fin);
  const presences = session ? presencesCentreAide(labo.local, session.id, profs) : [];
  const occupations = session ? occupationsLocal(labo.local, session.id, labo, profs) : [];
  // Examens communs, reprises... : les dates des profs dans ce local, à venir
  const datees = occupationsDatees(labo.local, profs).filter((o) => (o.au ?? o.date) >= iso);
  const examensCommuns = joursExamensCommuns(scolaire, iso);
  const h = (heure: string) => minutesEnHeure(heureEnMinutes(heure)!);

  return (
    <>
      {datees.length > 0 && (
        <div className="mb-4">
          <h3 className="mb-2 font-bold">Examens et autres dates à venir</h3>
          <ul className="divide-y rounded-lg border bg-card text-sm">
            {datees.map((o) => (
              <li key={`${o.date}-${o.debut}-${o.cours}-${o.groupe}`} className="flex flex-col gap-1 p-3 sm:flex-row sm:gap-4">
                <span className="w-44 shrink-0 font-semibold">
                  {o.date === iso ? "Aujourd'hui" : formaterDate(o.date)}
                  {o.au && ` au ${formaterDate(o.au).toLowerCase()}`}
                </span>
                <span>
                  {h(o.debut)}–{h(o.fin)} · <strong>{[o.titre, o.cours && nomDuCours(o.cours, donnees.cours)].filter(Boolean).join(" · ")}</strong>
                  {o.groupe && ` gr. ${o.groupe}`}
                  {o.prof && <span className="text-muted-foreground"> · {o.prof}</span>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {examensCommuns.length > 0 && (
        <p className="mb-3 rounded-md border bg-card p-2 text-sm">
          Les jours d&apos;examens communs ({joursEnClair(examensCommuns)}), les cours de jour de cet horaire n&apos;ont pas lieu : voir{" "}
          <Link href="/locaux/#examens-communs" className="text-primary underline">
            les labos ces jours-là
          </Link>
          .
        </p>
      )}
      {!(labo.complet && labo.session === session?.id) && (
        <p className="mb-3 rounded-md border border-cem-jaune bg-cem-jaune-pale text-cem-marine p-2 text-sm">Horaire incomplet : d&apos;autres cours peuvent avoir lieu dans ce local.</p>
      )}
      <HoraireSemaine
        plages={[...presences, ...occupations.map((o) => ({ jour: o.jour, debut: o.debut, fin: o.fin, type: o.cours ? ("cours" as const) : ("autre" as const), cours: o.cours, groupe: o.groupe, titre: o.titre, noms: profsDeLOccupation(o, session?.id, donnees) }))]}
        fin="20:00"
        cours={cours}
        vide="Aucun cours connu dans ce local pour cette session."
        impression={{ titre: `Laboratoire ${labo.local}`, details: [session?.nom] }}
      />
    </>
  );
}
