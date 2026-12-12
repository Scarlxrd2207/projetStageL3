import { Request, Response } from 'express';
import * as service from '../services/produit.service';

function texte(valeur: unknown): string {
  return typeof valeur === 'string' ? valeur : '';
}

function lireId(req: Request): string {
  const id = req.params.id;
  return Array.isArray(id) ? id[0] : id;
}

// Transforme le résultat du service en réponse HTTP, et intercepte les erreurs inattendues
async function executer(res: Response, action: () => Promise<service.Resultat>) {
  try {
    const r = await action();
    if (!r.ok) return res.status(r.status).json({ message: r.message });
    if (r.status === 204) return res.status(204).end();
    return res.status(r.status).json(r.data);
  } catch (err) {
    console.error('Erreur produit :', err);
    return res.status(500).json({ message: `Erreur serveur : ${(err as Error).message}` });
  }
}

// GET /api/produits?idUser=...
export const getProduits = (req: Request, res: Response) =>
  executer(res, () => service.lister(texte(req.query.idUser)));

// GET /api/produits/:id?idUser=...
export const getProduit = (req: Request, res: Response) =>
  executer(res, () => service.trouver(texte(req.query.idUser), lireId(req)));

// POST /api/produits  { idUser, nomProduit, prixUnitaire }
export const postProduit = (req: Request, res: Response) =>
  executer(res, () => service.ajouter(texte(req.body.idUser), req.body));

// PUT /api/produits/:id  { idUser, nomProduit, prixUnitaire }
export const putProduit = (req: Request, res: Response) =>
  executer(res, () => service.modifier(texte(req.body.idUser), lireId(req), req.body));

// DELETE /api/produits/:id?idUser=...
export const deleteProduit = (req: Request, res: Response) =>
  executer(res, () => service.supprimer(texte(req.query.idUser), lireId(req)));