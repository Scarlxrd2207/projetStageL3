import { useEffect, useMemo, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Check, Inbox, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import AppLayout from '../../components/AppLayout';
import Alerte from '../../components/Alerte';
import { getProduits, modifierProduit, supprimerProduit } from '../../services/produit.service';
import type { Produit } from '../../services/produit.service';
import { contient } from '../../utils/filtres';
import '../../styles/dashboard.css';
import '../CoopViews/cooperative.css';
import './produit.css';

type Tri = 'nom' | 'prix-croissant' | 'prix-decroissant';

const DUREE_MESSAGE_MS = 5000;

// Message renvoyé par le serveur, ou un message par défaut
function messageDe(err: unknown, defaut: string): string {
  const e = err as { response?: { data?: { message?: string } } };
  return e.response?.data?.message ?? defaut;
}

// 1500 devient "1 500 Ar"
function formaterAr(valeur: number | string): string {
  return `${Number(valeur).toLocaleString('fr-FR')} Ar`;
}

// Le prix accepte la virgule et le point. Renvoie null s'il n'est pas valide.
function lirePrix(saisie: string): number | null {
  const texte = saisie.trim();
  if (texte === '') return null;
  const valeur = Number(texte.replace(',', '.'));
  return Number.isFinite(valeur) && valeur >= 0 ? valeur : null;
}

export default function ListeProduits() {
  const navigate = useNavigate();
  const location = useLocation();

  const [produits, setProduits] = useState<Produit[]>([]);
  const [texte, setTexte] = useState('');
  const [tri, setTri] = useState<Tri>('nom');

  const [enEdition, setEnEdition] = useState<string | null>(null);
  const [nomEdition, setNomEdition] = useState('');
  const [prixEdition, setPrixEdition] = useState('');

  const [erreur, setErreur] = useState('');
  const [message, setMessage] = useState('');
  const [chargement, setChargement] = useState(true);
  const [version, setVersion] = useState(0);

  // Chargement depuis le serveur, à chaque changement
  useEffect(() => {
    setChargement(true);
    getProduits()
      .then((liste) => {
        setProduits(liste);
        setErreur('');
      })
      .catch((err) => setErreur(messageDe(err, 'Les produits n’ont pas pu être chargés. Réessayez.')))
      .finally(() => setChargement(false));
  }, [version]);

  // Message reçu après un ajout : affiché une fois, puis retiré de l'historique
  useEffect(() => {
    const etat = location.state as { message?: string } | null;
    if (etat?.message) {
      setMessage(etat.message);
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.state, location.pathname, navigate]);

  // Le message de confirmation disparaît après un délai
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(''), DUREE_MESSAGE_MS);
    return () => clearTimeout(t);
  }, [message]);

  const affichees = useMemo(() => {
    const filtrees = produits.filter((p) => contient(texte, [p.idProduit, p.nomProduit]));
    return [...filtrees].sort((a, b) => {
      if (tri === 'nom') return a.nomProduit.localeCompare(b.nomProduit, 'fr');
      const diff = Number(a.prixUnitaire) - Number(b.prixUnitaire);
      return tri === 'prix-croissant' ? diff : -diff;
    });
  }, [produits, texte, tri]);

  // Chiffres clés calculés sur la liste affichée
  const stats = useMemo(() => {
    if (affichees.length === 0) return null;
    const prix = affichees.map((p) => Number(p.prixUnitaire));
    const somme = prix.reduce((total, v) => total + v, 0);
    return {
      min: Math.min(...prix),
      max: Math.max(...prix),
      moyenne: Math.round(somme / prix.length),
    };
  }, [affichees]);

  const filtresActifs = texte !== '' || tri !== 'nom';
  const prixEditionValide = lirePrix(prixEdition) !== null;

  function effacerMessages() {
    setErreur('');
    setMessage('');
  }

  function reinitialiser() {
    setTexte('');
    setTri('nom');
  }

  function commencerEdition(p: Produit) {
    effacerMessages();
    setEnEdition(p.idProduit);
    setNomEdition(p.nomProduit);
    setPrixEdition(String(p.prixUnitaire));
  }

  function annulerEdition() {
    setEnEdition(null);
    setNomEdition('');
    setPrixEdition('');
  }

  async function enregistrerEdition(idProduit: string) {
    if (!nomEdition.trim()) {
      setErreur('Le nom du produit ne peut pas être vide.');
      return;
    }
    const prix = lirePrix(prixEdition);
    if (prix === null) {
      setErreur('Le prix doit être un nombre positif ou nul.');
      return;
    }

    effacerMessages();
    try {
      await modifierProduit(idProduit, { nomProduit: nomEdition.trim(), prixUnitaire: prix });
      annulerEdition();
      setMessage('Le produit a été modifié.');
      setVersion((v) => v + 1);
    } catch (err) {
      setErreur(messageDe(err, 'La modification a échoué. Réessayez.'));
    }
  }

  // Entrée valide la modification, Échap l'annule
  function toucheEdition(e: KeyboardEvent<HTMLInputElement>, idProduit: string) {
    if (e.key === 'Enter') {
      e.preventDefault();
      enregistrerEdition(idProduit);
    }
    if (e.key === 'Escape') annulerEdition();
  }

  async function supprimer(p: Produit) {
    const confirme = window.confirm(
      `Supprimer le produit « ${p.nomProduit} » ?\n\nCette action est définitive.`
    );
    if (!confirme) return;

    effacerMessages();
    try {
      await supprimerProduit(p.idProduit);
      setMessage(`Le produit « ${p.nomProduit} » a été supprimé.`);
      setVersion((v) => v + 1);
    } catch (err) {
      setErreur(messageDe(err, 'La suppression a échoué. Réessayez.'));
    }
  }

  // Bouton « + » à gauche du panier
  const boutonAjouter = (
    <Link
      to="/produits/ajouter"
      className="app-outil app-outil-action"
      aria-label="Ajouter un produit"
      title="Ajouter un produit"
    >
      <Plus size={20} aria-hidden="true" />
    </Link>
  );

  return (
    <AppLayout
      titre="Produits"
      recherche={{
        valeur: texte,
        onChange: setTexte,
        placeholder: 'Rechercher par code ou nom',
      }}
      actionEntete={boutonAjouter}
    >
      {erreur && <Alerte type="erreur">{erreur}</Alerte>}

      {message && <Alerte type="succes">{message}</Alerte>}

      {/* Chiffres clés */}
      <section className="app-stats" aria-label="Chiffres clés des produits">
        <div className="app-stat">
          <span className="app-stat-valeur app-stat-total">{affichees.length}</span>
          <span className="app-stat-libelle">Produits</span>
        </div>
        <div className="app-stat">
          <span className="app-stat-valeur app-stat-inscrites">
            {stats ? formaterAr(stats.min) : '—'}
          </span>
          <span className="app-stat-libelle">Prix minimum</span>
        </div>
        <div className="app-stat">
          <span className="app-stat-valeur app-stat-attente">
            {stats ? formaterAr(stats.max) : '—'}
          </span>
          <span className="app-stat-libelle">Prix maximum</span>
        </div>
        <div className="app-stat">
          <span className="app-stat-valeur app-stat-membres">
            {stats ? formaterAr(stats.moyenne) : '—'}
          </span>
          <span className="app-stat-libelle">Prix moyen</span>
        </div>
      </section>

      {/* Tri */}
      <section className="card filtres-carte" aria-label="Tri des produits">
        <div className="app-filtres produit-filtres">
          <div className="filtre">
            <label htmlFor="tri-produits" className="filtre-label">Trier par</label>
            <select
              id="tri-produits"
              className="filtre-champ"
              value={tri}
              onChange={(e) => setTri(e.target.value as Tri)}
            >
              <option value="nom">Nom (A à Z)</option>
              <option value="prix-croissant">Prix croissant</option>
              <option value="prix-decroissant">Prix décroissant</option>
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
      <section className="card" aria-labelledby="titre-liste-produits">
        <div className="carte-entete">
          <h2 id="titre-liste-produits" className="carte-titre">Liste des produits</h2>
          {!chargement && !erreur && (
            <span className="dash-compteur" role="status" aria-live="polite">
              {affichees.length} affiché{affichees.length > 1 ? 's' : ''}
            </span>
          )}
        </div>

        {chargement && (
          <div className="dash-chargement" role="status">
            <span className="dash-spinner" aria-hidden="true" />
            <span>Chargement des produits…</span>
          </div>
        )}

        {!chargement && !erreur && produits.length === 0 && (
          <div className="dash-vide">
            <Inbox size={32} aria-hidden="true" />
            <p>Aucun produit enregistré. Ajoutez le premier produit avec le bouton +.</p>
          </div>
        )}

        {!chargement && produits.length > 0 && affichees.length === 0 && (
          <div className="dash-vide">
            <Inbox size={32} aria-hidden="true" />
            <p>Aucun produit ne correspond à cette recherche. Essayez de réinitialiser les filtres.</p>
          </div>
        )}

        {!chargement && affichees.length > 0 && (
          <div className="table-wrap">
            <table className="table">
              <caption className="sr-only">Liste des produits, avec leurs actions</caption>
              <thead>
                <tr>
                  <th scope="col">Produit</th>
                  <th scope="col" className="col-num">Prix (Ar/kg)</th>
                  <th scope="col" className="col-actions">Actions</th>
                </tr>
              </thead>
              <tbody>
                {affichees.map((p) => {
                  const modifie = enEdition === p.idProduit;

                  return (
                    <tr key={p.idProduit}>
                      <td>
                        {modifie ? (
                          <input
                            className="filtre-champ produit-edition"
                            aria-label={`Nouveau nom de ${p.nomProduit}`}
                            autoFocus
                            value={nomEdition}
                            onChange={(e) => setNomEdition(e.target.value)}
                            onKeyDown={(e) => toucheEdition(e, p.idProduit)}
                          />
                        ) : (
                          <>
                            <span className="col-fort">{p.nomProduit}</span>
                            <small className="app-code">{p.idProduit}</small>
                          </>
                        )}
                      </td>

                      <td className="col-num">
                        {modifie ? (
                          <input
                            className="filtre-champ produit-prix-champ"
                            aria-label={`Nouveau prix de ${p.nomProduit}`}
                            type="text"
                            inputMode="decimal"
                            value={prixEdition}
                            onChange={(e) => setPrixEdition(e.target.value)}
                            onKeyDown={(e) => toucheEdition(e, p.idProduit)}
                          />
                        ) : (
                          formaterAr(p.prixUnitaire)
                        )}
                      </td>

                      <td className="col-actions">
                        <div className="actions-ligne">
                          {modifie ? (
                            <>
                              <button
                                type="button"
                                className="action-icone action-valider"
                                onClick={() => enregistrerEdition(p.idProduit)}
                                disabled={!nomEdition.trim() || !prixEditionValide}
                                aria-label={`Enregistrer les modifications de ${p.nomProduit}`}
                                title="Enregistrer"
                              >
                                <Check size={16} aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                className="action-icone action-annuler"
                                onClick={annulerEdition}
                                aria-label={`Annuler la modification de ${p.nomProduit}`}
                                title="Annuler"
                              >
                                <X size={16} aria-hidden="true" />
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                className="action-icone action-modifier"
                                onClick={() => commencerEdition(p)}
                                aria-label={`Modifier ${p.nomProduit}`}
                                title="Modifier"
                              >
                                <Pencil size={16} aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                className="action-icone action-icone-danger"
                                onClick={() => supprimer(p)}
                                aria-label={`Supprimer ${p.nomProduit}`}
                                title="Supprimer"
                              >
                                <Trash2 size={16} aria-hidden="true" />
                              </button>
                            </>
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