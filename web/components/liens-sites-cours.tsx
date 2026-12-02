import { ExternalLink } from "lucide-react";
import type { InfoCours } from "@/components/horaire-semaine";
import { bouton } from "@/lib/bouton";
import { court } from "@/lib/mes-cours";

// Fenêtres de détails (une séance de l'horaire, un jour du calendrier) : le site de chaque cours, d'après « url » dans
// data/cours.yaml. Le contenu des séances et les énoncés y restent : on y mène sans rien en recopier.
export function LiensSitesCours({ numeros, cours }: { numeros: (string | undefined)[]; cours: InfoCours }) {
  // Un ancien numéro donne le même cours : un seul lien
  const sites = [...new Map(numeros.flatMap((no) => {
    const info = no ? cours[no.toUpperCase()] : undefined;
    return info?.url ? [[info.no, { no: info.no, nom: info.nom, url: info.url }] as const] : [];
  })).values()];
  if (sites.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {/* Plusieurs cours : le nom, que les étudiants retiennent mieux que le sigle. Un nom long passe à la ligne :
          sur une seule ligne, le bouton élargirait la fenêtre (une grille) et tout son contenu en déborderait. */}
      {sites.map((s) => (
        <a key={s.no} href={s.url} target="_blank" rel="noreferrer" title={court(s.no)} className={bouton({ variant: "outline", size: "sm" }, "h-auto min-h-7 shrink py-1 text-left whitespace-normal")}>
          Site du cours{sites.length > 1 && ` ${s.nom}`} <ExternalLink className="size-4" />
        </a>
      ))}
    </div>
  );
}
