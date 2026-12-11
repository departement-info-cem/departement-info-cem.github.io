import type { Metadata } from "next";
import { Conteneur, TitrePage } from "@/components/titre-page";
import { EnCeMoment } from "@/components/en-ce-moment";
import { HoraireLabos } from "@/components/horaire-labos";
import { ExamensCommunsLabos } from "@/components/examens-communs-labos";
import { indexCours, laboratoires, profsHoraire } from "@/lib/donnees";
import { ScrollToHash } from "@/components/scroll-to-hash";

// Où sont les profs en ce moment : pas dans les moteurs de recherche
export const metadata: Metadata = { title: "Locaux : profs et laboratoires", robots: { index: false } };

export default function PageMaintenant() {
  return (
    <>
      <ScrollToHash />
      <TitrePage titre="Locaux" sousTitre="Quels profs sont disponibles, et où ? Quels laboratoires sont libres ?" />
      <Conteneur className="space-y-10">
        <EnCeMoment profs={profsHoraire()} labos={laboratoires()} />
        <ExamensCommunsLabos labos={laboratoires()} profs={profsHoraire()} />
        <section id="horaire-laboratoires">
          <h2 className="mb-3 text-2xl font-bold">Horaire des laboratoires</h2>
          <HoraireLabos labos={laboratoires()} profs={profsHoraire()} cours={indexCours()} />
          <p className="mt-3 text-sm text-muted-foreground">
            Horaire officiel des locaux de la session (
            <a href="https://departement-info-cem.github.io/420-SN1/pdf/horairelabos.pdf" target="_blank" rel="noreferrer" className="text-primary underline">
              PDF
            </a>
            ).
          </p>
        </section>
      </Conteneur>
    </>
  );
}
