import { evenementsDuProf, nomAgendaProf, texteAgenda } from "@/lib/agenda";
import { calendrierScolaire, indexCours, prof, profs } from "@/lib/donnees";

// L'agenda d'un prof : /joris.deguet/agenda.ics, un fichier par prof généré au build (voir lib/agenda.ts).
// Le prof s'y abonne depuis sa page (Google Agenda, Outlook, Calendrier d'Apple) ; chaque déploiement le met à jour.
export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return profs().map((p) => ({ prof: p.id }));
}

export async function GET(_requete: Request, { params }: RouteContext<"/[prof]/agenda.ics">) {
  const p = prof((await params).prof);
  if (!p) return new Response("Agenda introuvable", { status: 404 });
  const evenements = evenementsDuProf(p, calendrierScolaire(), indexCours());
  return new Response(texteAgenda(nomAgendaProf(p.nom), evenements, new Date()), { headers: { "Content-Type": "text/calendar; charset=utf-8" } });
}
