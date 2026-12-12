import { Link } from 'react-router-dom';
import { AlertCircle, ArrowRight, Inbox, RefreshCw } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import {
  CLASSES_STATUT,
  LIBELLES_STATUT,
  formaterDate,
  formaterHeure,
  formaterKg,
  infosPaiement,
} from '../utils/formats';

/* ---------- En-tête : identique sur toutes les pages (mise en page homogène) ---------- */

interface EnteteProps {
  titre: string;
  sousTitre: string;
  majA: Date | null;
  enCours: boolean;
  onActualiser: () => void;
}

export function EnteteDashboard({ titre, sousTitre, majA, enCours, onActualiser }: EnteteProps) {
  return (
    <header className="dash-header">
      <div>
        <h1>{titre}</h1>
        <p className="dash-soustitre">{sousTitre}</p>
      </div>
      <div className="dash-tete-actions">
        {majA && <span className="dash-maj">Mis à jour à {formaterHeure(majA)}</span>}
        <button type="button" className="btn-lien" onClick={onActualiser} disabled={enCours}>
          <RefreshCw size={14} className={enCours ? 'tourne' : undefined} aria-hidden="true" />
          {enCours ? 'Actualisation…' : 'Actualiser'}
        </button>
      </div>
    </header>
  );
}

/* ---------- Messages : erreur (avec solution), chargement, état vide ---------- */

export function AlerteErreur({ message, onReessayer }: { message: string; onReessayer: () => void }) {
  return (
    <div className="dash-alerte erreur" role="alert">
      <AlertCircle size={18} aria-hidden="true" />
      <span>
        {message} Vérifiez votre connexion, puis réessayez.
      </span>
      <button type="button" className="btn-lien" onClick={onReessayer}>
        Réessayer
      </button>
    </div>
  );
}

export function Chargement({ message = 'Chargement du tableau de bord…' }: { message?: string }) {
  return (
    <div className="dash-chargement" role="status">
      <span className="dash-spinner" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}

export function EtatVide({ message }: { message: string }) {
  return (
    <div className="dash-vide">
      <Inbox size={32} aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}

/* ---------- Indicateur cliquable ---------- */

interface CarteIndicateurProps {
  libelle: string;
  valeur: string;
  Icone: LucideIcon;
  vers: string;
  // Vrai quand l'indicateur attend une action de l'utilisateur (incitation)
  aTraiter?: boolean;
}

export function CarteIndicateur({ libelle, valeur, Icone, vers, aTraiter }: CarteIndicateurProps) {
  return (
    <Link to={vers} className="card kpi-cliquable">
      <div className="kpi-haut">
        <span className="kpi-icone">
          <Icone size={20} aria-hidden="true" />
        </span>
        {aTraiter && <span className="badge attente">À traiter</span>}
      </div>
      <div className="kpi-label">{libelle}</div>
      <div className="kpi-value">{valeur}</div>
      <div className="kpi-lien">
        Voir le détail <ArrowRight size={14} aria-hidden="true" />
      </div>
    </Link>
  );
}

/* ---------- Tableau des dernières commandes ---------- */

export interface LigneCommande {
  idCommande: string | number;
  dateCommande: string;
  quantiteTotale: number;
  statutCommande: string;
  statutPaiement: string;
  nomCoop?: string;
}

interface TableauCommandesProps {
  titre: string;
  messageVide: string;
  commandes: LigneCommande[];
  afficherCooperative?: boolean;
}

// Au-delà, l'utilisateur passe par « Toutes les commandes » : pas de long défilement
const NB_LIGNES_MAX = 5;

export function TableauCommandes({ titre, messageVide, commandes, afficherCooperative }: TableauCommandesProps) {
  const lignes = commandes.slice(0, NB_LIGNES_MAX);

  return (
    <section className="card" aria-labelledby="titre-dernieres-commandes">
      <div className="carte-entete">
        <h3 id="titre-dernieres-commandes">{titre}</h3>
        <Link to="/commandes" className="btn-lien">
          Toutes les commandes <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </div>

      {lignes.length === 0 && <EtatVide message={messageVide} />}

      {lignes.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <caption className="sr-only">{titre}</caption>
            <thead>
              <tr>
                <th scope="col">Date</th>
                {afficherCooperative && <th scope="col">Coopérative</th>}
                <th scope="col" className="col-num">Quantité</th>
                <th scope="col">Statut</th>
                <th scope="col">Paiement</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {lignes.map((c) => {
                const paiement = infosPaiement(c.statutPaiement);
                return (
                  <tr key={c.idCommande}>
                    <td>{formaterDate(c.dateCommande)}</td>
                    {afficherCooperative && <td className="col-fort">{c.nomCoop}</td>}
                    <td className="col-num">{formaterKg(c.quantiteTotale)}</td>
                    <td>
                      <span className={`badge ${CLASSES_STATUT[c.statutCommande] ?? 'attente'}`}>
                        {LIBELLES_STATUT[c.statutCommande] ?? c.statutCommande}
                      </span>
                    </td>
                    <td>
                      <span className={`badge ${paiement.classe}`}>{paiement.libelle}</span>
                    </td>
                    <td>
                      <Link
                        to={`/commandes/${c.idCommande}`}
                        className="btn-lien"
                        aria-label={`Détail de la commande du ${formaterDate(c.dateCommande)}${c.nomCoop ? ` de ${c.nomCoop}` : ''}`}
                      >
                        Détail
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}