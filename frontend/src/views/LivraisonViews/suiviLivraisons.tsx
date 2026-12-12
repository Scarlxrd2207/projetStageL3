import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { CheckCircle2, Inbox, RotateCcw, Truck } from 'lucide-react';
import AppLayout from '../../components/AppLayout';
import Alerte from '../../components/Alerte';
import { getLivraisons, confirmerLivraison } from '../../services/livraison.service';
import type { Livraison } from '../../services/livraison.service';
import { lireSession } from '../../utils/session';
import { useMaj } from '../../hooks/useTempsReel';
import { contient, dansPeriode } from '../../utils/filtres';
import '../../styles/dashboard.css';
import '../CoopViews/cooperative.css';
import './Livraison.css';

const DUREE_MESSAGE_MS = 5000;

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

// Non payé, puis payé à confirmer, puis payé confirmé
function libellePaiement(l: Livraison): string {
  if (l.statutPaiement !== 'PAYE') return 'Non payé';
  return l.dateConfirmationPaiement ? 'Payé et confirmé' : 'Payé, à confirmer';
}

export default function SuiviLivraisons() {
  const navigate = useNavigate();
  const location = useLocation();
  const session = lireSession();
  const estResponsable = session?.role === 'RESPONSABLE';

  const [livraisons, setLivraisons] = useState<Livraison[]>([]);
  const [filtre, setFiltre] = useState('');
  const [texte, setTexte] = useState('');
  const [du, setDu] = useState('');
  const [au, setAu] = useState('');
  const [erreur, setErreur] = useState('');
  const [message, setMessage] = useState('');
  const [chargement, setChargement] = useState(true);
  const [enConfirmation, setEnConfirmation] = useState<string | null>(null);

  const charger = useCallback(() => {
    const idUser = lireSession()?.idUser ?? '';
    setChargement(true);
    getLivraisons(idUser, filtre || undefined)
      .then((liste) => {
        setLivraisons(liste);
        setErreur('');
      })
      .catch((err: any) =>
        setErreur(err?.response?.data?.message ?? 'Les livraisons n’ont pas pu être chargées. Réessayez.')
      )
      .finally(() => setChargement(false));
  }, [filtre]);

  useEffect(() => {
    charger();
  }, [charger]);

  // Les livraisons sont rafraîchies dès qu'une commande, un paiement ou une livraison change
  useMaj(charger);

  // Message reçu d'une autre page : affiché une fois, puis retiré de l'historique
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
      livraisons.filter(
        (l) =>
          contient(texte, [
            l.idCommande,
            l.nomCoop,
            l.statutCommande === 'LIVREE' ? 'livrée' : 'en cours',
            libellePaiement(l),
          ]) && dansPeriode(l.dateAcceptation, du, au)
      ),
    [livraisons, texte, du, au]
  );

  // Chiffres clés calculés sur la liste affichée
  const resume = useMemo(() => {
    const livrees = affichees.filter((l) => l.statutCommande === 'LIVREE').length;
    return {
      total: affichees.length,
      enCours: affichees.length - livrees,
      livrees,
      quantite: affichees.reduce((somme, l) => somme + Number(l.quantiteLivree), 0),
    };
  }, [affichees]);

  const filtresActifs = filtre !== '' || texte !== '' || du !== '' || au !== '';

  function reinitialiser() {
    setFiltre('');
    setTexte('');
    setDu('');
    setAu('');
  }

  async function confirmer(l: Livraison) {
    const idUser = lireSession()?.idUser ?? '';
    const confirme = window.confirm(
      `Confirmer la réception de la commande de ${l.nomCoop} (${formaterKg(l.quantiteLivree)}) ?`
    );
    if (!confirme) return;

    setErreur('');
    setMessage('');
    setEnConfirmation(l.idCommande);
    try {
      await confirmerLivraison(l.idCommande, idUser);
      setMessage(`La réception de la commande de ${l.nomCoop} a été confirmée.`);
      charger();
    } catch (err: any) {
      setErreur(err?.response?.data?.message ?? 'La confirmation a échoué. Réessayez.');
    } finally {
      setEnConfirmation(null);
    }
  }

  return (
    <AppLayout
      titre={estResponsable ? 'Livraisons' : 'Livraisons de ma coopérative'}
      recherche={{
        valeur: texte,
        onChange: setTexte,
        placeholder: 'Référence, coopérative ou paiement',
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
      <section className="app-stats" aria-label="Résumé des livraisons">
        <div className="app-stat">
          <span className="app-stat-valeur app-stat-total">{resume.total}</span>
          <span className="app-stat-libelle">Livraisons</span>
        </div>
        <div className="app-stat">
          <span className="app-stat-valeur app-stat-attente">{resume.enCours}</span>
          <span className="app-stat-libelle">En cours</span>
        </div>
        <div className="app-stat">
          <span className="app-stat-valeur app-stat-livree">{resume.livrees}</span>
          <span className="app-stat-libelle">Livrées</span>
        </div>
        <div className="app-stat">
          <span className="app-stat-valeur app-stat-membres">{formaterKg(resume.quantite)}</span>
          <span className="app-stat-libelle">Quantité livrée</span>
        </div>
      </section>

      {/* Filtres */}
      <section className="card filtres-carte" aria-label="Filtres des livraisons">
        <div className="app-filtres livraisons-filtres">
          <div className="filtre">
            <label htmlFor="filtre-livraison-statut" className="filtre-label">Statut</label>
            <select
              id="filtre-livraison-statut"
              className="filtre-champ"
              value={filtre}
              onChange={(e) => setFiltre(e.target.value)}
            >
              <option value="">Toutes</option>
              <option value="EN_COURS_LIVRAISON">En cours de livraison</option>
              <option value="LIVREE">Livrées</option>
            </select>
          </div>

          <div className="filtre">
            <label htmlFor="filtre-livraison-du" className="filtre-label">Acceptées du</label>
            <input
              id="filtre-livraison-du"
              type="date"
              className="filtre-champ"
              value={du}
              onChange={(e) => setDu(e.target.value)}
            />
          </div>

          <div className="filtre">
            <label htmlFor="filtre-livraison-au" className="filtre-label">au</label>
            <input
              id="filtre-livraison-au"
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
      <section className="card" aria-labelledby="titre-liste-livraisons">
        <div className="carte-entete">
          <h2 id="titre-liste-livraisons" className="carte-titre">Liste des livraisons</h2>
          {!chargement && !erreur && (
            <span className="dash-compteur" role="status" aria-live="polite">
              {affichees.length} affichée{affichees.length > 1 ? 's' : ''}
            </span>
          )}
        </div>

        {chargement && (
          <div className="dash-chargement" role="status">
            <span className="dash-spinner" aria-hidden="true" />
            <span>Chargement des livraisons…</span>
          </div>
        )}

        {!chargement && !erreur && livraisons.length === 0 && (
          <div className="dash-vide">
            <Truck size={32} aria-hidden="true" />
            <p>
              Aucune livraison pour le moment. Les livraisons apparaîtront ici dès qu’une commande sera acceptée.
            </p>
            <Link to="/commandes" className="btn-primary">
              Voir les commandes
            </Link>
          </div>
        )}

        {!chargement && livraisons.length > 0 && affichees.length === 0 && (
          <div className="dash-vide">
            <Inbox size={32} aria-hidden="true" />
            <p>Aucune livraison ne correspond à ces critères. Essayez de réinitialiser les filtres.</p>
          </div>
        )}

        {!chargement && affichees.length > 0 && (
          <div className="table-wrap">
            <table className="table">
              <caption className="sr-only">Liste des livraisons, avec leur statut et les actions possibles</caption>
              <thead>
                <tr>
                  <th scope="col">Acceptée le</th>
                  {estResponsable && <th scope="col">Coopérative</th>}
                  <th scope="col" className="col-num">Lignes</th>
                  <th scope="col" className="col-num">Quantité livrée</th>
                  <th scope="col">Statut</th>
                  <th scope="col">Livrée le</th>
                  <th scope="col">Paiement</th>
                  {estResponsable && <th scope="col" className="col-actions">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {affichees.map((l) => {
                  const livree = l.statutCommande === 'LIVREE';
                  const confirmeParPresident = Boolean(l.dateConfirmationPaiement);
                  const payee = l.statutPaiement === 'PAYE';
                  const enAttenteConfirmation = enConfirmation === l.idCommande;
                  return (
                    <tr key={l.idCommande}>
                      <td>
                        <time dateTime={l.dateAcceptation?.slice(0, 10) ?? undefined}>
                          {formaterDate(l.dateAcceptation)}
                        </time>
                      </td>

                      {estResponsable && <td className="col-fort">{l.nomCoop}</td>}

                      <td className="col-num">{l.nbLignes}</td>
                      <td className="col-num">{formaterKg(l.quantiteLivree)}</td>

                      <td>
                        <span className={`badge ${livree ? 'livree' : 'cours'}`}>
                          {livree ? 'Livrée' : 'En cours'}
                        </span>
                      </td>

                      <td>
                        <time dateTime={l.dateLivraison?.slice(0, 10) ?? undefined}>
                          {formaterDate(l.dateLivraison)}
                        </time>
                      </td>

                      <td>
                        <span className={`badge ${payee && confirmeParPresident ? 'livree' : 'attente'}`}>
                          {libellePaiement(l)}
                        </span>
                      </td>

                      {estResponsable && (
                        <td className="col-actions">
                          <div className="actions-ligne">
                            {!livree ? (
                              <button
                                type="button"
                                className="btn-confirmer"
                                disabled={enAttenteConfirmation}
                                onClick={() => confirmer(l)}
                                aria-label={`Confirmer la réception de la commande de ${l.nomCoop}`}
                              >
                                <CheckCircle2 size={15} aria-hidden="true" />
                                <span>{enAttenteConfirmation ? 'Confirmation…' : 'Confirmer la réception'}</span>
                              </button>
                            ) : (
                              <span className="livraison-terminee">Terminée</span>
                            )}
                          </div>
                        </td>
                      )}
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