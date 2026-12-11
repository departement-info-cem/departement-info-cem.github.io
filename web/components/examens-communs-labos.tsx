"use client";
import { useState } from "react";
import Link from "next/link";
import type { Laboratoire } from "@/app/_types/divers";
import { useMaintenant } from "@/app/_hooks/use-maintenant";
import { useScolaire } from "@/app/_contexts/scolaire-context";
import { useMesCours } from "@/app/_contexts/mes-cours-context";
import { COULEURS_TYPES } from "@/lib/horaire";
import { joursExamensCommuns, occupationsDuJour, type Occupation, type ProfHoraire } from "@/lib/maintenant";
import { court, nomDuCours } from "@/lib/mes-cours";
import { formaterDate, heureEnMinutes, isoDepuisDate, minutesEnHeure } from "@/lib/temps";

// Les jours d'examens communs (pas de cours réguliers), tous les labos d'un coup d'œil : leurs examens et leurs cours du soir.
// Seulement quand il y en a dans les 14 prochains jours.
export function ExamensCommunsLabos({ labos, profs }: { labos: Laboratoire[]; profs: ProfHoraire[] }) {
  const maintenant = useMaintenant();
  const scolaire = useScolaire();
  const { cours } = useMesCours();
  const [choisi, setChoisi] = useState<string>();
  if (!maintenant) return null;
  const aujourdhui = isoDepuisDate(maintenant);
  const jours = joursExamensCommuns(scolaire, aujourdhui);
  if (!jours.length) return null;
  const iso = choisi && jours.includes(choisi) ? choisi : jours[0];
  const parLabo = labos.map((labo) => ({ labo, occupations: occupationsDuJour(labo, profs, scolaire, iso) }));
  // Tant que l'horaire des examens communs n'est pas inscrit, un labo sans rien ne veut pas dire qu'il le restera
  const examensInscrits = jours.some((j) => labos.some((l) => occupationsDuJour(l, profs, scolaire, j).some((o) => o.date)));

  const min = (h: string) => heureEnMinutes(h)!;
  const h = (heure: string) => minutesEnHeure(min(heure));
  const toutes = parLabo.flatMap(({ occupations }) => occupations);
  const debut = Math.floor(Math.min(8 * 60, ...toutes.map((o) => min(o.debut))) / 60) * 60;
  const fin = Math.ceil(Math.max(18 * 60, ...labos.map((l) => min(l.fermeture)), ...toutes.map((o) => min(o.fin))) / 60) * 60;
  const x = (m: number) => `${((m - debut) / (fin - debut)) * 100}%`;
  const heures = Array.from({ length: (fin - debut) / 60 - 1 }, (_, i) => debut + (i + 1) * 60);
  const m = maintenant.getHours() * 60 + maintenant.getMinutes();
  const ligneMaintenant = iso === aujourdhui && debut <= m && m <= fin;

  const titre = (o: Occupation) => (o.date ? (o.titre ?? "Examen") : o.cours ? nomDuCours(o.cours, cours) : (o.titre ?? "Occupé"));
  const precision = (o: Occupation) => [o.date && o.cours && nomDuCours(o.cours, cours), o.groupe && `gr. ${o.groupe}`].filter(Boolean).join(" ");
  // Dans un bloc, faute de place : le sigle plutôt que le nom du cours, pour que le groupe reste visible
  const precisionCourte = (o: Occupation) => [o.date && o.cours && court(o.cours), o.groupe && `gr. ${o.groupe}`].filter(Boolean).join(" ");

  return (
    <section id="examens-communs" className="scroll-mt-20">
      <h2 className="mb-1 text-2xl font-bold">Les labos les jours d&apos;examens communs</h2>
      <p className="mb-3 text-muted-foreground">Pas de cours réguliers ces jours-là : voici les examens et les cours du soir dans chaque labo. En dehors de ces heures, les labos sont ouverts aux étudiants.</p>
      <div className="mb-4 flex flex-wrap gap-2">
        {jours.map((j) => (
          <button
            key={j}
            onClick={() => setChoisi(j)}
            aria-pressed={j === iso}
            className={`rounded-full border px-3 py-1 text-sm font-medium ${j === iso ? "border-primary bg-primary text-primary-foreground" : "hover:bg-accent"}`}
          >
            {j === aujourdhui ? "Aujourd'hui" : formaterDate(j)}
          </button>
        ))}
      </div>
      {!examensInscrits && (
        <p className="mb-3 rounded-md border border-cem-jaune bg-cem-jaune-pale p-2 text-sm text-cem-marine">
          Aucun examen commun n&apos;est encore inscrit dans les labos : leur horaire n&apos;est peut-être pas encore publié.
        </p>
      )}

      <div className="overflow-x-auto rounded-lg border bg-card">
        <div className="grid min-w-[640px]" style={{ gridTemplateColumns: "72px 1fr" }}>
          <div className="sticky left-0 z-30 bg-card" />
          <div className="relative h-7 border-l" aria-hidden>
            {/* Une heure sur deux : la première au bord, les autres centrées sur leur ligne */}
            {[debut, ...heures]
              .filter((heure) => (heure - debut) % 120 === 0)
              .map((heure) => (
                <span key={heure} className={`absolute top-1.5 text-xs text-muted-foreground ${heure === debut ? "pl-1" : "-translate-x-1/2"}`} style={{ left: x(heure) }}>
                  {minutesEnHeure(heure)}
                </span>
              ))}
          </div>
          {parLabo.map(({ labo, occupations }) => (
            <div key={labo.local} className="contents">
              <div className="sticky left-0 z-30 flex items-center border-t bg-card px-2 text-sm font-semibold">
                <Link href={`/locaux/${labo.local}`} className="text-primary underline-offset-2 hover:underline">
                  {labo.local}
                </Link>
              </div>
              <div className="relative h-12 border-t border-l">
                {heures.map((heure) => (
                  <div key={heure} className="absolute inset-y-0 border-l border-dashed border-border/70" style={{ left: x(heure) }} />
                ))}
                {occupations.map((o) => {
                  const couleurs = COULEURS_TYPES[o.cours || o.date ? "cours" : "autre"];
                  return (
                    <div
                      key={`${o.debut}-${o.cours}-${o.groupe}-${o.titre}`}
                      title={[`${h(o.debut)}–${h(o.fin)}`, titre(o), precision(o), o.prof].filter(Boolean).join(" · ")}
                      className="absolute inset-y-1 z-10 overflow-hidden rounded-md border-l-4 px-1.5 py-0.5 text-xs leading-tight shadow-sm"
                      style={{ left: x(min(o.debut)), width: `calc(${x(min(o.fin))} - ${x(min(o.debut))} - 2px)`, background: couleurs.fond, color: couleurs.texte, borderLeftColor: "rgb(0 0 0 / 15%)" }}
                    >
                      <div className="truncate font-semibold">{titre(o)}</div>
                      <div className="truncate">{precisionCourte(o) || `${h(o.debut)}–${h(o.fin)}`}</div>
                    </div>
                  );
                })}
                {ligneMaintenant && <div className="absolute inset-y-0 z-20 w-0.5 bg-cem-rouge" style={{ left: x(m) }} aria-label="Maintenant" />}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Les heures exactes et les profs : sur un téléphone, les blocs n'ont pas d'infobulle */}
      {toutes.length > 0 ? (
        <details className="mt-3">
          <summary className="cursor-pointer text-sm font-medium text-primary">Le détail, labo par labo ({toutes.length})</summary>
          <ul className="mt-2 divide-y rounded-lg border bg-card text-sm">
            {parLabo.flatMap(({ labo, occupations }) =>
              occupations.map((o) => (
                <li key={`${labo.local}-${o.debut}-${o.cours}-${o.groupe}-${o.titre}`} className="flex flex-col gap-1 p-3 sm:flex-row sm:gap-4">
                  <span className="shrink-0 font-semibold whitespace-nowrap sm:w-44">
                    {labo.local} · {h(o.debut)}–{h(o.fin)}
                  </span>
                  <span>
                    <strong>{titre(o)}</strong>
                    {precision(o) && ` · ${precision(o)}`}
                    {o.prof && <span className="text-muted-foreground"> · {o.prof}</span>}
                  </span>
                </li>
              )),
            )}
          </ul>
        </details>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">Aucun examen ni cours connu dans les labos ce jour-là.</p>
      )}
    </section>
  );
}
