import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Inbox, Pencil, Plus, RotateCcw, UserX, Users } from 'lucide-react';
import AppLayout from '../../components/AppLayout';
import Alerte from '../../components/Alerte';
import { getMembres, desactiverMembre } from '../../services/membre.service';
import type { Membre } from '../../services/membre.service';
import { contient } from '../../utils/filtres';
import '../../styles/dashboard.css';
import '../CoopViews/cooperative.css';
import './membre.css';

const DUREE_MESSAGE_MS = 5000;

export default function ListeMembres() {
  const navigate = useNavigate();
  const location = useLocation();

  const [membres, setMembres] = useState<Membre[]>([]);
  const [texte, setTexte] = useState('');
  const [filtreCommune, setFiltreCommune] = useState('');
  const [filtreStatut, setFiltreStatut] = useState<'' | 'actif' | 'inactif'>('');
  const [erreur, setErreur] = useState('');
  const [message, setMessage] = useState('');
  const [chargement, setChargement] = useState(true);

  const charger = useCallback(() => {
    setChargement(true);
    getMembres()
      .then((liste) => {
        setMembres(liste);
        setErreur('');
      })
      .catch(() => setErreur('Les membres n’ont pas pu être chargés. Vérifiez votre connexion, puis réessayez.'))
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

  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(''), DUREE_MESSAGE_MS);
    return () => clearTimeout(t);
  }, [message]);

  // Liste des communes présentes, pour le filtre
  const communes = useMemo(
    () =>
      [...new Set(membres.map((m) => m.communeMembre).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b, 'fr')
      ),
    [membres]
  );

  const affiches = useMemo(
    () =>
      membres.filter(
        (m) =>
          (!filtreCommune || m.communeMembre === filtreCommune) &&
          (filtreStatut === '' ||
            (filtreStatut === 'actif' ? m.actifMembre === 'Oui' : m.actifMembre !== 'Oui')) &&
          contient(texte, [
            m.idMembre,
            m.nomMembre,
            m.prenomMembre,
            m.telephoneMembre,
            m.districtMembre,
            m.communeMembre,
            m.fokotanyMembre,
            m.nomCoop,
          ])
      ),
    [membres, filtreCommune, filtreStatut, texte]
  );

  // Chiffres clés calculés sur la liste affichée
  const stats = useMemo(() => {
    const actifs = affiches.filter((m) => m.actifMembre === 'Oui').length;
    return {
      total: affiches.length,
      actifs,
      inactifs: affiches.length - actifs,
      cooperatives: new Set(affiches.map((m) => m.idCoop)).size,
    };
  }, [affiches]);

  const filtresActifs = texte !== '' || filtreCommune !== '' || filtreStatut !== '';

  function reinitialiser() {
    setTexte('');
    setFiltreCommune('');
    setFiltreStatut('');
  }

  async function desactiver(m: Membre) {
    const nomComplet = `${m.prenomMembre ?? ''} ${m.nomMembre ?? ''}`.trim();
    const confirme = window.confirm(
      `Désactiver ${nomComplet} ?\n\nLe membre ne pourra plus être choisi pour de nouvelles récoltes. Ses données sont conservées.`
    );
    if (!confirme) return;

    setErreur('');
    setMessage('');
    try {
      await desactiverMembre(m.idMembre);
      setMessage(`${nomComplet} a été désactivé.`);
      charger();
    } catch (err: any) {
      setErreur(err?.response?.data?.message ?? 'La désactivation a échoué. Réessayez.');
    }
  }

  // Bouton « + » à gauche du panier
  const boutonAjouter = (
    <Link
      to="/membres/ajouter"
      className="app-outil app-outil-action"
      aria-label="Ajouter un membre"
      title="Ajouter un membre"
    >
      <Plus size={20} aria-hidden="true" />
    </Link>
  );

  return (
    <AppLayout
      titre="Membres"
      recherche={{
        valeur: texte,
        onChange: setTexte,
        placeholder: 'Nom, téléphone ou lieu',
      }}
      actionEntete={boutonAjouter}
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
      <section className="app-stats" aria-label="Chiffres clés des membres">
        <div className="app-stat">
          <span className="app-stat-valeur app-stat-total">{stats.total}</span>
          <span className="app-stat-libelle">Membres</span>
        </div>
        <div className="app-stat">
          <span className="app-stat-valeur app-stat-inscrites">{stats.actifs}</span>
          <span className="app-stat-libelle">Actifs</span>
        </div>
        <div className="app-stat">
          <span className="app-stat-valeur app-stat-attente">{stats.inactifs}</span>
          <span className="app-stat-libelle">Inactifs</span>
        </div>
        <div className="app-stat">
          <span className="app-stat-valeur app-stat-membres">{stats.cooperatives}</span>
          <span className="app-stat-libelle">Coopératives</span>
        </div>
      </section>

      {/* Filtres */}
      <section className="card filtres-carte" aria-label="Filtres des membres">
        <div className="app-filtres membres-filtres">
          <div className="filtre">
            <label htmlFor="filtre-membre-commune" className="filtre-label">Commune</label>
            <select
              id="filtre-membre-commune"
              className="filtre-champ"
              value={filtreCommune}
              onChange={(e) => setFiltreCommune(e.target.value)}
            >
              <option value="">Toutes les communes</option>
              {communes.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="filtre">
            <label htmlFor="filtre-membre-statut" className="filtre-label">Statut</label>
            <select
              id="filtre-membre-statut"
              className="filtre-champ"
              value={filtreStatut}
              onChange={(e) => setFiltreStatut(e.target.value as '' | 'actif' | 'inactif')}
            >
              <option value="">Tous</option>
              <option value="actif">Actifs</option>
              <option value="inactif">Inactifs</option>
            </select>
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
      <section className="card" aria-labelledby="titre-liste-membres">
        <div className="carte-entete">
          <h2 id="titre-liste-membres" className="carte-titre">Liste des membres</h2>
          {!chargement && !erreur && (
            <span className="dash-compteur" role="status" aria-live="polite">
              {affiches.length} affiché{affiches.length > 1 ? 's' : ''}
            </span>
          )}
        </div>

        {chargement && (
          <div className="dash-chargement" role="status">
            <span className="dash-spinner" aria-hidden="true" />
            <span>Chargement des membres…</span>
          </div>
        )}

        {!chargement && !erreur && membres.length === 0 && (
          <div className="dash-vide">
            <Users size={32} aria-hidden="true" />
            <p>Aucun membre enregistré pour le moment. Ajoutez le premier membre avec le bouton +.</p>
          </div>
        )}

        {!chargement && membres.length > 0 && affiches.length === 0 && (
          <div className="dash-vide">
            <Inbox size={32} aria-hidden="true" />
            <p>Aucun membre ne correspond à ces critères. Essayez de réinitialiser les filtres.</p>
          </div>
        )}

        {!chargement && affiches.length > 0 && (
          <div className="table-wrap">
            <table className="table">
              <caption className="sr-only">Liste des membres, avec leurs actions</caption>
              <thead>
                <tr>
                  <th scope="col">Membre</th>
                  <th scope="col">Téléphone</th>
                  <th scope="col">District</th>
                  <th scope="col">Commune</th>
                  <th scope="col">Fokontany</th>
                  <th scope="col">Coopérative</th>
                  <th scope="col">Statut</th>
                  <th scope="col" className="stock-table-actions">Actions</th>
                </tr>
              </thead>
              <tbody>
                {affiches.map((m) => {
                  const nomComplet = `${m.prenomMembre ?? ''} ${m.nomMembre ?? ''}`.trim();
                  const actif = m.actifMembre === 'Oui';
                  return (
                    <tr key={m.idMembre} className={actif ? undefined : 'membre-inactif'}>
                      <td>
                        <span className="col-fort">{nomComplet}</span>
                        <small className="app-code">{m.idMembre}</small>
                      </td>

                      <td>{m.telephoneMembre ?? '—'}</td>

                      <td>{m.districtMembre}</td>

                      <td>{m.communeMembre}</td>

                      <td>{m.fokotanyMembre}</td>

                      <td>{m.nomCoop ?? '—'}</td>

                      <td>
                        <span className={`badge ${actif ? 'livree' : 'attente'}`}>
                          {actif ? 'Actif' : 'Inactif'}
                        </span>
                      </td>

                      <td className="stock-table-actions">
                        <div className="actions-ligne">
                          <Link
                            to={`/membres/${m.idMembre}/modifier`}
                            className="action-icone action-modifier"
                            aria-label={`Modifier ${nomComplet}`}
                            title="Modifier"
                          >
                            <Pencil size={16} aria-hidden="true" />
                          </Link>

                          {actif && (
                            <button
                              type="button"
                              className="action-icone action-icone-danger"
                              onClick={() => desactiver(m)}
                              aria-label={`Désactiver ${nomComplet}`}
                              title="Désactiver"
                            >
                              <UserX size={16} aria-hidden="true" />
                            </button>
                          )}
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