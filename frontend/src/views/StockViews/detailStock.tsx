import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Inbox } from 'lucide-react';
import AppLayout from '../../components/AppLayout';
import Alerte from '../../components/Alerte';
import { getDetailStock } from '../../services/stock.service';
import type { DetailStock } from '../../services/stock.service';
import { lireSession } from '../../utils/session';
import '../../styles/dashboard.css';
import '../CoopViews/cooperative.css';
import './stock.css';

// "2026-11-18" devient "18/11/2026"
function formaterDate(iso: string): string {
  const [annee, mois, jour] = iso.slice(0, 10).split('-');
  return `${jour}/${mois}/${annee}`;
}

// 1500 devient "1 500 kg"
function formaterKg(n: number): string {
  return `${Number(n).toLocaleString('fr-FR')} kg`;
}

export default function DetailStockPage() {
  const [params] = useSearchParams();
  const session = lireSession();
  const estPresident = session?.role === 'PRESIDENT';

  const idCoop = params.get('idCoop') ?? '';
  const idProduit = params.get('idProduit') ?? '';

  // Un président ne consulte que le stock de sa propre coopérative
  const accesRefuse = estPresident && session?.idCoop !== idCoop;
  const parametresManquants = !idCoop || !idProduit;

  const [detail, setDetail] = useState<DetailStock | null>(null);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState('');

  useEffect(() => {
    if (accesRefuse) {
      setChargement(false);
      setErreur('Accès refusé : ce stock n’appartient pas à votre coopérative.');
      return;
    }
    if (parametresManquants) {
      setChargement(false);
      setErreur('Stock introuvable : le lien ne précise pas la coopérative ou le produit.');
      return;
    }

    let actif = true;
    setChargement(true);
    getDetailStock(idCoop, idProduit)
      .then((d) => {
        if (!actif) return;
        setDetail(d);
        setErreur('');
      })
      .catch(() => {
        if (actif) setErreur('Le détail du stock n’a pas pu être chargé. Réessayez.');
      })
      .finally(() => {
        if (actif) setChargement(false);
      });

    return () => {
      actif = false;
    };
  }, [idCoop, idProduit, accesRefuse, parametresManquants]);

  // Quantité disponible : somme des quantités restantes des récoltes
  const total = useMemo(
    () => (detail ? detail.recoltes.reduce((somme, r) => somme + Number(r.quantiteRestante), 0) : 0),
    [detail]
  );

  // Nombre de membres différents qui ont fourni ce stock
  const membres = useMemo(
    () =>
      detail
        ? new Set(detail.recoltes.map((r) => `${r.prenomMembre ?? ''} ${r.nomMembre ?? ''}`.trim())).size
        : 0,
    [detail]
  );

  const boutonRetour = (
    <Link to="/stock" className="btn-lien" aria-label="Revenir au stock">
      <ArrowLeft size={16} aria-hidden="true" />
      Retour
    </Link>
  );

  return (
    <AppLayout titre={detail ? detail.nomProduit : 'Détail du stock'} actionEntete={boutonRetour}>
      {erreur && <Alerte type="erreur">{erreur}</Alerte>}

      {chargement && !erreur && (
        <div className="dash-chargement" role="status">
          <span className="dash-spinner" aria-hidden="true" />
          <span>Chargement du stock…</span>
        </div>
      )}

      {detail && (
        <>
          <p className="inscription-intro">
            Stock de <strong>{detail.nomCoop}</strong>. Les récoltes ci-dessous composent la quantité disponible.
          </p>

          <section className="app-stats" aria-label="Chiffres clés du stock">
            <div className="app-stat">
              <span className="app-stat-valeur app-stat-total">{formaterKg(total)}</span>
              <span className="app-stat-libelle">Disponible</span>
            </div>
            <div className="app-stat">
              <span className="app-stat-valeur app-stat-membres">{detail.recoltes.length}</span>
              <span className="app-stat-libelle">Récoltes</span>
            </div>
            <div className="app-stat">
              <span className="app-stat-valeur app-stat-inscrites">{membres}</span>
              <span className="app-stat-libelle">Membres producteurs</span>
            </div>
          </section>

          <section className="card" aria-labelledby="titre-recoltes-stock">
            <div className="carte-entete">
              <h2 id="titre-recoltes-stock" className="carte-titre">Récoltes du stock</h2>
              {detail.recoltes.length > 0 && (
                <span className="dash-compteur">
                  {detail.recoltes.length} récolte{detail.recoltes.length > 1 ? 's' : ''}
                </span>
              )}
            </div>

            {detail.recoltes.length === 0 ? (
              <div className="dash-vide">
                <Inbox size={32} aria-hidden="true" />
                <p>Aucune récolte enregistrée pour ce stock.</p>
              </div>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <caption className="sr-only">Récoltes qui composent le stock</caption>
                  <thead>
                    <tr>
                      <th scope="col">Date</th>
                      <th scope="col">Membre producteur</th>
                      <th scope="col">Lieu</th>
                      <th scope="col" className="col-num">Déclarée</th>
                      <th scope="col" className="col-num">Disponible</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.recoltes.map((r, i) => {
                      const nomComplet = `${r.prenomMembre ?? ''} ${r.nomMembre ?? ''}`.trim();
                      return (
                        <tr key={`${r.dateRecolte}-${i}`}>
                          <td>
                            <time dateTime={r.dateRecolte.slice(0, 10)}>{formaterDate(r.dateRecolte)}</time>
                          </td>
                          <td>{nomComplet}</td>
                          <td>
                            {r.communeMembre}
                            <small className="app-code">
                              {r.districtMembre} · {r.fokotanyMembre}
                            </small>
                          </td>
                          <td className="col-num">{formaterKg(r.quantiteDeclaree)}</td>
                          <td className="col-num">{formaterKg(r.quantiteRestante)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </AppLayout>
  );
}