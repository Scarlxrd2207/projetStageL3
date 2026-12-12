import type { ReactElement } from 'react';
import { AlertCircle, Check, CheckCheck, Download, FileText } from 'lucide-react';
import { telechargerFichier, urlFichier } from '../services/message.service';
import type { MessageAffiche } from '../services/message.service';

// Éléments communs aux pages de messagerie (liste, discussion, page complète) :
// mêmes bulles, mêmes formats, mêmes messages partout (cohérence).

export const LONGUEUR_MAX = 500;
export const SEUIL_COMPTEUR = 50; // le compteur ne se met en avant que lorsqu'il reste peu de caractères
export const MSG_INTROUVABLE = 'Cette discussion est introuvable. Choisissez-en une autre dans la liste.';

/* ---------- Petits utilitaires ---------- */

export function initiales(nom: string): string {
  return nom
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((m) => m[0])
    .join('')
    .toUpperCase();
}

// dateEnvoi au format "DD/MM/YYYY HH:MM"
export function jourDe(dateHeure: string): string {
  return dateHeure.split(' ')[0] ?? '';
}

export function heureDe(dateHeure: string): string {
  return dateHeure.split(' ')[1] ?? '';
}

export function formaterJour(d: Date): string {
  const jj = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${jj}/${mm}/${d.getFullYear()}`;
}

// « Aujourd'hui » et « Hier » se lisent plus vite qu'une date
export function libelleJour(jour: string): string {
  const aujourdhui = new Date();
  const hier = new Date();
  hier.setDate(aujourdhui.getDate() - 1);
  if (jour === formaterJour(aujourdhui)) return 'Aujourd’hui';
  if (jour === formaterJour(hier)) return 'Hier';
  return jour;
}

export function estImage(nom: string): boolean {
  return /\.(png|jpe?g|gif)$/i.test(nom);
}

// Défilement doux, sauf si l'utilisateur a demandé de réduire les animations
export function comportementDefilement(): ScrollBehavior {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
}

export function pluriel(n: number, mot: string): string {
  return `${n} ${mot}${n > 1 ? 's' : ''}`;
}

// Brouillon conservé par discussion : changer de page ne fait rien perdre
export function lireBrouillon(id: string): string {
  try {
    return sessionStorage.getItem(`messagerie-brouillon-${id}`) ?? '';
  } catch {
    return '';
  }
}

export function ecrireBrouillon(id: string, texte: string): void {
  try {
    if (texte) sessionStorage.setItem(`messagerie-brouillon-${id}`, texte);
    else sessionStorage.removeItem(`messagerie-brouillon-${id}`);
  } catch {
    /* stockage indisponible : le brouillon n'est simplement pas conservé */
  }
}

/* ---------- Bulles ---------- */

// Message affiché tout de suite, avant la confirmation du serveur (feedback immédiat)
export interface MessageEnAttente {
  cle: string;
  idConversation: string;
  contenu: string;
  etat: 'envoi' | 'echec';
}

export function BulleMessage({ m, onErreur }: { m: MessageAffiche; onErreur: (msg: string) => void }) {
  const fichier = m.fichier;
  const lu = m.luMessage === 'Oui';

  async function telecharger() {
    if (!fichier) return;
    try {
      await telechargerFichier(fichier.url, fichier.nom);
    } catch {
      onErreur(`Le fichier « ${fichier.nom} » n’a pas pu être téléchargé. Réessayez.`);
    }
  }

  return (
    <div className={`msg-ligne ${m.estMoi ? 'moi' : ''}`}>
      <div className="msg-bulle">
        {fichier && estImage(fichier.nom) && (
          <a href={urlFichier(fichier.url)} target="_blank" rel="noreferrer" className="msg-image-lien">
            <img className="msg-image" src={urlFichier(fichier.url)} alt={`Image envoyée : ${fichier.nom}`} />
          </a>
        )}

        {fichier && !estImage(fichier.nom) && (
          <button
            type="button"
            className="msg-fichier"
            onClick={telecharger}
            aria-label={`Télécharger le fichier ${fichier.nom}`}
          >
            <FileText size={22} aria-hidden="true" />
            <span className="msg-fichier-nom">{fichier.nom}</span>
            <Download size={16} aria-hidden="true" />
          </button>
        )}

        {!fichier && <div className="msg-texte">{m.contenuMessage}</div>}

        <div className="msg-pied">
          {!m.estMoi && <span className="msg-expediteur">{m.expediteur}</span>}
          <time>{heureDe(m.dateEnvoi)}</time>
          {m.estMoi && (
            <span className="msg-lecture">
              {lu ? <CheckCheck size={14} aria-hidden="true" /> : <Check size={14} aria-hidden="true" />}
              <span className="sr-only">{lu ? 'Lu' : 'Envoyé'}</span>
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

export function BulleEnAttente({
  m,
  onReessayer,
  onAnnuler,
}: {
  m: MessageEnAttente;
  onReessayer: () => void;
  onAnnuler: () => void;
}) {
  const echec = m.etat === 'echec';
  return (
    <div className="msg-ligne moi">
      <div className={`msg-bulle ${echec ? 'echec' : ''}`}>
        <div className="msg-texte">{m.contenu}</div>
        <div className="msg-pied">
          {echec ? (
            <>
              <span className="msg-etat">
                <AlertCircle size={14} aria-hidden="true" /> Non envoyé
              </span>
              <button type="button" className="msg-action" onClick={onReessayer}>
                Réessayer
              </button>
              <button type="button" className="msg-action" onClick={onAnnuler}>
                Annuler
              </button>
            </>
          ) : (
            <span className="msg-etat">
              <span className="msg-envoi-spinner" aria-hidden="true" /> Envoi…
            </span>
          )}
        </div>
      </div>
    </div>
  );
}


/* ---------- Construction du fil : séparateurs de jour, messages, envois en cours ---------- */

interface ActionsFil {
  onErreur: (message: string) => void;
  onReessayer: (cle: string) => void;
  onAnnuler: (cle: string) => void;
}

export function construireFil(
  messages: MessageAffiche[],
  enAttente: MessageEnAttente[],
  actions: ActionsFil
): ReactElement[] {
  const elements: ReactElement[] = [];
  let jourCourant = '';

  for (const m of messages) {
    const jour = jourDe(m.dateEnvoi);
    if (jour !== jourCourant) {
      jourCourant = jour;
      elements.push(
        <div key={`sep-${m.idMessage}`} className="msg-sep">
          <span>{libelleJour(jour)}</span>
        </div>
      );
    }
    elements.push(<BulleMessage key={m.idMessage} m={m} onErreur={actions.onErreur} />);
  }

  if (enAttente.length > 0) {
    if (jourCourant !== formaterJour(new Date())) {
      elements.push(
        <div key="sep-attente" className="msg-sep">
          <span>Aujourd’hui</span>
        </div>
      );
    }
    for (const m of enAttente) {
      elements.push(
        <BulleEnAttente
          key={m.cle}
          m={m}
          onReessayer={() => actions.onReessayer(m.cle)}
          onAnnuler={() => actions.onAnnuler(m.cle)}
        />
      );
    }
  }
  return elements;
}