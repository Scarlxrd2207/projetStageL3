import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, Inbox, Pencil, Plus, RotateCcw, Trash2, UserPlus } from 'lucide-react';
import AppLayout from '../../components/AppLayout';
import ChampRecherche from '../../components/ChampRecherche';
import { getCooperativesFiltrees, supprimerCooperative } from '../../services/cooperative.service';
import type { Cooperative, Filtres } from '../../services/cooperative.service';
import { NOMS_DISTRICTS, TOUTES_LES_COMMUNES, communesDe } from '../../utils/localites';
import { contient, dansPeriode } from '../../utils/filtres';
import '../../styles/dashboard.css';
import './cooperative.css';

const DUREE_MESSAGE_MS = 5000;

// "2026-11-18" devient "18/11/2026"
function formaterDate(iso: string): string {
  const [annee, mois, jour] = iso.slice(0, 10).split('-');
  return `${jour}/${mois}/${annee}`;
}

export default function ListeCoop() {
  const location = useLocation();
  const navigate = useNavigate();

  const [toutes, setToutes] = useState<Cooperative[]>([]);
  const [cooperatives, setCooperatives] = useState<Cooperative[]>([]);
  const [filtres, setFiltres] = useState<Filtres>({});
  const [texte, setTexte] = useState('');
  const [du, setDu] = useState('');
  const [au, setAu] = useState('');
  const [version, setVersion] = useState(0);
  const [erreur, setErreur] = useState('');
  const [message, setMessage] = useState('');
  const [chargement, setChargement] = useState(true);

  // Liste complète, pour proposer les fokotany existants. Rechargée après une suppression.
  useEffect(() => {
    getCooperativesFiltrees({}).then(setToutes).catch(() => {});
  }, [version]);

  // Liste filtrée côté serveur
  const charger = useCallback(() => {
    setChargement(true);
    getCooperativesFiltrees(filtres)
      .then((liste) => {
        setCooperatives(liste);
        setErreur('');
      })
      .catch(() =>
        setErreur('Les coopératives n’ont pas pu être chargées. Vérifiez votre connexion, puis réessayez.')
      )
      .finally(() => setChargement(false));
  }, [filtres]);

  useEffect(() => {
    charger();
  }, [charger, version]);

  // Message reçu après une inscription : affiché une fois, puis retiré de l'historique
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

  const fokotanys = useMemo(
    () => [...new Set(toutes.map((c) => c.fokotanyCoop))].sort(),
    [toutes]
  );

  const communesOptions = useMemo(
    () => (filtres.district ? communesDe(filtres.district) : TOUTES_LES_COMMUNES),
    [filtres.district]
  );

  // Recherche texte et période, appliquées sur la liste déjà filtrée par le serveur
  const affichees = useMemo(
    () =>
      cooperatives.filter(
        (c) =>
          contient(texte, [c.idCoop, c.nomCoop, c.districtCoop, c.communeCoop, c.fokotanyCoop]) &&
          dansPeriode(c.dateAdhesion, du, au)
      ),
    [cooperatives, texte, du, au]
  );

  const inscrites = affichees.filter((c) => c.inscrite === 'Oui').length;
  const membres = affichees.reduce((somme, c) => somme + (c.nombreMembres ?? 0), 0);

  const filtresActifs =
    Object.values(filtres).some(Boolean) || texte !== '' || du !== '' || au !== '';

  function changer(champ: keyof Filtres, valeur: string) {
    setFiltres((f) => {
      const nouveau: Filtres = { ...f, [champ]: valeur || undefined };
      // Changer de district remet la commune à zéro
      if (champ === 'district') nouveau.commune = undefined;
      return nouveau;
    });
  }

  function reinitialiser() {
    setFiltres({});
    setTexte('');
    setDu('');
    setAu('');
    setMessage('');
  }

  async function supprimer(c: Cooperative) {
    const confirme = window.confirm(
      `Supprimer la coopérative « ${c.nomCoop} » (code ${c.idCoop}) ?\n\nCette action est définitive : ses membres et ses récoltes ne seront plus accessibles.`
    );
    if (!confirme) return;

    try {
      await supprimerCooperative(c.idCoop);
      setMessage(`La coopérative « ${c.nomCoop} » a été supprimée.`);
      setErreur('');
      setVersion((v) => v + 1);
    } catch (err: any) {
      setMessage('');
      setErreur(
        err?.response?.data?.message ?? `La suppression de « ${c.nomCoop} » a échoué. Réessayez.`
      );
    }
  }

  // Bouton « + » à gauche du panier
  const boutonAjouter = (
    <Link
      to="/cooperatives/ajouter"
      className="app-outil app-outil-action"
      aria-label="Ajouter une coopérative"
      title="Ajouter une coopérative"
    >
      <Plus size={20} aria-hidden="true" />
    </Link>
  );

  return (
    <AppLayout
      titre="Coopératives"
      recherche={{
        valeur: texte,
        onChange: setTexte,
        placeholder: 'Rechercher par code, nom ou lieu',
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
      <section className="app-stats" aria-label="Chiffres clés des coopératives">
        <div className="app-stat">
          <span className="app-stat-valeur app-stat-total">{affichees.length}</span>
          <span className="app-stat-libelle">Coopératives</span>
        </div>
        <div className="app-stat">
          <span className="app-stat-valeur app-stat-inscrites">{inscrites}</span>
          <span className="app-stat-libelle">Inscrites</span>
        </div>
        <div className="app-stat">
          <span className="app-stat-valeur app-stat-attente">{affichees.length - inscrites}</span>
          <span className="app-stat-libelle">Non inscrites</span>
        </div>
        <div className="app-stat">
          <span className="app-stat-valeur app-stat-membres">{membres}</span>
          <span className="app-stat-libelle">Membres</span>
        </div>
      </section>

      {/* Filtres */}
      <section className="card filtres-carte" aria-label="Filtres">
        <div className="app-filtres">
          <div className="filtre">
            <label htmlFor="filtre-district" className="filtre-label">District</label>
            <ChampRecherche
              id="filtre-district"
              options={NOMS_DISTRICTS}
              value={filtres.district ?? ''}
              onChange={(v) => changer('district', v)}
              placeholder="Tous"
            />
          </div>

          <div className="filtre">
            <label htmlFor="filtre-commune" className="filtre-label">Commune</label>
            <ChampRecherche
              id="filtre-commune"
              options={communesOptions}
              value={filtres.commune ?? ''}
              onChange={(v) => changer('commune', v)}
              disabled={!filtres.district}
              placeholder={filtres.district ? 'Toutes' : 'Choisir un district'}
            />
          </div>

          <div className="filtre">
            <label htmlFor="filtre-fokotany" className="filtre-label">Fokontany</label>
            <ChampRecherche
              id="filtre-fokotany"
              options={fokotanys}
              value={filtres.fokotany ?? ''}
              onChange={(v) => changer('fokotany', v)}
              placeholder="Tous"
            />
          </div>

          <div className="filtre">
            <label htmlFor="filtre-du" className="filtre-label">Adhésion du</label>
            <input
              id="filtre-du"
              type="date"
              className="filtre-champ"
              value={du}
              onChange={(e) => setDu(e.target.value)}
            />
          </div>

          <div className="filtre">
            <label htmlFor="filtre-au" className="filtre-label">Adhésion au</label>
            <input
              id="filtre-au"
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
      <section className="card" aria-labelledby="titre-liste">
        <div className="carte-entete">
          <h2 id="titre-liste" className="carte-titre">Liste des coopératives</h2>
          {!chargement && !erreur && (
            <span className="dash-compteur" role="status" aria-live="polite">
              {affichees.length} affichée{affichees.length > 1 ? 's' : ''}
            </span>
          )}
        </div>

        {chargement && (
          <div className="dash-chargement" role="status">
            <span className="dash-spinner" aria-hidden="true" />
            <span>Chargement des coopératives…</span>
          </div>
        )}

        {!chargement && !erreur && affichees.length === 0 && (
          <div className="dash-vide">
            <Inbox size={32} aria-hidden="true" />
            <p>
              Aucune coopérative ne correspond à ces critères.
              {filtresActifs
                ? ' Essayez de réinitialiser les filtres.'
                : ' Ajoutez la première coopérative avec le bouton +.'}
            </p>
          </div>
        )}

        {!chargement && affichees.length > 0 && (
          <div className="table-wrap">
            <table className="table">
              <caption className="sr-only">Liste des coopératives, avec leurs actions</caption>
              <thead>
                <tr>
                  <th scope="col">Coopérative</th>
                  <th scope="col">District</th>
                  <th scope="col">Commune</th>
                  <th scope="col">Fokontany</th>
                  <th scope="col">Date d’adhésion</th>
                  <th scope="col" className="col-num">Membres</th>
                  <th scope="col">Statut</th>
                  <th scope="col" className="col-actions">Actions</th>
                </tr>
              </thead>
              <tbody>
                {affichees.map((c) => {
                  const inscrite = c.inscrite === 'Oui';
                  return (
                    <tr key={c.idCoop}>
                      <td>
                        <span className="col-fort">{c.nomCoop}</span>
                        <small className="app-code">{c.idCoop}</small>
                      </td>
                      <td>{c.districtCoop}</td>
                      <td>{c.communeCoop}</td>
                      <td>{c.fokotanyCoop}</td>
                      <td>
                        <time dateTime={c.dateAdhesion.slice(0, 10)}>
                          {formaterDate(c.dateAdhesion)}
                        </time>
                      </td>
                      <td className="col-num">{c.nombreMembres ?? 0}</td>
                      <td>
                        <span className={`badge ${inscrite ? 'livree' : 'attente'}`}>
                          {inscrite ? 'Inscrite' : 'Non inscrite'}
                        </span>
                      </td>
                      <td className="col-actions">
                        <div className="actions-ligne">
                          <Link
                            to={`/cooperatives/${c.idCoop}/president/ajouter`}
                            className="action-libelle action-ajouter"
                            aria-label={`Créer le compte du président de ${c.nomCoop}`}
                          >
                            <UserPlus size={14} aria-hidden="true" />
                            Créer le compte du président
                          </Link>

                          <Link
                            to={`/cooperatives/${c.idCoop}/modifier`}
                            className="action-icone action-modifier"
                            aria-label={`Modifier ${c.nomCoop}`}
                            title="Modifier"
                          >
                            <Pencil size={16} aria-hidden="true" />
                          </Link>

                          <button
                            type="button"
                            className="action-icone action-icone-danger"
                            onClick={() => supprimer(c)}
                            aria-label={`Supprimer ${c.nomCoop}`}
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