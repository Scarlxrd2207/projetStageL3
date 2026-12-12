import * as XLSX from 'xlsx-js-style';

export type Colonne<T> = {
  entete: string;
  valeur: (ligne: T) => string | number;
};

// Couleur des en-têtes : même vert que la charte (--color-soam)
const VERT_ENTETE = '586538';

const STYLE_ENTETE = {
  fill: { patternType: 'solid', fgColor: { rgb: VERT_ENTETE } },
  font: { bold: true, color: { rgb: 'FFFFFF' } },
  alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
  border: {
    top: { style: 'thin', color: { rgb: 'FFFFFF' } },
    bottom: { style: 'thin', color: { rgb: 'FFFFFF' } },
    left: { style: 'thin', color: { rgb: 'FFFFFF' } },
    right: { style: 'thin', color: { rgb: 'FFFFFF' } },
  },
};

// Crée un fichier Excel à partir d'une liste, avec les colonnes données, puis le télécharge
export function exporterExcel<T>(
  lignes: T[],
  colonnes: Colonne<T>[],
  nomFeuille: string,
  nomFichier: string
): void {
  const donnees = lignes.map((ligne) =>
    Object.fromEntries(colonnes.map((c) => [c.entete, c.valeur(ligne)]))
  );

  const feuille = XLSX.utils.json_to_sheet(donnees);

  // Style de la ligne d'en-têtes (ligne 1)
  colonnes.forEach((_, i) => {
    const adresse = XLSX.utils.encode_cell({ r: 0, c: i });
    if (feuille[adresse]) feuille[adresse].s = STYLE_ENTETE;
  });

  // Hauteur de la ligne d'en-têtes
  feuille['!rows'] = [{ hpt: 28 }];

  // Largeur de chaque colonne adaptée à son contenu
  feuille['!cols'] = colonnes.map((c) => ({
    wch:
      Math.max(
        c.entete.length,
        ...donnees.map((d) => String(d[c.entete] ?? '').length)
      ) + 3,
  }));

  // Figer la ligne d'en-têtes pour qu'elle reste visible au défilement
  feuille['!freeze'] = { xSplit: 0, ySplit: 1 };

  const classeur = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(classeur, feuille, nomFeuille);

  const date = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(classeur, `${nomFichier}-${date}.xlsx`);
}