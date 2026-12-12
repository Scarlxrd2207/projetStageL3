// Formats et libellés partagés par tous les tableaux de bord.
// Un seul endroit = mêmes mots, mêmes formats, mêmes couleurs partout (cohérence).

export function formaterKg(n: number): string {
  return `${n.toLocaleString('fr-FR')} kg`;
}

// "2026-11-18" devient "18/11/2026"
export function formaterDate(iso: string): string {
  const [annee, mois, jour] = iso.slice(0, 10).split('-');
  return `${jour}/${mois}/${annee}`;
}

export function formaterHeure(date: Date): string {
  return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

export const LIBELLES_STATUT: Record<string, string> = {
  EN_ATTENTE: 'En attente',
  EN_COURS_LIVRAISON: 'En cours de livraison',
  LIVREE: 'Livrée',
  REFUSEE: 'Refusée',
};

// Code couleur : orange = à surveiller, bleu = en cours, vert = terminé, rouge = refusé
export const CLASSES_STATUT: Record<string, string> = {
  EN_ATTENTE: 'attente',
  EN_COURS_LIVRAISON: 'cours',
  LIVREE: 'livree',
  REFUSEE: 'refusee',
};

export function infosPaiement(statut: string): { libelle: string; classe: string } {
  return statut === 'PAYE'
    ? { libelle: 'Payé', classe: 'livree' }
    : { libelle: 'Non payé', classe: 'attente' };
}