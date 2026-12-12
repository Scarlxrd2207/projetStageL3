import PDFDocument from 'pdfkit';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { exigerPresident } from '../utils/acces';
import {
  enteteFacture,
  lignesFacture,
  type EnteteFacture,
  type LigneFacture,
} from '../repositories/facture.repository';
import {
  trouverOuCreerConversation,
  ajouterMessage,
} from '../repositories/conversation.repository';
import { notifierConversation } from '../realtime';

export type Resultat<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: number; message: string };

type Doc = InstanceType<typeof PDFDocument>;

// Même dossier que la messagerie : le serveur le sert déjà sous /uploads
const DOSSIER = path.join(__dirname, '..', '..', 'uploads', 'messages');
fs.mkdirSync(DOSSIER, { recursive: true });

const STATUTS_FACTURABLES = ['EN_COURS_LIVRAISON', 'LIVREE'];

// Identité de la SOAM, affichée comme acheteur sur chaque facture
const SOAM = {
  nom: 'SOAM',
  representant: 'RASENDRISOA Maminirina Jean Joseph',
  fonction: 'Président',
};

// Couleurs de la facture : même vert que le tableau de bord
const COULEURS = {
  vert: '#586538',
  vertClair: '#F3F5EC',
  alterne: '#F8F9F4',
  blanc: '#FFFFFF',
  texte: '#1F2A14',
  gris: '#6B7560',
  filet: '#D9DDCB',
};

const PAGE = { largeur: 595, marge: 50 };
const CONTENU_LARGEUR = PAGE.largeur - PAGE.marge * 2; // 495
const LIMITE_TABLE = 720; // au-delà, la ligne passe sur une nouvelle page
const POSITION_PIED = 780;

// Colonnes du tableau (x et largeur, en points)
const COL = {
  produit: { x: 62, w: 210 },
  quantite: { x: 280, w: 70 },
  prix: { x: 360, w: 85 },
  montant: { x: 450, w: 85 },
};

export function numeroFacture(idCommande: string): string {
  return `FAC-${idCommande}`;
}

// Nombre avec espaces normales : les espaces insécables ne s'affichent pas dans la police du PDF
function nombre(valeur: number, decimales = 0): string {
  const fixe = Number(valeur).toFixed(decimales);
  const [entier, dec] = fixe.split('.');
  const groupes = entier.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return dec ? `${groupes},${dec}` : groupes;
}

function montant(valeur: number): string {
  const n = Number(valeur);
  return `${nombre(n, Number.isInteger(n) ? 0 : 2)} Ar`;
}

// Accepte "2026-12-12...", "12/12/2026" ou un objet Date, et renvoie "12/12/2026"
function formaterDate(valeur: unknown): string {
  if (!valeur) return '—';

  if (valeur instanceof Date) {
    const jj = String(valeur.getDate()).padStart(2, '0');
    const mm = String(valeur.getMonth() + 1).padStart(2, '0');
    return `${jj}/${mm}/${valeur.getFullYear()}`;
  }

  const texte = String(valeur).trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(texte);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;

  const fr = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(texte);
  if (fr) return `${fr[1]}/${fr[2]}/${fr[3]}`;

  return '—';
}

// Bandeau vert en haut : nom de la SOAM, titre et numéro de facture
function dessinerBandeau(doc: Doc, e: EnteteFacture) {
  doc.rect(0, 0, PAGE.largeur, 100).fill(COULEURS.vert);

  doc
    .fillColor(COULEURS.blanc)
    .font('Helvetica-Bold')
    .fontSize(26)
    .text('SOAM', PAGE.marge, 30);
  doc
    .font('Helvetica')
    .fontSize(10)
    .text("Facture d'approvisionnement", PAGE.marge, 62);

  doc
    .font('Helvetica-Bold')
    .fontSize(16)
    .text('FACTURE', 345, 30, { width: 200, align: 'right' });
  doc
    .font('Helvetica')
    .fontSize(10)
    .text(numeroFacture(e.idCommande), 345, 52, { width: 200, align: 'right' });
}

// Dates de commande et d'acceptation, sous le bandeau
function dessinerDates(doc: Doc, e: EnteteFacture) {
  doc.fillColor(COULEURS.gris).font('Helvetica').fontSize(9);
  doc.text(`Date de commande : ${formaterDate(e.dateCommande)}`, PAGE.marge, 116, { width: 230 });
  doc.text(`Date d'acceptation : ${formaterDate(e.dateAcceptation)}`, 300, 116, {
    width: 245,
    align: 'right',
  });
}

// Carte d'une partie (fournisseur ou acheteur)
function dessinerCarte(
  doc: Doc,
  x: number,
  y: number,
  largeur: number,
  hauteur: number,
  titre: string,
  nom: string,
  details: string[]
) {
  doc.rect(x, y, largeur, hauteur).fill(COULEURS.vertClair);
  doc.rect(x, y, 4, hauteur).fill(COULEURS.vert);

  doc
    .fillColor(COULEURS.vert)
    .font('Helvetica-Bold')
    .fontSize(8)
    .text(titre.toUpperCase(), x + 16, y + 12, { width: largeur - 28 });

  doc
    .fillColor(COULEURS.texte)
    .font('Helvetica-Bold')
    .fontSize(11)
    .text(nom, x + 16, y + 28, { width: largeur - 28 });

  doc.fillColor(COULEURS.gris).font('Helvetica').fontSize(9);
  for (const ligne of details) {
    doc.text(ligne, x + 16, doc.y + 2, { width: largeur - 28 });
  }
}

// Fournisseur à gauche, acheteur (SOAM et son président) à droite
function dessinerParties(doc: Doc, e: EnteteFacture) {
  const y = 140;
  const hauteur = 92;
  const largeur = (CONTENU_LARGEUR - 16) / 2;

  dessinerCarte(doc, PAGE.marge, y, largeur, hauteur, 'Fournisseur', `Coopérative ${e.nomCoop}`, [
    `Code : ${e.idCoop}`,
  ]);

  dessinerCarte(
    doc,
    PAGE.marge + largeur + 16,
    y,
    largeur,
    hauteur,
    'Acheteur',
    SOAM.nom,
    [`Représenté par ${SOAM.representant}`, `Fonction : ${SOAM.fonction}`]
  );
}

// En-tête du tableau : bandeau vert, texte blanc
function enteteTableau(doc: Doc, y: number): number {
  doc.rect(PAGE.marge, y, CONTENU_LARGEUR, 26).fill(COULEURS.vert);

  doc.fillColor(COULEURS.blanc).font('Helvetica-Bold').fontSize(8.5);
  doc.text('PRODUIT', COL.produit.x, y + 9, { width: COL.produit.w });
  doc.text('QUANTITÉ (KG)', COL.quantite.x, y + 9, { width: COL.quantite.w, align: 'right' });
  doc.text('PRIX UNITAIRE', COL.prix.x, y + 9, { width: COL.prix.w, align: 'right' });
  doc.text('MONTANT', COL.montant.x, y + 9, { width: COL.montant.w, align: 'right' });

  return y + 26;
}

// Lignes du tableau, à fond alterné. Nouvelle page si besoin, avec l'en-tête répété.
function dessinerLignes(doc: Doc, lignes: LigneFacture[]): number {
  let y = enteteTableau(doc, 252);

  lignes.forEach((l, i) => {
    doc.font('Helvetica').fontSize(9.5);
    const hauteurNom = doc.heightOfString(l.nomProduit, { width: COL.produit.w });
    const hauteur = Math.max(26, hauteurNom + 12);

    if (y + hauteur > LIMITE_TABLE) {
      doc.addPage();
      y = enteteTableau(doc, PAGE.marge);
    }

    const quantite = Number(l.quantite);
    const prix = Number(l.prixUnitaire);

    doc
      .rect(PAGE.marge, y, CONTENU_LARGEUR, hauteur)
      .fill(i % 2 === 0 ? COULEURS.blanc : COULEURS.alterne);

    doc.fillColor(COULEURS.texte).font('Helvetica').fontSize(9.5);
    doc.text(l.nomProduit, COL.produit.x, y + 7, { width: COL.produit.w });
    doc.text(nombre(quantite, Number.isInteger(quantite) ? 0 : 2), COL.quantite.x, y + 7, {
      width: COL.quantite.w,
      align: 'right',
    });
    doc.text(montant(prix), COL.prix.x, y + 7, { width: COL.prix.w, align: 'right' });
    doc.text(montant(quantite * prix), COL.montant.x, y + 7, {
      width: COL.montant.w,
      align: 'right',
    });

    y += hauteur;
  });

  return y;
}

// Encadré du total, à droite, sous le tableau
function dessinerTotal(doc: Doc, y: number, total: number) {
  let haut = y + 16;
  if (haut + 50 > 740) {
    doc.addPage();
    haut = PAGE.marge;
  }

  const largeur = 200;
  const x = PAGE.largeur - PAGE.marge - largeur;

  doc.rect(x, haut, largeur, 50).fill(COULEURS.vert);
  doc
    .fillColor(COULEURS.blanc)
    .font('Helvetica-Bold')
    .fontSize(9)
    .text('TOTAL', x + 16, haut + 10, { width: largeur - 32 });
  doc
    .font('Helvetica-Bold')
    .fontSize(16)
    .text(montant(total), x + 16, haut + 26, { width: largeur - 32, align: 'right' });

  doc
    .fillColor(COULEURS.gris)
    .font('Helvetica')
    .fontSize(8)
    .text('Montant calculé sur les quantités confirmées.', PAGE.marge, haut + 12, {
      width: 270,
    });
}

// Ligne et mention de génération, en bas de la dernière page
function dessinerPied(doc: Doc) {
  doc
    .moveTo(PAGE.marge, POSITION_PIED - 8)
    .lineTo(PAGE.largeur - PAGE.marge, POSITION_PIED - 8)
    .strokeColor(COULEURS.filet)
    .stroke();

  const aujourdhui = formaterDate(new Date());
  doc
    .fillColor(COULEURS.gris)
    .font('Helvetica')
    .fontSize(8)
    .text(
      `Document généré automatiquement par la plateforme SOAM le ${aujourdhui}.`,
      PAGE.marge,
      POSITION_PIED,
      { width: CONTENU_LARGEUR, align: 'center' }
    );
}

// Construit le PDF en mémoire et renvoie son contenu
function construirePdf(e: EnteteFacture, lignes: LigneFacture[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: PAGE.marge,
      info: { Title: numeroFacture(e.idCommande), Author: SOAM.nom },
    });
    const morceaux: Buffer[] = [];
    doc.on('data', (m: Buffer) => morceaux.push(m));
    doc.on('end', () => resolve(Buffer.concat(morceaux)));
    doc.on('error', reject);

    const total = lignes.reduce((somme, l) => somme + Number(l.quantite) * Number(l.prixUnitaire), 0);

    dessinerBandeau(doc, e);
    dessinerDates(doc, e);
    dessinerParties(doc, e);
    const fin = dessinerLignes(doc, lignes);
    dessinerTotal(doc, fin, total);
    dessinerPied(doc);

    doc.end();
  });
}

// Envoi de la facture par la messagerie : président de la coopérative de la commande uniquement.
// Appelée à la confirmation de réception (automatique) ou à la demande (renvoi manuel).
export async function envoyerFacture(
  idCommande: string,
  idUser: string
): Promise<Resultat<{ idMessage: string; numero: string }>> {
  const pres = await exigerPresident(idUser);
  if (!pres.ok) return pres;

  const entete = await enteteFacture(idCommande);
  if (!entete || entete.idCoop !== pres.idCoop) {
    return { ok: false, status: 404, message: 'Commande introuvable' };
  }

  if (!STATUTS_FACTURABLES.includes(entete.statutCommande)) {
    return {
      ok: false,
      status: 409,
      message: "La facture ne peut être envoyée qu'après acceptation de la commande",
    };
  }

  const lignes = await lignesFacture(idCommande);
  if (lignes.length === 0) {
    return { ok: false, status: 400, message: 'Aucune quantité confirmée sur cette commande' };
  }

  const sansPrix = [...new Set(lignes.filter((l) => !(l.prixUnitaire > 0)).map((l) => l.nomProduit))];
  if (sansPrix.length > 0) {
    return {
      ok: false,
      status: 400,
      message: `Prix non défini pour : ${sansPrix.join(', ')}. Renseignez le prix des produits avant d'envoyer la facture.`,
    };
  }

  const pdf = await construirePdf(entete, lignes);
  const nomStocke = `${crypto.randomUUID()}.pdf`;
  fs.writeFileSync(path.join(DOSSIER, nomStocke), pdf);

  const numero = numeroFacture(idCommande);
  const url = `/uploads/messages/${nomStocke}`;

  // La facture part dans la discussion avec le responsable qui a passé la commande
  const idConversation = await trouverOuCreerConversation(entete.idCoop, entete.idUserResponsable);
  const idMessage = await ajouterMessage(idConversation, idUser, `FICHIER|${numero}.pdf|${url}`);

  notifierConversation(entete.idCoop, { type: 'message', idCoop: entete.idCoop, idConversation });
  return { ok: true, status: 201, data: { idMessage, numero } };
}