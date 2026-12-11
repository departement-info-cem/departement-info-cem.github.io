import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookOpen, CalendarDays, Clock, ExternalLink, FileText, MapPin, Pencil } from "lucide-react";
import { calendrierScolaire, coursAide, indexCours, lienPresentation, presentationProf, prof, profs, raccourci, segmentsRaccourcis } from "@/lib/donnees";
import { lienEdition, photo } from "@/lib/chemins";
import { AvatarProf } from "@/components/carte-prof";
import { SessionPerimee } from "@/components/session-perimee";
import { StatutProf } from "@/components/statut-prof";
import { BoutonChoixGroupe } from "@/components/choix-groupe";
import { BoutonContact } from "@/components/bouton-contact";
import { LogoGitHub, LogoLinkedIn } from "@/components/logos";
import { HorairePrerempli } from "@/components/horaire-prerempli";
import { HoraireSemaine } from "@/components/horaire-semaine";
import { CalendrierProf } from "@/components/calendrier-prof";
import { PresentationProf } from "@/components/presentation-prof";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { fusionnerDispos } from "@/lib/horaire";
import { bouton } from "@/lib/bouton";
import { court } from "@/lib/mes-cours";
import { RedirectionCours } from "@/components/redirection-cours";
import { AgendaProf } from "@/components/agenda-prof";

// Une page par prof : /<identifiant>, générée au build pour chaque fichier data/profs/*.yaml.
// La même route sert aux raccourcis vers les sites des cours, /1p6/ (voir lib/raccourcis-cours.ts) :
// Next n'accepte pas deux segments dynamiques au même niveau. La validation refuse un sigle qui prendrait
// l'identifiant d'un prof, peu importe la casse : les deux ne peuvent pas se confondre.
export const dynamicParams = false;

export function generateStaticParams() {
  return [...profs().map((p) => ({ prof: p.id })), ...segmentsRaccourcis().map((s) => ({ prof: s }))];
}

export async function generateMetadata({ params }: PageProps<"/[prof]">): Promise<Metadata> {
  const id = (await params).prof;
  const r = raccourci(id);
  if (r) return { title: `${r.sigle} : ${r.nom}`, robots: { index: false } };
  const p = prof(id);
  if (!p) return {};
  return {
  // Horaire détaillé d'une personne : pas dans les moteurs de recherche (hameçonnage, usurpation)
    robots: { index: false },
    title: p.nom,
    description: `Horaire, disponibilités et calendrier de ${p.nom}, prof au département d'informatique du Cégep Édouard-Montpetit.`,
    openGraph: p.photo ? { images: [photo(p.photo)] } : undefined,
  };
}

export default async function PageProf({ params }: PageProps<"/[prof]">) {
  const id = (await params).prof;
  const r = raccourci(id);
  if (r) return <RedirectionCours raccourci={r} />;
  const p = prof(id);
  if (!p) notFound();

  const scolaire = calendrierScolaire();
  const cours = indexCours();
  const session = scolaire.sessions.find((s) => s.id === p.session);
  const coursDonnes = [...new Set([...(p.cours ?? []), ...(p.horaire?.plages.flatMap((x) => (x.cours ? [x.cours] : [])) ?? [])].map((c) => c.toUpperCase()))];
  const plages = p.horaire?.plages ?? [];
  const listesDispos = [
    { titre: "Disponibilités", liste: fusionnerDispos(plages.filter((x) => x.type === "dispo")) },
    { titre: "Au centre d'aide", liste: fusionnerDispos(plages.filter((x) => x.type === "centre-aide")) },
  ];
  const avecDispos = listesDispos.some((l) => l.liste.length > 0);
  // Ses cours de la session ont déjà leur encadré : ici, les autres cours où il peut aider
  const donnes = new Set(coursDonnes.map((c) => (cours[c]?.no ?? c).toUpperCase()));
  const aide = coursAide(p).filter((c) => !donnes.has(c));
  const presentation = presentationProf(p.id);

  return (
    <>
      <section className="border-b bg-muted">
        {/* Avec une présentation, la photo reste en face du nom plutôt que centrée sur toute la hauteur */}
        <div className={`mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8 md:flex-row ${presentation ? "md:items-start" : "md:items-center"}`}>
          <AvatarProf prof={p} taille={144} />
          <div className="flex-1 space-y-2">
            <div className="h-1 w-16 rounded bg-cem-vert" />
            <h1 className="text-3xl font-bold md:text-4xl">{p.nom}</h1>
            {p.role && <p className="text-lg font-semibold text-primary">{p.role}</p>}
            <StatutProf prof={p} />
            <SessionPerimee session={p.session} />
            <div className="flex flex-wrap gap-2 pt-2">
              <BoutonChoixGroupe prof={p.id} />
              <BoutonContact courriel={p.courriel} contact={p.contact} />
              {p.bureau && (
                <span className={bouton({ variant: "outline", size: "sm" })}>
                  <MapPin className="size-4" /> Bureau {p.bureau}
                </span>
              )}
              {p.github && (
                <a href={`https://github.com/${p.github}`} target="_blank" rel="noreferrer" className={bouton({ variant: "outline", size: "sm" })}>
                  <LogoGitHub /> GitHub
                </a>
              )}
              {p.linkedin && (
                <a href={`https://www.linkedin.com/in/${p.linkedin}`} target="_blank" rel="noreferrer" className={bouton({ variant: "outline", size: "sm" })}>
                  <LogoLinkedIn /> LinkedIn
                </a>
              )}
              {p.site && (
                <a href={p.site} target="_blank" rel="noreferrer" className={bouton({ variant: "outline", size: "sm" })}>
                  <ExternalLink className="size-4" /> Site web
                </a>
              )}
            </div>
            {/* data/profs/<id>.md ; fichier vide : rien */}
            {presentation && (
              <div className="max-w-3xl pt-4">
                <PresentationProf texte={presentation} />
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Sur téléphone, les dispos passent avant l'horaire : c'est ce que l'étudiant vient chercher. Sur ordinateur, elles restent en haut à droite. */}
      <div className="mx-auto grid max-w-6xl gap-x-8 gap-y-6 px-4 py-8 lg:grid-cols-[1fr_280px] lg:grid-rows-[auto_1fr]">
        {avecDispos && (
          <aside className="space-y-6 lg:col-start-2 lg:row-start-1">
            {listesDispos.map(
              ({ titre, liste }) =>
                liste.length > 0 && (
                  <div key={titre} className="rounded-lg border bg-card p-4">
                    <h2 className="mb-2 font-bold">{titre}</h2>
                    <ul className="space-y-1 text-sm">
                      {liste.map((d, i) => (
                        <li key={i}>
                          <span className="capitalize">{d.jour}</span> {d.debut}–{d.fin}
                          {d.local && <strong> · {d.local}</strong>}
                        </li>
                      ))}
                    </ul>
                  </div>
                ),
            )}
          </aside>
        )}
        <div className="min-w-0 lg:col-start-1 lg:row-span-2 lg:row-start-1">
          <Tabs defaultValue="horaire">
            <TabsList className="mb-4">
              <TabsTrigger value="horaire">
                <Clock className="size-4" /> Horaire
              </TabsTrigger>
              <TabsTrigger value="calendrier">
                <CalendarDays className="size-4" /> Calendrier
              </TabsTrigger>
            </TabsList>
            <TabsContent value="horaire">
              {session && <p className="mb-3 text-sm text-muted-foreground">Horaire de la session {session.nom}.</p>}
              {p.horaire?.prerempli && <HorairePrerempli />}
              <HoraireSemaine plages={p.horaire?.plages ?? []} debut={p.horaire?.debut} fin={p.horaire?.fin} cours={cours} impression={{ titre: p.nom, details: [p.bureau && `Bureau ${p.bureau}`, session?.nom] }} />
            </TabsContent>
            <TabsContent value="calendrier">
              <p className="mb-3 text-sm text-muted-foreground">
                Les congés et journées spéciales du cégep, les séances de cours{session ? ` de la session ${session.nom}` : ""} et les dates propres à {p.nom.split(" ")[0]}. Clique sur un jour pour les détails.
              </p>
              <CalendrierProf prof={p.id} plages={p.horaire?.plages} evenements={p.calendrier} sessionId={p.session} />
            </TabsContent>
          </Tabs>
        </div>

        <aside className={`space-y-6 lg:col-start-2 ${avecDispos ? "lg:row-start-2" : "lg:row-start-1"}`}>
          {coursDonnes.length > 0 && (
            <div className="rounded-lg border bg-card p-4">
              <h2 className="mb-2 flex items-center gap-2 font-bold">
                <BookOpen className="size-4" /> Cours
              </h2>
              <ul className="space-y-2 text-sm">
                {coursDonnes.map((c) => {
                  const info = cours[c];
                  return (
                    <li key={c}>
                      {info?.url ? (
                        <a href={info.url} target="_blank" rel="noreferrer" className="font-medium text-primary hover:underline">
                          {info.nom} <ExternalLink className="inline size-3" />
                        </a>
                      ) : (
                        <span className="font-medium">{info?.nom ?? c}</span>
                      )}
                      <div className="text-xs text-muted-foreground">{c}</div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          {aide.length > 0 && (
            <div className="rounded-lg border bg-card p-4">
              <h2 className="mb-2 font-bold">Peut aussi aider en</h2>
              {/* Le nom du cours, que les étudiants retiennent mieux que le sigle */}
              <ul className="ml-5 list-disc space-y-1 text-sm">
                {aide.map((c) => (
                  <li key={c} title={c}>
                    {cours[c]?.nom ?? court(c)}
                  </li>
                ))}
              </ul>
              <Link href="/centre-aide" className="mt-2 block text-xs text-primary underline">Centre d&apos;aide</Link>
            </div>
          )}
          <div className="rounded-lg border border-dashed p-4 text-sm">
            <p className="mb-2 text-muted-foreground">C&apos;est ta page ? Modifie-la directement sur GitHub.</p>
            <div className="flex flex-wrap gap-2">
              <a href={lienEdition(`profs/${p.id}.yaml`)} target="_blank" rel="noreferrer" className={bouton({ variant: "outline", size: "sm" })}>
                <Pencil className="size-4" /> Modifier ma page
              </a>
              <a href={lienPresentation(p.id)} target="_blank" rel="noreferrer" className={bouton({ variant: "outline", size: "sm" })}>
                <FileText className="size-4" /> Ma présentation
              </a>
            </div>
            <Link href="/modifier-mon-profil" className="mt-2 block text-xs text-primary underline">
              Mode d&apos;emploi
            </Link>
            <AgendaProf id={p.id} nom={p.nom} />
          </div>
        </aside>
      </div>
    </>
  );
}
