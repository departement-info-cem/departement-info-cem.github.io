"use client";
import { useState } from "react";
import { ExternalLink, FileText, Pencil } from "lucide-react";
import { lienEdition } from "@/lib/chemins";
import { bouton } from "@/lib/bouton";

// Choisis ton nom : on te donne les liens directs vers l'éditeur GitHub de ta fiche et de ta présentation.
export function ChoixProfEdition({ profs }: { profs: { id: string; nom: string; presentation: string }[] }) {
  const [id, setId] = useState("");
  const choisi = profs.find((p) => p.id === id);
  return (
    <div className="flex flex-col flex-wrap gap-2 sm:flex-row">
      <select value={id} onChange={(e) => setId(e.target.value)} className="h-10 rounded-md border border-input bg-background px-3 sm:w-72" aria-label="Ton nom">
        <option value="">Choisis ton nom...</option>
        {profs.map((p) => (
          <option key={p.id} value={p.id}>
            {p.nom}
          </option>
        ))}
      </select>
      {choisi && (
        <>
          <a href={lienEdition(`profs/${choisi.id}.yaml`)} target="_blank" rel="noreferrer" className={bouton()}>
            <Pencil className="size-4" /> Modifier {choisi.id}.yaml <ExternalLink className="size-4" />
          </a>
          <a href={choisi.presentation} target="_blank" rel="noreferrer" className={bouton({ variant: "outline" })}>
            <FileText className="size-4" /> Ma présentation <ExternalLink className="size-4" />
          </a>
        </>
      )}
    </div>
  );
}
