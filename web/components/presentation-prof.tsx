import Markdown, { defaultUrlTransform, type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeRaw from "rehype-raw";
import rehypeSanitize from "rehype-sanitize";
import { photo } from "@/lib/chemins";

// La présentation d'un prof (data/profs/<id>.md), rendue comme un README sur GitHub : Markdown GFM
// (tableaux, listes de tâches, notes de bas de page) et HTML, filtré avec la liste de balises de GitHub
// (schéma par défaut de rehype-sanitize) : ni <script>, ni style, ni attributs on*.

// La page a déjà son h1 (le nom du prof) : les titres du texte descendent d'un niveau.
const TITRES: Components = { h1: "h2", h2: "h3", h3: "h4", h4: "h5", h5: "h6" };

// Dans l'éditeur de GitHub, une image de data/photos/ s'écrit ../photos/moi.jpg (relatif au fichier .md).
// Sur le site, les photos sont dans /photos/ (voir scripts/copier-photos.ts).
function adresse(url: string): string {
  const image = /^\.\.\/photos\/(.+)$/.exec(url);
  return image ? photo(image[1]) : defaultUrlTransform(url);
}

// Comme sur GitHub : images en ligne (badges côte à côte : le CSS de base de Tailwind les met en bloc) ; code en ligne
// sur fond clair (l'en-tête est gris), sans les accents graves qu'ajoute « prose » ; cases à cocher sans puce.
// La largeur est celle du conteneur (app/[prof]/page.tsx).
const STYLE = [
  "prose prose-neutral max-w-none dark:prose-invert prose-a:text-primary prose-img:inline prose-img:my-0",
  "prose-code:font-normal prose-code:before:content-none prose-code:after:content-none",
  "[&_:not(pre)>code]:rounded [&_:not(pre)>code]:bg-background [&_:not(pre)>code]:px-1.5 [&_:not(pre)>code]:py-0.5",
  // Listes serrées comme sur GitHub (0,25 em entre les éléments ; prose en met le double)
  "[&_.task-list-item]:list-none prose-li:my-1",
  // Image flottante (<img align="left">), comme sur GitHub : 20 px d'espace à côté, et le bloc qui la suit commence à
  // sa hauteur (GitHub ne met pas de marge en haut des blocs, prose oui). Un bloc de code trop serré à côté passe
  // dessous (sur téléphone), séparé de l'image par sa marge du bas.
  "[&_img[align=left]]:mr-5 [&_img[align=right]]:ml-5 [&_img[align]]:mb-4 [&_img[align]+*]:mt-0 prose-pre:min-w-64",
  // Titres décalés (# → h2, ## → h3, ### → h4) : plus petits que le nom du prof ; prose ne stylise pas h5 et h6
  "prose-h2:text-[1.4em] prose-h3:text-[1.2em] prose-h4:text-[1.05em] [&_:is(h5,h6)]:font-semibold [&_:is(h5,h6)]:text-(--tw-prose-headings)",
].join(" ");

export function PresentationProf({ texte }: { texte: string }) {
  return (
    <div className={STYLE}>
      <Markdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeRaw, rehypeSanitize]} components={TITRES} urlTransform={adresse}>
        {texte}
      </Markdown>
    </div>
  );
}
