import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, Inbox, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import AppLayout from '../../components/AppLayout';
import { getRecoltes, supprimerRecolte } from '../../services/recolte.service';
import type { Recolte } from '../../services/recolte.service';
import { contient, dansPeriode } from '../../utils/filtres';
import '../../styles/dashboard.css';
import '../CoopViews/cooperative.css';
import './recolte.css';

const DUREE_MESSAGE_MS = 5000;

// "2026-11-18" devient "18/11/2026"
function formaterDate(iso: string): string {
  const [annee, mois, jour] = iso.slice(0, 10).split('-');
  return `${jour}/${mois}/${annee}`;
}

// 1500 devient "1 500 kg"
function formaterKg(n: number): string {
  return `${Number(n).toLocaleString('fr-FR')} kg`;
}

export default function ListeRecoltes() {
  const navigate = useNavigate();
  const location = useLocation();

  const [recoltes, setRecoltes] = useState<Recolte[]>([]);
  const [texte, setTexte] = useState('');
  const [du, setDu] = useState('');
  const [au, setAu] = useState('');
  const [erreur, setErreur] = useState('');
  const [message, setMessage] = useState('');
  const [chargement, setChargement] = useState(true);

  const charger = useCallback(() => {
    setChargement(true);
    getRecoltes()
      .then((liste) => {
        setRecoltes(liste);
        setErreur('');
      })
      .catch(() =>
        setErreur('Les récoltes n’ont pas pu être chargées. Vérifiez votre connexion, puis réessayez.')
      )
      .finally(() => setChargement(false));
  }, []);

  useEffect(() => {
    charger();
  }, [charger]);

  // Message reçu après un ajout ou une modification : affiché une fois, puis retiré de l'historique
  useEffect(() => {
    const etat = location.state as { message?: string } | null;
    if (etat?.message) {
      setMessage(etat.message);
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.state, location.pathname, navigate]);

  // Le message disparaît après un délai
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(''), DUREE_MESSAGE_MS);
    return () => clearTimeout(t);
  }, [message]);

  const affichees = useMemo(
    () =>
      recoltes.filter(
        (r) =>
          contient(texte, [
            r.nomProduit,
            r.nomMembre,
            r.prenomMembre,
            r.districtMembre,
            r.communeMembre,
            r.fokotanyMembre,
          ]) && dansPeriode(r.dateRecolte, du, au)
      ),
    [recoltes, texte, du, au]
  );

  // Chiffres clés calculés sur la liste affichée
  const stats = useMemo(() => {
    const declare = affichees.reduce((somme, r) => somme + Number(r.quantiteDeclaree), 0);
    const restant = affichees.reduce((somme, r) => somme + Number(r.quantiteRestante), 0);
    return {
      declare,
      restant,
      commande: declare - restant,
    };
  }, [affichees]);

  const filtresActifs = texte !== '' || du !== '' || au !== '';

  function reinitialiser() {
    setTexte('');
    setDu('');
    setAu('');
  }

  async function supprimer(r: Recolte) {
    const nomComplet = `${r.prenomMembre ?? ''} ${r.nomMembre ?? ''}`.trim();
    const confirme = window.confirm(
      `Supprimer la récolte de ${nomComplet} (${r.nomProduit}) ?\n\nCette action est définitive.`
    );
    if (!confirme) return;

    setErreur('');
    setMessage('');
    try {
      await supprimerRecolte(r.idRecolte);
      setMessage(`La récolte de ${nomComplet} a été supprimée.`);
      charger();
    } catch (err: any) {
      setErreur(err?.response?.data?.message ?? 'La suppression a échoué. Réessayez.');
    }
  }

  // Bouton « + » à gauche du panier
  const boutonAjouter = (
    <Link
      to="/recoltes/ajouter"
      className="app-outil app-outil-action"
      aria-label="Déclarer une récolte"
      title="Déclarer une récolte"
    >
      <Plus size={20} aria-hidden="true" />
    </Link>
  );

  return (
    <AppLayout
      titre="Récoltes"
      recherche={{
        valeur: texte,
        onChange: setTexte,
        placeholder: 'Rechercher par produit, membre ou lieu',
      }}
      actionEntete={boutonAjouter}
    >
      {erreur && (
        <div className="dash-alerte erreur" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <span className="dash-alerte-texte">{erreur}</span>
          <button type="button" className="btn-lien" onClick={charger}>
            Réessayer
          </button>
        </div>
      )}

      {message && (
        <div className="dash-alerte succes" role="status">
          <span className="dash-alerte-texte">{message}</span>
        </div>
      )}

      {/* Chiffres clés */}
      <section className="app-stats" aria-label="Chiffres clés des récoltes">
        <div className="app-stat">
          <span className="app-stat-valeur app-stat-total">{affichees.length}</span>
          <span className="app-stat-libelle">Récoltes</span>
        </div>
        <div className="app-stat">
          <span className="app-stat-valeur app-stat-inscrites">{formaterKg(stats.declare)}</span>
          <span className="app-stat-libelle">Déclarées</span>
        </div>
        <div className="app-stat">
          <span className="app-stat-valeur app-stat-membres">{formaterKg(stats.restant)}</span>
          <span className="app-stat-libelle">Disponibles</span>
        </div>
        <div className="app-stat">
          <span className="app-stat-valeur app-stat-attente">{formaterKg(stats.commande)}</span>
          <span className="app-stat-libelle">Déjà commandées</span>
        </div>
      </section>

      {/* Filtres : dates */}
      <section className="card filtres-carte" aria-label="Filtres des récoltes">
        <div className="app-filtres recolte-filtres">
          <div className="filtre">
            <label htmlFor="recolte-du" className="filtre-label">Récoltées du</label>
            <input
              id="recolte-du"
              type="date"
              className="filtre-champ"
              value={du}
              onChange={(e) => setDu(e.target.value)}
            />
          </div>

          <div className="filtre">
            <label htmlFor="recolte-au" className="filtre-label">au</label>
            <input
              id="recolte-au"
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
      <section className="card" aria-labelledby="titre-liste-recoltes">
        <div className="carte-entete">
          <h2 id="titre-liste-recoltes" className="carte-titre">Liste des récoltes</h2>
          {!chargement && !erreur && (
            <span className="dash-compteur" role="status" aria-live="polite">
              {affichees.length} affichée{affichees.length > 1 ? 's' : ''}
            </span>
          )}
        </div>

        {chargement && (
          <div className="dash-chargement" role="status">
            <span className="dash-spinner" aria-hidden="true" />
            <span>Chargement des récoltes…</span>
          </div>
        )}

        {!chargement && !erreur && recoltes.length === 0 && (
          <div className="dash-vide">
            <Inbox size={32} aria-hidden="true" />
            <p>Aucune récolte enregistrée. Déclarez la première récolte avec le bouton +.</p>
          </div>
        )}

        {!chargement && recoltes.length > 0 && affichees.length === 0 && (
          <div className="dash-vide">
            <Inbox size={32} aria-hidden="true" />
            <p>
              Aucune récolte ne correspond à ces critères. Essayez de réinitialiser les filtres.
            </p>
          </div>
        )}

        {!chargement && affichees.length > 0 && (
          <div className="table-wrap">
            <table className="table">
              <caption className="sr-only">Liste des récoltes, avec leurs actions</caption>
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Produit</th>
                  <th scope="col">Membre</th>
                  <th scope="col">District</th>
                  <th scope="col">Commune</th>
                  <th scope="col">Fokontany</th>
                  <th scope="col" className="col-num">Déclarée</th>
                  <th scope="col" className="col-num">Disponible</th>
                  <th scope="col" className="col-actions">Actions</th>
                </tr>
              </thead>
              <tbody>
                {affichees.map((r) => {
                  const nomComplet = `${r.prenomMembre ?? ''} ${r.nomMembre ?? ''}`.trim();
                  const commande = Number(r.quantiteDeclaree) - Number(r.quantiteRestante);
                  return (
                    <tr key={r.idRecolte}>
                      <td>
                        <time dateTime={r.dateRecolte.slice(0, 10)}>{formaterDate(r.dateRecolte)}</time>
                      </td>

                      <td className="col-fort">{r.nomProduit}</td>

                      <td>{nomComplet}</td>

                      <td>{r.districtMembre}</td>

                      <td>{r.communeMembre}</td>

                      <td>{r.fokotanyMembre}</td>

                      <td className="col-num">{formaterKg(r.quantiteDeclaree)}</td>

                      <td className="col-num">
                        {formaterKg(r.quantiteRestante)}
                        {commande > 0 && (
                          <small className="app-code">{formaterKg(commande)} commandés</small>
                        )}
                      </td>

                      <td className="col-actions">
                        <div className="actions-ligne">
                          <Link
                            to={`/recoltes/${r.idRecolte}/modifier`}
                            className="action-icone action-modifier"
                            aria-label={`Modifier la récolte de ${nomComplet}`}
                            title="Modifier"
                          >
                            <Pencil size={16} aria-hidden="true" />
                          </Link>

                          <button
                            type="button"
                            className="action-icone action-icone-danger"
                            onClick={() => supprimer(r)}
                            aria-label={`Supprimer la récolte de ${nomComplet}`}
                            title="Supprimer"
                          >
                            <Trash2 size={16} aria-hidden="true" />
                          </button>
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