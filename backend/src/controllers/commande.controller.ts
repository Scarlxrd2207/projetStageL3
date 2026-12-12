import { Request, Response } from 'express';
import * as service from '../services/commande.service';
import { exigerUtilisateur, exigerResponsable } from '../utils/acces';

const SANS_COOPERATIVE = 'Aucune coopérative n’est rattachée à ce compte';

function texte(valeur: unknown): string {
  return typeof valeur === 'string' ? valeur : '';
}

function lireId(req: Request): string {
  const id = req.params.id;
  return Array.isArray(id) ? id[0] : id;
}

export async function getCommandes(req: Request, res: Response) {
  const s = await exigerUtilisateur(texte(req.query.idUser));
  if (!s.ok) return res.status(s.status).json({ message: s.message });

  // Un président sans coopérative ne doit rien voir (et surtout pas tout voir)
  if (s.role === 'PRESIDENT' && !s.idCoop) {
    return res.status(403).json({ message: SANS_COOPERATIVE });
  }

  const idCoop = s.role === 'PRESIDENT' ? (s.idCoop ?? undefined) : texte(req.query.idCoop) || undefined;
  res.json(await service.lister({ idCoop }));
}

export async function getCommande(req: Request, res: Response) {
  const s = await exigerUtilisateur(texte(req.query.idUser));
  if (!s.ok) return res.status(s.status).json({ message: s.message });

  if (s.role === 'PRESIDENT' && !s.idCoop) {
    return res.status(403).json({ message: SANS_COOPERATIVE });
  }

  const idCoop = s.role === 'PRESIDENT' ? (s.idCoop ?? undefined) : undefined;
  const r = await service.detail(lireId(req), idCoop);
  if (!r.ok) return res.status(r.status).json({ message: r.message });
  res.json(r.data);
}

export async function postCommande(req: Request, res: Response) {
  const s = await exigerResponsable(texte(req.body.idUser));
  if (!s.ok) return res.status(s.status).json({ message: s.message });

  const r = await service.creer(texte(req.body.idCoop), s.idUser, req.body.lignes);
  if (!r.ok) return res.status(r.status).json({ message: r.message });
  res.status(201).json(r.data);
}

export async function postAccepterCommande(req: Request, res: Response) {
  const r = await service.accepter(lireId(req), texte(req.body.idUser), req.body.lignes);
  if (!r.ok) return res.status(r.status).json({ message: r.message });
  res.json(r.data);
}

export async function postRefuserCommande(req: Request, res: Response) {
  const r = await service.refuser(lireId(req), texte(req.body.idUser));
  if (!r.ok) return res.status(r.status).json({ message: r.message });
  res.json(r.data);
}

export async function postAnnulerCommande(req: Request, res: Response) {
  const r = await service.annuler(lireId(req), texte(req.body.idUser));
  if (!r.ok) return res.status(r.status).json({ message: r.message });
  res.json(r.data);
}

// Statut de paiement : responsable SOAM
export async function postPaiement(req: Request, res: Response) {
  const r = await service.changerPaiement(lireId(req), texte(req.body.idUser), req.body.statutPaiement);
  if (!r.ok) return res.status(r.status).json({ message: r.message });
  res.json(r.data);
}

// Réception du paiement : président
export async function postConfirmerPaiement(req: Request, res: Response) {
  const r = await service.confirmerReception(lireId(req), texte(req.body.idUser));
  if (!r.ok) return res.status(r.status).json({ message: r.message });
  res.json(r.data);
}