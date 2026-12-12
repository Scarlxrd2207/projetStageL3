import { exigerUtilisateur, exigerResponsable } from '../utils/acces';
import * as repo from '../repositories/produit.repository';

export type Resultat<T = unknown> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: number; message: string };

const PRIX_MAX = 1000000000;

// Lit le nom et le prix, avec contrôle. Accepte une virgule comme séparateur décimal.
function lireDonnees(d: Record<string, unknown>): { nom?: string; prix?: number; erreur?: string } {
  const nom = typeof d.nomProduit === 'string' ? d.nomProduit.trim().toUpperCase() : '';
  if (nom === '') return { erreur: 'Le nom du produit est obligatoire' };
  if (nom.length > 100) return { erreur: 'Le nom ne doit pas dépasser 100 caractères' };

  const brut = String(d.prixUnitaire ?? '').trim().replace(',', '.');
  const prix = Number(brut);
  if (brut === '' || !Number.isFinite(prix)) return { erreur: 'Le prix doit être un nombre' };
  if (prix < 0) return { erreur: 'Le prix ne peut pas être négatif' };
  if (prix > PRIX_MAX) return { erreur: 'Prix trop élevé' };

  return { nom, prix: Math.round(prix * 100) / 100 };
}

export async function lister(idUser: string): Promise<Resultat> {
  const s = await exigerUtilisateur(idUser);
  if (!s.ok) return s;
  return { ok: true, status: 200, data: await repo.listerProduits() };
}

export async function trouver(idUser: string, idProduit: string): Promise<Resultat> {
  const s = await exigerUtilisateur(idUser);
  if (!s.ok) return s;
  const p = await repo.trouverProduit(idProduit);
  if (!p) return { ok: false, status: 404, message: 'Produit introuvable' };
  return { ok: true, status: 200, data: p };
}

export async function ajouter(idUser: string, d: Record<string, unknown>): Promise<Resultat> {
  const a = await exigerResponsable(idUser);
  if (!a.ok) return a;

  const v = lireDonnees(d);
  if (v.erreur || v.nom === undefined || v.prix === undefined) {
    return { ok: false, status: 400, message: v.erreur ?? 'Données invalides' };
  }

  if (await repo.existeNomProduit(v.nom)) {
    return { ok: false, status: 409, message: `Le produit « ${v.nom} » existe déjà` };
  }

  const p = await repo.creerProduit(v.nom, v.prix);
  return { ok: true, status: 201, data: p };
}

export async function modifier(idUser: string, idProduit: string, d: Record<string, unknown>): Promise<Resultat> {
  const a = await exigerResponsable(idUser);
  if (!a.ok) return a;

  const v = lireDonnees(d);
  if (v.erreur || v.nom === undefined || v.prix === undefined) {
    return { ok: false, status: 400, message: v.erreur ?? 'Données invalides' };
  }

  if (await repo.existeNomProduit(v.nom, idProduit)) {
    return { ok: false, status: 409, message: `Le produit « ${v.nom} » existe déjà` };
  }

  const p = await repo.modifierProduit(idProduit, v.nom, v.prix);
  if (!p) return { ok: false, status: 404, message: 'Produit introuvable' };
  return { ok: true, status: 200, data: p };
}

export async function supprimer(idUser: string, idProduit: string): Promise<Resultat<null>> {
  const a = await exigerResponsable(idUser);
  if (!a.ok) return a;

  try {
    const ok = await repo.supprimerProduit(idProduit);
    if (!ok) return { ok: false, status: 404, message: 'Produit introuvable' };
    return { ok: true, status: 204, data: null };
  } catch (err: any) {
    // Le produit est utilisé par des récoltes ou des stocks
    if (err.code === '23503') {
      return { ok: false, status: 409, message: 'Ce produit est utilisé (récoltes ou stock) et ne peut pas être supprimé' };
    }
    throw err;
  }
}