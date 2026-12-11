"use client";
import { useState } from "react";
import { CalendarPlus, Check, Copy } from "lucide-react";
import { cheminAgendaProf, nomAgendaProf, ORIGINE } from "@/lib/agenda";
import { bouton } from "@/lib/bouton";

// Page d'un prof, encadré « C'est ta page ? » : s'abonner à son propre agenda (/<prof>/agenda.ics, généré au build : lib/agenda.ts).
// Un abonnement plutôt qu'un fichier à importer : l'appli relit l'adresse, les changements de la fiche suivent tout seuls.
export function AgendaProf({ id, nom }: { id: string; nom: string }) {
  const [copie, setCopie] = useState<"oui" | "refuse">();
  const adresse = `${ORIGINE}${cheminAgendaProf(id)}`;
  const webcal = adresse.replace(/^https:/, "webcal:");

  async function copier() {
    try {
      await navigator.clipboard.writeText(adresse);
      setCopie("oui");
      setTimeout(() => setCopie(undefined), 2500);
    } catch {
      // Presse-papiers refusé : l'adresse paraît sous les boutons, à copier à la main
      setCopie("refuse");
    }
  }

  return (
    <div className="mt-4 border-t border-dashed pt-4">
      <h3 className="mb-1 flex items-center gap-2 font-bold">
        <CalendarPlus className="size-4" /> Ton horaire dans ton agenda
      </h3>
      <p className="mb-3 text-muted-foreground">Cours, dispos, centre d&apos;aide, réunions et tes dates pour toute la session, avec les congés du cégep, aux couleurs du site.</p>
      <div className="flex flex-wrap gap-2">
        <a href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`} target="_blank" rel="noreferrer" className={bouton({ variant: "outline", size: "sm" })}>
          Google Agenda
        </a>
        {/* Outlook du cégep (Microsoft 365) : « S'abonner à partir du web », déjà rempli */}
        <a
          href={`https://outlook.office.com/calendar/0/addfromweb?url=${encodeURIComponent(adresse)}&name=${encodeURIComponent(nomAgendaProf(nom))}`}
          target="_blank"
          rel="noreferrer"
          className={bouton({ variant: "outline", size: "sm" })}
        >
          Outlook
        </a>
        <a href={webcal} className={bouton({ variant: "outline", size: "sm" })}>
          iPhone, Mac
        </a>
        <button type="button" onClick={copier} className={bouton({ variant: "ghost", size: "sm" })} aria-live="polite">
          {copie === "oui" ? <Check className="size-4" /> : <Copy className="size-4" />} {copie === "oui" ? "Adresse copiée" : "Copier l'adresse"}
        </button>
      </div>
      {copie === "refuse" && <code className="mt-2 block break-all rounded bg-muted p-2 text-xs select-all">{adresse}</code>}
      <p className="mt-2 text-xs text-muted-foreground">
        Autre appli : colle l&apos;adresse dans «&nbsp;Ajouter un calendrier à partir d&apos;Internet&nbsp;». Une modification de ta page y paraît en quelques heures (jusqu&apos;à une journée
        dans Google et Outlook).
      </p>
    </div>
  );
}
