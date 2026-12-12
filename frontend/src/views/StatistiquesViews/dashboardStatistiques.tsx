import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw, Truck, Wallet, CheckCircle2, Clock } from 'lucide-react';
import AppLayout from '../../components/AppLayout';
import Alerte from '../../components/Alerte';
import { getTableau, messageErreur } from '../../services/statistiques.service';
import type { TableauStats } from '../../services/statistiques.service';
import { getProduits } from '../../services/produit.service';
import type { Produit } from '../../services/produit.service';
import { lireSession } from '../../utils/session';
import { formaterAr } from '../../utils/format';
import { useMaj } from '../../hooks/useTempsReel';
import '../../styles/dashboard.css';
import '../CoopViews/cooperative.css';
import './statistiques.css';

// 1500 devient "1 500 kg"
function formaterKg(n: number): string {
  return `${Math.round(n).toLocaleString('fr-FR')} kg`;
}

// "2026-11-18" devient "18/11/2026"
function formaterDateFr(iso: string): string {
  const [a, m, j] = iso.split('-');
  return `${j}/${m}/${a}`;
}

// Phrase qui dit de quelle période il s'agit
function formaterPeriode(du: string, au: string): string {
  if (du && au) return `Du ${formaterDateFr(du)} au ${formaterDateFr(au)}`;
  if (du) return `À partir du ${formaterDateFr(du)}`;
  if (au) return `Jusqu’au ${formaterDateFr(au)}`;
  return 'Depuis le début';
}

// Pourcentage arrondi d'une part dans un total
function part(valeur: number, total: number): number {
  return total > 0 ? Math.round((valeur / total) * 100) : 0;
}

/* ----- Liste des coopératives : barre, kg et part du total ----- */

function ListeCooperatives({ items }: { items: { nom: string; valeur: number }[] }) {
  const total = items.reduce((somme, i) => somme + i.valeur, 0);
  const max = Math.max(1, ...items.map((i) => i.valeur));

  return (
    <ul className="stats-coop-liste" aria-label="Quantité livrée par coopérative">
      {items
        .slice()
        .sort((a, b) => b.valeur - a.valeur)
        .map((i) => (
          <li key={i.nom} className="stats-coop">
            <div className="stats-coop-ligne">
              <span className="stats-coop-nom">{i.nom}</span>
              <span className="stats-coop-chiffres">
                <strong>{formaterKg(i.valeur)}</strong>
                <span className="stats-coop-part">{part(i.valeur, total)} %</span>
              </span>
            </div>
            <div className="stats-coop-piste" aria-hidden="true">
              <div className="stats-coop-remplissage" style={{ width: `${(i.valeur / max) * 100}%` }} />
            </div>
          </li>
        ))}
    </ul>
  );
}

/* ----- Colonnes par mois : valeur au-dessus, mois en dessous ----- */

function ColonnesMois({ items }: { items: { libelle: string; valeur: number }[] }) {
  const max = Math.max(1, ...items.map((i) => i.valeur));

  return (
    <div className="stats-mois" role="list" aria-label="Livraisons par mois">
      {items.map((i) => {
        const hauteur = (i.valeur / max) * 100;
        return (
          <div
            key={i.libelle}
            className="stats-mois-colonne"
            role="listitem"
            aria-label={`${i.libelle} : ${formaterKg(i.valeur)}`}
          >
            <span className="stats-mois-valeur" aria-hidden="true">
              {i.valeur > 0 ? Math.round(i.valeur) : ''}
            </span>
            <div className="stats-mois-piste" aria-hidden="true">
              <div
                className={`stats-mois-barre${i.valeur > 0 ? '' : ' vide'}`}
                style={{ height: i.valeur > 0 ? `${Math.max(hauteur, 4)}%` : undefined }}
              />
            </div>
            <span className="stats-mois-libelle" aria-hidden="true">
              {i.libelle}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export default function DashboardStatistiques() {
  const estPresident = lireSession()?.role === 'PRESIDENT';

  const [stats, setStats] = useState<TableauStats | null>(null);
  const [produits, setProduits] = useState<Produit[]>([]);
  const [du, setDu] = useState('');
  const [au, setAu] = useState('');
  const [idProduit, setIdProduit] = useState('');
  const [erreur, setErreur] = useState('');
  const [erreurProduits, setErreurProduits] = useState(false);
  const [chargement, setChargement] = useState(true);
  const [enCours, setEnCours] = useState(false);

  // Numéro de la dernière requête : une réponse plus ancienne ne doit pas écraser la récente
  const requeteRef = useRef(0);

  // Liste des produits. En cas d'échec, les statistiques restent utilisables sans le filtre.
  useEffect(() => {
    let actif = true;
    getProduits()
      .then((liste) => {
        if (actif) {
          setProduits(liste);
          setErreurProduits(false);
        }
      })
      .catch(() => {
        if (actif) setErreurProduits(true);
      });
    return () => {
      actif = false;
    };
  }, []);

  // Si le produit choisi n'existe plus dans la liste, on revient à « tous les produits »
  useEffect(() => {
    if (idProduit && produits.length > 0 && !produits.some((p) => p.idProduit === idProduit)) {
      setIdProduit('');
    }
  }, [produits, idProduit]);

  const charger = useCallback(() => {
    const numero = ++requeteRef.current;
    setEnCours(true);
    getTableau(du || undefined, au || undefined, idProduit || undefined)
      .then((s) => {
        if (numero !== requeteRef.current) return;
        setStats(s);
        setErreur('');
      })
      .catch((err) => {
        if (numero !== requeteRef.current) return;
        setErreur(messageErreur(err, 'Les statistiques n’ont pas pu être chargées. Réessayez.'));
      })
      .finally(() => {
        if (numero !== requeteRef.current) return;
        setChargement(false);
        setEnCours(false);
      });
  }, [du, au, idProduit]);

  useEffect(() => {
    charger();
  }, [charger]);

  useMaj(charger);

  const nomProduit = useMemo(
    () => produits.find((p) => p.idProduit === idProduit)?.nomProduit ?? '',
    [produits, idProduit]
  );

  const filtresActifs = du !== '' || au !== '' || idProduit !== '';

  function reinitialiser() {
    setDu('');
    setAu('');
    setIdProduit('');
  }

  const kpis = stats?.kpis;

  const cooperatives = useMemo(
    () => (stats ? stats.parCoop.map((c) => ({ nom: c.nomCoop, valeur: Number(c.quantiteLivree) })) : []),
    [stats]
  );

  const mois = useMemo(
    () => (stats ? stats.parMois.map((m) => ({ libelle: m.libelle, valeur: Number(m.quantiteLivree) })) : []),
    [stats]
  );

  const aucuneLivraisonCoop = cooperatives.every((c) => c.valeur === 0);
  const aucuneLivraisonMois = mois.every((m) => m.valeur === 0);

  // Phrase de synthèse, en langage courant
  const synthese = useMemo(() => {
    if (!kpis) return '';
    const sujet = nomProduit ? `Pour le produit ${nomProduit}, ` : '';
    if (kpis.totalLivre === 0 && kpis.totalDu === 0 && kpis.totalPaye === 0) {
      return `${sujet}aucune livraison ni paiement sur cette période.`;
    }
    const livre = `${formaterKg(kpis.totalLivre)} ont été livrés`;
    const reste =
      kpis.totalDu > 0
        ? `il reste ${formaterAr(kpis.totalDu)} à encaisser`
        : 'tout ce qui a été livré est payé';
    return `${sujet}sur cette période, ${livre} et ${reste}.`;
  }, [kpis, nomProduit]);

  const boutonActualiser = (
    <button
      type="button"
      className="app-outil"
      onClick={charger}
      disabled={enCours}
      aria-label="Actualiser les statistiques"
      title="Actualiser"
    >
      <Clock size={20} aria-hidden="true" />
    </button>
  );

  return (
    <AppLayout titre="Statistiques" actionEntete={boutonActualiser}>
      {erreur && (
        <Alerte type="erreur">
          {erreur}{' '}
          <button type="button" className="btn-lien" onClick={charger}>
            Réessayer
          </button>
        </Alerte>
      )}

      {erreurProduits && (
        <Alerte type="avertissement">
          La liste des produits n’a pas pu être chargée : le filtre par produit n’est pas disponible.
        </Alerte>
      )}

      {/* En-tête explicatif */}
      <section className="stats-entete" aria-label="Résumé">
        <p className="stats-question">
          {estPresident
            ? 'Où en sont les livraisons et les paiements de votre coopérative ?'
            : 'Où en sont les livraisons et les paiements des coopératives ?'}
        </p>
        {stats && kpis && <p className="stats-synthese">{synthese}</p>}
      </section>

      {/* Filtres : période et produit */}
      <section className="card filtres-carte" aria-label="Choisir la période et le produit">
        <div className="app-filtres stats-filtres">
          <div className="filtre">
            <label htmlFor="stats-du" className="filtre-label">Du</label>
            <input
              id="stats-du"
              type="date"
              className="filtre-champ"
              value={du}
              max={au || undefined}
              onChange={(e) => setDu(e.target.value)}
            />
          </div>

          <div className="filtre">
            <label htmlFor="stats-au" className="filtre-label">Au</label>
            <input
              id="stats-au"
              type="date"
              className="filtre-champ"
              value={au}
              min={du || undefined}
              onChange={(e) => setAu(e.target.value)}
            />
          </div>

          <div className="filtre">
            <label htmlFor="stats-produit" className="filtre-label">Produit</label>
            <select
              id="stats-produit"
              className="filtre-champ"
              value={idProduit}
              onChange={(e) => setIdProduit(e.target.value)}
              disabled={erreurProduits}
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
        <p className="stats-note" role="status" aria-live="polite">
          {formaterPeriode(du, au)}
          {nomProduit ? ` · Produit : ${nomProduit}` : ' · Tous les produits'}. Les dates portent sur la date de la commande.
        </p>
      </section>

      {chargement && !stats && !erreur && (
        <div className="dash-chargement" role="status">
          <span className="dash-spinner" aria-hidden="true" />
          <span>Chargement des statistiques…</span>
        </div>
      )}

      {stats && kpis && (
        <>
          {/* Chiffres clés, chacun avec son explication */}
          <section className="stats-indicateurs" aria-label="Chiffres clés">
            <article className="stats-indicateur">
              <span className="stats-indicateur-icone" aria-hidden="true">
                <Truck size={18} />
              </span>
              <span className="stats-indicateur-valeur stats-vert">{formaterKg(kpis.totalLivre)}</span>
              <span className="stats-indicateur-titre">Quantité livrée</span>
              <span className="stats-indicateur-aide">Ce que les coopératives ont remis à la SOAM.</span>
            </article>

            <article className="stats-indicateur">
              <span className="stats-indicateur-icone" aria-hidden="true">
                <Wallet size={18} />
              </span>
              <span className={`stats-indicateur-valeur ${kpis.totalDu > 0 ? 'stats-rouge' : 'stats-neutre'}`}>
                {formaterAr(kpis.totalDu)}
              </span>
              <span className="stats-indicateur-titre">À encaisser</span>
              <span className="stats-indicateur-aide">Montant des commandes non encore payées.</span>
            </article>

            <article className="stats-indicateur">
              <span className="stats-indicateur-icone" aria-hidden="true">
                <CheckCircle2 size={18} />
              </span>
              <span className="stats-indicateur-valeur stats-neutre">{formaterAr(kpis.totalPaye)}</span>
              <span className="stats-indicateur-titre">Déjà encaissé</span>
              <span className="stats-indicateur-aide">Montant des commandes déjà payées.</span>
            </article>

            <article className="stats-indicateur">
              <span className="stats-indicateur-icone" aria-hidden="true">
                <Clock size={18} />
              </span>
              <span className="stats-indicateur-valeur stats-orange">{kpis.commandesEnCours}</span>
              <span className="stats-indicateur-titre">Commandes en cours</span>
              <span className="stats-indicateur-aide">Acceptées, pas encore livrées.</span>
            </article>
          </section>

          {/* Graphiques */}
          <section className="stats-grille" aria-label="Graphiques">
            <article className="card" aria-labelledby="titre-coop-stats">
              <h2 id="titre-coop-stats" className="carte-titre">
                {estPresident ? 'Quantité livrée de votre coopérative' : 'Quantité livrée par coopérative'}
              </h2>
              <p className="stats-legende">Kilos livrés, et part de chaque coopérative dans le total.</p>

              {aucuneLivraisonCoop ? (
                <div className="dash-vide">
                  <p>Aucune livraison sur cette période.</p>
                </div>
              ) : (
                <ListeCooperatives items={cooperatives} />
              )}
            </article>

            <article className="card" aria-labelledby="titre-mois-stats">
              <h2 id="titre-mois-stats" className="carte-titre">Livraisons par mois</h2>
              <p className="stats-legende">Kilos livrés chaque mois. Les mois sans livraison restent vides.</p>

              {aucuneLivraisonMois ? (
                <div className="dash-vide">
                  <p>Aucune livraison sur cette période.</p>
                </div>
              ) : (
                <ColonnesMois items={mois} />
              )}

              {/* Équivalent textuel complet pour les lecteurs d'écran */}
              <div className="sr-only">
                <table>
                  <caption>Livraisons par mois</caption>
                  <tbody>
                    {mois.map((m) => (
                      <tr key={m.libelle}>
                        <th scope="row">{m.libelle}</th>
                        <td>{formaterKg(m.valeur)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>
          </section>
        </>
      )}
    </AppLayout>
  );
}