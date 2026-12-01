import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PresentationProf } from "@/components/presentation-prof";

const rendu = (texte: string) => renderToStaticMarkup(createElement(PresentationProf, { texte }));

describe("présentation d'un prof (Markdown comme un README de GitHub)", () => {
  it("rend le Markdown GFM : tableaux, listes de tâches, texte barré", () => {
    const html = rendu("| A | B |\n| - | - |\n| 1 | 2 |\n\n- [x] fait\n\n~~vieux~~");
    expect(html).toContain("<table>");
    expect(html).toContain('type="checkbox"');
    expect(html).toContain("<del>vieux</del>");
  });

  it("garde le HTML permis sur GitHub", () => {
    const html = rendu('<details><summary>Plus</summary>\n\nCaché\n\n</details>\n\n<img src="https://exemple.com/a.png" width="100">');
    expect(html).toContain("<details>");
    expect(html).toContain("<summary>Plus</summary>");
    expect(html).toContain('width="100"');
  });

  it("enlève scripts, styles, attributs on* et liens javascript:", () => {
    const html = rendu('<script>alert(1)</script>\n\n<img src="x.png" onerror="alert(1)">\n\n<p style="color:red">rouge</p>\n\n[clic](javascript:alert(1))');
    expect(html).not.toContain("<script");
    expect(html).not.toContain("onerror");
    expect(html).not.toContain("style=");
    expect(html).not.toContain("javascript:");
  });

  it("descend les titres de deux niveaux (la page a son h1 et la section, son h2)", () => {
    const html = rendu("# Bonjour\n\n## Parcours");
    expect(html).toContain("<h3>Bonjour</h3>");
    expect(html).toContain("<h4>Parcours</h4>");
    expect(html).not.toMatch(/<h[12]/);
  });

  it("sert les images de data/photos/ depuis /photos/", () => {
    expect(rendu("![Moi](../photos/moi.jpg)")).toContain('src="/photos/moi.jpg"');
  });
});
