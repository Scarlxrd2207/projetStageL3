import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRightLeft, Eye, Inbox, RotateCcw, ShoppingCart, Warehouse, X } from 'lucide-react';
import AppLayout from '../../components/AppLayout';
import Alerte from '../../components/Alerte';
import { getStockCooperatives, getStockSoam } from '../../services/stock.service';
import type { StockCooperative, StockSoam } from '../../services/stock.service';
import { getCooperativesFiltrees } from '../../services/cooperative.service';
import type { Cooperative } from '../../services/cooperative.service';
import { getProduits } from '../../services/produit.service';
import type { Produit } from '../../services/produit.service';
import { transformerStock } from '../../services/transformation.service';
import { lireSession } from '../../utils/session';
import { contient } from '../../utils/filtres';
import { useMaj } from '../../hooks/useTempsReel';
import { SEUIL_STOCK_BAS_KG, stockBas } from '../../utils/stock';
import '../../styles/dashboard.css';
import '../CoopViews/cooperative.css';
import './stock.css';

const DUREE_MESSAGE_MS = 5000;

// 1500 devient "1 500 kg"
function formaterKg(n: number): string {
  return `${Number(n).toLocaleString('fr-FR')} kg`;
}

export default function StockCooperatives() {
  const navigate = useNavigate();
  const session = lireSession();
  const estPresident = session?.role === 'PRESIDENT';

  const [soam, setSoam] = useState<StockSoam[]>([]);
  const [coops, setCoops] = useState<StockCooperative[]>([]);
  const [cooperatives, setCooperatives] = useState<Cooperative[]>([]);
  const [produits, setProduits] = useState<Produit[]>([]);
  const [filtreCoop, setFiltreCoop] = useState('');
  const [filtreProduit, setFiltreProduit] = useState('');
  const [texte, setTexte] = useState('');
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState('');
  const [message, setMessage] = useState('');

  // Sortie pour transformation
  const [aTransformer, setATransformer] = useState<StockSoam | null>(null);
  const [quantite, setQuantite] = useState('');
  const [motif, setMotif] = useState('');
  const [erreurForm, setErreurForm] = useState('');
  const [envoi, setEnvoi] = useState(false);

  // Un président ne voit que le stock de sa coopérative : pas de filtre serveur
  const idCoopFiltre = estPresident ? undefined : filtreCoop || undefined;

  const chargerSoam = useCallback(() => {
    if (estPresident) return;
    getStockSoam()
      .then(setSoam)
      .catch(() => setErreur('Le stock central n’a pas pu être chargé. Réessayez.'));
  }, [estPresident]);

  const chargerCoops = useCallback(() => {
    getStockCooperatives(idCoopFiltre)
      .then((liste) => {
        setCoops(liste);
        setErreur('');
      })
      .catch(() => setErreur('Le stock des coopératives n’a pas pu être chargé. Réessayez.'))
      .finally(() => setChargement(false));
  }, [idCoopFiltre]);

  useEffect(() => {
    chargerSoam();
  }, [chargerSoam]);

  useEffect(() => {
    chargerCoops();
  }, [chargerCoops]);

  useEffect(() => {
    getProduits().then(setProduits).catch(() => {});
    if (!estPresident) {
      getCooperativesFiltrees({}).then(setCooperatives).catch(() => {});
    }
  }, [estPresident]);

  // Le stock est rafraîchi dès qu'une commande ou une transformation change
  const surMaj = useCallback(() => {
    chargerSoam();
    chargerCoops();
  }, [chargerSoam, chargerCoops]);
  useMaj(surMaj);

  // Le message de confirmation disparaît après un délai
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(''), DUREE_MESSAGE_MS);
    return () => clearTimeout(t);
  }, [message]);

  function fermerTransformation() {
    setATransformer(null);
    setQuantite('');
    setMotif('');
    setErreurForm('');
  }

  // Échap ferme le formulaire de transformation
  useEffect(() => {
    if (!aTransformer) return;
    function touche(e: globalThis.KeyboardEvent) {
      if (e.key === 'Escape') fermerTransformation();
    }
    window.addEventListener('keydown', touche);
    return () => window.removeEventListener('keydown', touche);
  }, [aTransformer]);

  const soamBas = useMemo(() => soam.filter((s) => stockBas(s.quantiteStock)), [soam]);

  const soamTotal = useMemo(
    () => soam.reduce((somme, s) => somme + Number(s.quantiteStock), 0),
    [soam]
  );

  // Filtre produit et recherche texte appliqués ensemble
  const coopsAffichees = useMemo(
    () =>
      coops.filter(
        (c) =>
          (!filtreProduit || c.idProduit === filtreProduit) &&
          contient(texte, [c.nomCoop, c.nomProduit])
      ),
    [coops, filtreProduit, texte]
  );

  const totalVisible = useMemo(
    () => coopsAffichees.reduce((somme, c) => somme + Number(c.quantiteRestante), 0),
    [coopsAffichees]
  );

  const filtresActifs = filtreCoop !== '' || filtreProduit !== '' || texte !== '';

  function reinitialiser() {
    setFiltreCoop('');
    setFiltreProduit('');
    setTexte('');
  }

  function commander(l: StockCooperative) {
    navigate(
      `/commandes/ajouter?idCoop=${encodeURIComponent(l.idCoop)}&idProduit=${encodeURIComponent(l.idProduit)}`
    );
  }

  function ouvrirTransformation(s: StockSoam) {
    setMessage('');
    setErreur('');
    setErreurForm('');
    setATransformer(s);
    setQuantite('');
    setMotif('');
  }

  async function valider(e: FormEvent) {
    e.preventDefault();
    if (!aTransformer) return;

    const saisie = quantite.trim();
    const q = Number(saisie.replace(',', '.'));
    if (saisie === '' || !Number.isFinite(q) || q <= 0) {
      setErreurForm('La quantité doit être un nombre supérieur à zéro.');
      document.getElementById('transf-quantite')?.focus();
      return;
    }
    if (q > Number(aTransformer.quantiteStock)) {
      setErreurForm(`Stock insuffisant : ${formaterKg(aTransformer.quantiteStock)} disponibles.`);
      document.getElementById('transf-quantite')?.focus();
      return;
    }

    setEnvoi(true);
    setErreurForm('');
    try {
      const r = await transformerStock(aTransformer.idProduit, q, motif.trim() || 'Transformation');
      fermerTransformation();
      setMessage(`La sortie a été enregistrée. Stock restant : ${formaterKg(r.restant)}.`);
      chargerSoam();
      chargerCoops();
    } catch (err: any) {
      setErreurForm(err?.response?.data?.message ?? 'La transformation n’a pas pu être enregistrée.');
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <AppLayout
      titre={estPresident ? 'Stock de ma coopérative' : 'Stock'}
      recherche={{
        valeur: texte,
        onChange: setTexte,
        placeholder: 'Rechercher un produit ou une coopérative',
      }}
    >
      {message && <Alerte type="succes">{message}</Alerte>}
      {erreur && <Alerte type="erreur">{erreur}</Alerte>}

      {!estPresident && soamBas.length > 0 && (
        <Alerte
          type="avertissement"
          titre={`${soamBas.length} produit${soamBas.length > 1 ? 's' : ''} à stock bas`}
        >
          Seuil : {SEUIL_STOCK_BAS_KG} kg ou moins.{' '}
          {soamBas.map((s) => `${s.nomProduit} (${formaterKg(s.quantiteStock)})`).join(', ')}.
        </Alerte>
      )}

      {/* Chiffres clés */}
      <section className="app-stats" aria-label="Chiffres clés du stock">
        {!estPresident && (
          <>
            <div className="app-stat">
              <span className="app-stat-valeur app-stat-total">{formaterKg(soamTotal)}</span>
              <span className="app-stat-libelle">Stock central</span>
            </div>
            <div className="app-stat">
              <span className="app-stat-valeur app-stat-attente">{soamBas.length}</span>
              <span className="app-stat-libelle">Produits à stock bas</span>
            </div>
          </>
        )}
        <div className="app-stat">
          <span className="app-stat-valeur app-stat-inscrites">{formaterKg(totalVisible)}</span>
          <span className="app-stat-libelle">{estPresident ? 'Disponible' : 'Stock des coopératives'}</span>
        </div>
        <div className="app-stat">
          <span className="app-stat-valeur app-stat-membres">{coopsAffichees.length}</span>
          <span className="app-stat-libelle">Lignes affichées</span>
        </div>
      </section>

      {/* Stock central : responsable uniquement */}
      {!estPresident && (
        <section className="card" aria-labelledby="titre-stock-central">
          <div className="carte-entete">
            <h2 id="titre-stock-central" className="carte-titre">Stock central SOAM</h2>
            {soam.length > 0 && (
              <span className="dash-compteur">
                {soam.length} produit{soam.length > 1 ? 's' : ''}
              </span>
            )}
          </div>

          {soam.length === 0 && !erreur && (
            <div className="dash-vide">
              <Warehouse size={32} aria-hidden="true" />
              <p>Aucun stock enregistré au niveau SOAM pour le moment.</p>
            </div>
          )}

          {soam.length > 0 && (
            <div className="table-wrap">
              <table className="table">
                <caption className="sr-only">Stock central par produit, avec les actions</caption>
                <thead>
                  <tr>
                    <th scope="col">Produit</th>
                    <th scope="col" className="col-num">Quantité</th>
                    <th scope="col">État</th>
                    <th scope="col" className="col-actions">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {soam.map((s) => {
                    const bas = stockBas(s.quantiteStock);
                    const vide = Number(s.quantiteStock) <= 0;
                    return (
                      <tr key={s.idProduit}>
                        <td className="col-fort">{s.nomProduit}</td>
                        <td className="col-num">{formaterKg(s.quantiteStock)}</td>
                        <td>
                          <span className={`badge ${bas ? 'refusee' : 'livree'}`}>
                            {bas ? 'Stock bas' : 'Disponible'}
                          </span>
                        </td>
                        <td className="col-actions">
                          <div className="actions-ligne">
                            <button
                              type="button"
                              className="btn-transformer"
                              disabled={vide}
                              onClick={() => ouvrirTransformation(s)}
                              aria-label={`Transformer ${s.nomProduit}`}
                            >
                              <ArrowRightLeft size={14} aria-hidden="true" />
                              <span>Transformer</span>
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

          {aTransformer && (
            <form
              className="stock-transformation"
              onSubmit={valider}
              noValidate
              aria-labelledby="titre-transformation"
            >
              <div className="stock-transformation-entete">
                <h3 id="titre-transformation" className="carte-titre">
                  Sortie pour transformation : {aTransformer.nomProduit}
                </h3>
                <button
                  type="button"
                  className="btn-lien"
                  onClick={fermerTransformation}
                  aria-label="Fermer le formulaire de transformation"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </div>

              <p className="stock-transformation-info">
                Disponible : <strong>{formaterKg(aTransformer.quantiteStock)}</strong>
              </p>

              <div className="app-filtres stock-transformation-champs">
                <div className="filtre">
                  <label htmlFor="transf-quantite" className="filtre-label">
                    Quantité à transformer (kg) <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="transf-quantite"
                    type="text"
                    inputMode="decimal"
                    className="filtre-champ"
                    placeholder="Ex. 50"
                    value={quantite}
                    onChange={(e) => {
                      setQuantite(e.target.value);
                      setErreurForm('');
                    }}
                    aria-invalid={Boolean(erreurForm)}
                    aria-describedby={erreurForm ? 'transf-erreur' : undefined}
                    autoFocus
                  />
                </div>

                <div className="filtre">
                  <label htmlFor="transf-motif" className="filtre-label">Motif (facultatif)</label>
                  <input
                    id="transf-motif"
                    className="filtre-champ"
                    placeholder="Ex. transformation en farine"
                    value={motif}
                    maxLength={200}
                    onChange={(e) => setMotif(e.target.value)}
                  />
                </div>

                <div className="filtre">
                  <span className="filtre-label filtre-label-vide" aria-hidden="true">Action</span>
                  <button type="submit" className="btn-primary stock-bouton-pleine" disabled={envoi}>
                    {envoi ? 'Enregistrement…' : 'Enregistrer la sortie'}
                  </button>
                </div>
              </div>

              {erreurForm && (
                <p id="transf-erreur" className="message-erreur" role="alert">
                  {erreurForm}
                </p>
              )}
            </form>
          )}
        </section>
      )}

      {/* Stock disponible par produit */}
      <section className="card" aria-labelledby="titre-stock-coop">
        <div className="carte-entete">
          <h2 id="titre-stock-coop" className="carte-titre">
            {estPresident ? 'Stock disponible par produit' : 'Stock des coopératives'}
          </h2>
        </div>

        <div className="app-filtres stock-filtres">
          {!estPresident && (
            <div className="filtre">
              <label htmlFor="filtre-stock-coop" className="filtre-label">Coopérative</label>
              <select
                id="filtre-stock-coop"
                className="filtre-champ"
                value={filtreCoop}
                onChange={(e) => setFiltreCoop(e.target.value)}
              >
                <option value="">Toutes les coopératives</option>
                {cooperatives.map((c) => (
                  <option key={c.idCoop} value={c.idCoop}>
                    {c.nomCoop}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="filtre">
            <label htmlFor="filtre-stock-produit" className="filtre-label">Produit</label>
            <select
              id="filtre-stock-produit"
              className="filtre-champ"
              value={filtreProduit}
              onChange={(e) => setFiltreProduit(e.target.value)}
            >
              <option value="">Tous les produits</option>
              {produits.map((p) => (
                <option key={p.idProduit} value={p.idProduit}>
                  {p.nomProduit}
                </option>
              ))}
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

        {chargement && (
          <div className="dash-chargement" role="status">
            <span className="dash-spinner" aria-hidden="true" />
            <span>Chargement du stock…</span>
          </div>
        )}

        {!chargement && coopsAffichees.length === 0 && (
          <div className="dash-vide">
            <Inbox size={32} aria-hidden="true" />
            <p>
              Aucun stock ne correspond à ces critères.
              {filtresActifs ? ' Essayez de réinitialiser les filtres.' : ''}
            </p>
          </div>
        )}

        {!chargement && coopsAffichees.length > 0 && (
          <div className="table-wrap">
            <table className="table">
              <caption className="sr-only">Stock disponible par produit, avec les actions</caption>
              <thead>
                <tr>
                  {!estPresident && <th scope="col">Coopérative</th>}
                  <th scope="col">Produit</th>
                  <th scope="col" className="col-num">Disponible</th>
                  <th scope="col" className="col-num">Récoltes</th>
                  <th scope="col" className="stock-table-actions">Actions</th>
                </tr>
              </thead>
              <tbody>
                {coopsAffichees.map((l) => {
                  const epuise = Number(l.quantiteRestante) <= 0;
                  const detailLibelle = estPresident
                    ? `Voir le détail du stock de ${l.nomProduit}`
                    : `Voir le détail du stock de ${l.nomProduit} à ${l.nomCoop}`;
                  return (
                    <tr key={`${l.idCoop}-${l.idProduit}`}>
                      {!estPresident && <td className="col-fort">{l.nomCoop}</td>}
                      <td>{l.nomProduit}</td>
                      <td className="col-num">
                        {epuise ? <span className="stock-epuise">Épuisé</span> : formaterKg(l.quantiteRestante)}
                      </td>
                      <td className="col-num">{l.nbRecoltes}</td>
                      <td className="stock-table-actions">
                        <div className="actions-ligne">
                          <Link
                            to={`/stock/detail?idCoop=${encodeURIComponent(l.idCoop)}&idProduit=${encodeURIComponent(l.idProduit)}`}
                            className="action-icone"
                            aria-label={detailLibelle}
                            title="Détail"
                          >
                            <Eye size={16} aria-hidden="true" />
                          </Link>

                          {!estPresident && (
                            <button
                              type="button"
                              className="action-icone action-commander-icone"
                              disabled={epuise}
                              onClick={() => commander(l)}
                              aria-label={`Commander ${l.nomProduit} à ${l.nomCoop}`}
                              title="Commander"
                            >
                              <ShoppingCart size={16} aria-hidden="true" />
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