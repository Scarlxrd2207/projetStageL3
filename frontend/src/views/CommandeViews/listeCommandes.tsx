import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Download, Eye, Inbox, RotateCcw, ShoppingCart } from 'lucide-react';
import AppLayout from '../../components/AppLayout';
import Alerte from '../../components/Alerte';
import { getCommandes } from '../../services/commande.service';
import type { Commande, StatutCommande } from '../../services/commande.service';
import { lireSession } from '../../utils/session';
import { useMaj } from '../../hooks/useTempsReel';
import { contient, dansPeriode } from '../../utils/filtres';
import { formaterAr } from '../../utils/format';
import { exporterExcel } from '../../utils/exportExcel';
import type { Colonne } from '../../utils/exportExcel';
import '../../styles/dashboard.css';
import '../CoopViews/cooperative.css';
import './commande.css';

const DUREE_MESSAGE_MS = 5000;

const STATUTS: StatutCommande[] = ['EN_ATTENTE', 'EN_COURS_LIVRAISON', 'LIVREE', 'REFUSEE', 'ANNULEE'];

const LIBELLES: Record<StatutCommande, string> = {
  EN_ATTENTE: 'En attente',
  EN_COURS_LIVRAISON: 'En cours de livraison',
  LIVREE: 'Livrée',
  REFUSEE: 'Refusée',
  ANNULEE: 'Annulée',
};

const CLASSES: Record<StatutCommande, string> = {
  EN_ATTENTE: 'attente',
  EN_COURS_LIVRAISON: 'cours',
  LIVREE: 'livree',
  REFUSEE: 'refusee',
  ANNULEE: 'refusee',
};

// Colonnes du fichier Excel, dans l'ordre du tableau
const COLONNES_EXPORT: Colonne<Commande>[] = [
  { entete: 'Référence', valeur: (c) => c.idCommande },
  { entete: 'Date', valeur: (c) => c.dateCommande?.slice(0, 10) ?? '' },
  { entete: 'Coopérative', valeur: (c) => c.nomCoop },
  { entete: 'Lignes', valeur: (c) => Number(c.nbLignes) },
  { entete: 'Quantité (kg)', valeur: (c) => Number(c.quantiteTotale) },
  { entete: 'Montant (Ar)', valeur: (c) => Number(c.montantTotal) },
  { entete: 'Statut', valeur: (c) => LIBELLES[c.statutCommande] },
  { entete: 'Paiement', valeur: (c) => libellePaiement(c) },
];

// "2026-11-18" devient "18/11/2026"
function formaterDate(iso: string | null): string {
  if (!iso) return '—';
  const [annee, mois, jour] = iso.slice(0, 10).split('-');
  return `${jour}/${mois}/${annee}`;
}

// 1500 devient "1 500 kg"
function formaterKg(n: number): string {
  return `${Number(n).toLocaleString('fr-FR')} kg`;
}

// Non payé, puis payé à confirmer, puis payé et confirmé
function libellePaiement(c: Commande): string {
  if (c.statutPaiement !== 'PAYE') return 'Non payé';
  return c.dateConfirmationPaiement ? 'Payé et confirmé' : 'Payé, à confirmer';
}

export default function ListeCommandes() {
  const navigate = useNavigate();
  const location = useLocation();
  const estPresident = lireSession()?.role === 'PRESIDENT';

  const [commandes, setCommandes] = useState<Commande[]>([]);
  const [texte, setTexte] = useState('');
  const [statutFiltre, setStatutFiltre] = useState<'' | StatutCommande>('');
  const [du, setDu] = useState('');
  const [au, setAu] = useState('');
  const [erreur, setErreur] = useState('');
  const [message, setMessage] = useState('');
  const [chargement, setChargement] = useState(true);

  const charger = useCallback(() => {
    getCommandes()
      .then((liste) => {
        setCommandes(liste);
        setErreur('');
      })
      .catch(() =>
        setErreur('Les commandes n’ont pas pu être chargées. Vérifiez votre connexion, puis réessayez.')
      )
      .finally(() => setChargement(false));
  }, []);

  useEffect(() => {
    charger();
  }, [charger]);

  // Rafraîchissement dès qu'une commande, un paiement ou une livraison change
  useMaj(charger);

  // Message reçu après une action (acceptation, refus, annulation) : affiché une fois
  useEffect(() => {
    const etat = location.state as { message?: string } | null;
    if (etat?.message) {
      setMessage(etat.message);
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.state, location.pathname, navigate]);

  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(''), DUREE_MESSAGE_MS);
    return () => clearTimeout(t);
  }, [message]);

  const affichees = useMemo(
    () =>
      commandes.filter(
        (c) =>
          (!statutFiltre || c.statutCommande === statutFiltre) &&
          contient(texte, [
            c.idCommande,
            c.nomCoop,
            c.emailResponsable,
            LIBELLES[c.statutCommande],
            libellePaiement(c),
          ]) &&
          dansPeriode(c.dateCommande, du, au)
      ),
    [commandes, statutFiltre, texte, du, au]
  );

  // Chiffres clés calculés sur la liste affichée
  const stats = useMemo(() => {
    const compte = (statut: StatutCommande) =>
      affichees.filter((c) => c.statutCommande === statut).length;
    return {
      total: affichees.length,
      attente: compte('EN_ATTENTE'),
      cours: compte('EN_COURS_LIVRAISON'),
      livrees: compte('LIVREE'),
      refusees: compte('REFUSEE'),
      annulees: compte('ANNULEE'),
      montant: affichees.reduce((somme, c) => somme + Number(c.montantTotal), 0),
    };
  }, [affichees]);

  const filtresActifs = statutFiltre !== '' || texte !== '' || du !== '' || au !== '';

  function reinitialiser() {
    setStatutFiltre('');
    setTexte('');
    setDu('');
    setAu('');
  }

  // Exporte la liste affichée, donc filtrée
  function exporter() {
    exporterExcel(affichees, COLONNES_EXPORT, 'Commandes', 'commandes-soam');
  }

  return (
    <AppLayout
      titre={estPresident ? 'Commandes reçues' : 'Commandes'}
      recherche={{
        valeur: texte,
        onChange: setTexte,
        placeholder: 'Référence, coopérative ou statut',
      }}
    >
      {erreur && (
        <Alerte type="erreur">
          {erreur}{' '}
          <button type="button" className="btn-lien" onClick={charger}>
            Réessayer
          </button>
        </Alerte>
      )}

      {message && <Alerte type="succes">{message}</Alerte>}

      {/* Chiffres clés */}
      <section className="app-stats" aria-label="Chiffres clés des commandes">
        <div className="app-stat">
          <span className="app-stat-valeur app-stat-total">{stats.total}</span>
          <span className="app-stat-libelle">Commandes</span>
        </div>
        <div className="app-stat">
          <span className="app-stat-valeur app-stat-attente">{stats.attente}</span>
          <span className="app-stat-libelle">En attente</span>
        </div>
        <div className="app-stat">
          <span className="app-stat-valeur app-stat-cours">{stats.cours}</span>
          <span className="app-stat-libelle">En cours de livraison</span>
        </div>
        <div className="app-stat">
          <span className="app-stat-valeur app-stat-livree">{stats.livrees}</span>
          <span className="app-stat-libelle">Livrées</span>
        </div>
        <div className="app-stat">
          <span className="app-stat-valeur app-stat-refusee">{stats.refusees}</span>
          <span className="app-stat-libelle">Refusées</span>
        </div>
        <div className="app-stat">
          <span className="app-stat-valeur app-stat-refusee">{stats.annulees}</span>
          <span className="app-stat-libelle">Annulées</span>
        </div>
        <div className="app-stat">
          <span className="app-stat-valeur app-stat-membres">{formaterAr(stats.montant)}</span>
          <span className="app-stat-libelle">Montant total</span>
        </div>
      </section>

      {/* Filtres */}
      <section className="card filtres-carte" aria-label="Filtres des commandes">
        <div className="app-filtres commandes-filtres">
          <div className="filtre">
            <label htmlFor="filtre-statut" className="filtre-label">Statut</label>
            <select
              id="filtre-statut"
              className="filtre-champ"
              value={statutFiltre}
              onChange={(e) => setStatutFiltre(e.target.value as '' | StatutCommande)}
            >
              <option value="">Tous les statuts</option>
              {STATUTS.map((s) => (
                <option key={s} value={s}>
                  {LIBELLES[s]}
                </option>
              ))}
            </select>
          </div>

          <div className="filtre">
            <label htmlFor="filtre-commande-du" className="filtre-label">Commandées du</label>
            <input
              id="filtre-commande-du"
              type="date"
              className="filtre-champ"
              value={du}
              onChange={(e) => setDu(e.target.value)}
            />
          </div>

          <div className="filtre">
            <label htmlFor="filtre-commande-au" className="filtre-label">au</label>
            <input
              id="filtre-commande-au"
              type="date"
              className="filtre-champ"
              value={au}
              onChange={(e) => setAu(e.target.value)}
            />
          </div>

          <div className="filtre">
            <span className="filtre-label filtre-label-vide" aria-hidden="true">Action</span>
            <button
              type="button"
              className="btn-lien filtre-champ filtre-bouton"
              onClick={reinitialiser}
              disabled={!filtresActifs}
            >
              <RotateCcw size={14} aria-hidden="true" />
              Réinitialiser
            </button>
          </div>
        </div>
      </section>

      {/* Liste */}
      <section className="card" aria-labelledby="titre-liste-commandes">
        <div className="carte-entete">
          <h2 id="titre-liste-commandes" className="carte-titre">Liste des commandes</h2>
          <div className="flex items-center gap-3">
            {!chargement && !erreur && commandes.length > 0 && (
              <span className="dash-compteur" role="status" aria-live="polite">
                {affichees.length} affichée{affichees.length > 1 ? 's' : ''}
              </span>
            )}
            {!chargement && affichees.length > 0 && (
              <button
                type="button"
                className="btn-secondaire"
                onClick={exporter}
                title="Télécharger la liste affichée au format Excel"
              >
                <Download size={16} aria-hidden="true" />
                Exporter en Excel
              </button>
            )}
          </div>
        </div>

        {chargement && (
          <div className="dash-chargement" role="status">
            <span className="dash-spinner" aria-hidden="true" />
            <span>Chargement des commandes…</span>
          </div>
        )}

        {!chargement && !erreur && commandes.length === 0 && (
          <div className="dash-vide">
            <ShoppingCart size={32} aria-hidden="true" />
            <p>
              {estPresident
                ? 'Aucune commande reçue pour le moment. Les commandes adressées à votre coopérative apparaîtront ici.'
                : 'Aucune commande pour le moment. Choisissez du stock pour passer une commande.'}
            </p>
            {!estPresident && (
              <Link to="/stock" className="btn-primary">
                Aller au stock
              </Link>
            )}
          </div>
        )}

        {!chargement && commandes.length > 0 && affichees.length === 0 && (
          <div className="dash-vide">
            <Inbox size={32} aria-hidden="true" />
            <p>Aucune commande ne correspond à ces critères. Essayez de réinitialiser les filtres.</p>
          </div>
        )}

        {!chargement && affichees.length > 0 && (
          <div className="table-wrap">
            <table className="table">
              <caption className="sr-only">Liste des commandes, avec leur statut, leur paiement et leurs actions</caption>
              <thead>
                <tr>
                  <th scope="col">Référence</th>
                  <th scope="col">Date</th>
                  {!estPresident && <th scope="col">Coopérative</th>}
                  <th scope="col" className="col-num">Lignes</th>
                  <th scope="col" className="col-num">Quantité</th>
                  <th scope="col" className="col-num">Montant</th>
                  <th scope="col">Statut</th>
                  <th scope="col">Paiement</th>
                  <th scope="col" className="col-actions">Actions</th>
                </tr>
              </thead>
              <tbody>
                {affichees.map((c) => {
                  const estime = c.statutCommande === 'EN_ATTENTE';
                  const confirme = Boolean(c.dateConfirmationPaiement);
                  return (
                    <tr key={c.idCommande}>
                      <td className="col-fort">{c.idCommande}</td>

                      <td>
                        <time dateTime={c.dateCommande?.slice(0, 10) ?? undefined}>
                          {formaterDate(c.dateCommande)}
                        </time>
                      </td>

                      {!estPresident && <td className="col-fort">{c.nomCoop}</td>}

                      <td className="col-num">{c.nbLignes}</td>
                      <td className="col-num">{formaterKg(c.quantiteTotale)}</td>

                      <td className="col-num">
                        <strong>{formaterAr(c.montantTotal)}</strong>
                        {estime && (
                          <small className="commande-estime" title="Le montant sera confirmé à l’acceptation">
                            Estimé
                          </small>
                        )}
                      </td>

                      <td>
                        <span className={`badge ${CLASSES[c.statutCommande]}`}>
                          {LIBELLES[c.statutCommande]}
                        </span>
                      </td>

                      <td>
                        <span className={`badge ${confirme ? 'livree' : 'attente'}`}>
                          {libellePaiement(c)}
                        </span>
                      </td>

                      <td className="col-actions">
                        <div className="actions-ligne">
                          <Link
                            to={`/commandes/${c.idCommande}`}
                            className="action-icone"
                            aria-label={`Voir le détail de la commande ${c.idCommande}`}
                            title="Détail"
                          >
                            <Eye size={16} aria-hidden="true" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </AppLayout>
  );
}