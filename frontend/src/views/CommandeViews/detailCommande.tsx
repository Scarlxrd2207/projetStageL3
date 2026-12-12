import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Wallet, XCircle } from 'lucide-react';
import AppLayout from '../../components/AppLayout';
import Alerte from '../../components/Alerte';
import {
  getDetailCommande,
  accepterCommande,
  refuserCommande,
  annulerCommande,
  changerStatutPaiement,
  confirmerReceptionPaiement,
} from '../../services/commande.service';
import type { DetailCommande, StatutCommande } from '../../services/commande.service';
import { lireSession } from '../../utils/session';
import { useMaj } from '../../hooks/useTempsReel';
import { formaterAr } from '../../utils/format';
import '../../styles/dashboard.css';
import '../CoopViews/cooperative.css';
import './commande.css';

type Ligne = DetailCommande['lignes'][number];

const DUREE_MESSAGE_MS = 6000;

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

// "2026-11-18" devient "18/11/2026"
function formaterDate(iso: string | null): string {
  if (!iso) return '—';
  const [annee, mois, jour] = iso.slice(0, 10).split('-');
  return `${jour}/${mois}/${annee}`;
}

// 1500 devient "1 500 kg"
function formaterKg(n: number | null): string {
  return n === null ? '—' : `${Number(n).toLocaleString('fr-FR')} kg`;
}

export default function DetailCommandePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const session = lireSession();
  const estPresident = session?.role === 'PRESIDENT';
  const estResponsable = session?.role === 'RESPONSABLE';

  const [detail, setDetail] = useState<DetailCommande | null>(null);
  const [chargement, setChargement] = useState(true);
  const [saisie, setSaisie] = useState<Record<string, string>>({});
  const [paiement, setPaiement] = useState<'PAYE' | 'NON_PAYE'>('NON_PAYE');
  const [erreur, setErreur] = useState('');
  const [message, setMessage] = useState('');
  const [envoi, setEnvoi] = useState(false);

  const charger = useCallback(() => {
    if (!id) return;
    getDetailCommande(id)
      .then((d) => {
        setDetail(d);
        setPaiement(d.commande.statutPaiement);
        // Les quantités déjà saisies sont conservées lors d'une mise à jour temps réel
        setSaisie((precedent) =>
          Object.fromEntries(
            d.lignes.map((l) => [l.idLigneCommande, precedent[l.idLigneCommande] ?? String(l.quantiteDemandee)])
          )
        );
        setErreur('');
      })
      .catch(() => setErreur('La commande est introuvable. Revenez à la liste et réessayez.'))
      .finally(() => setChargement(false));
  }, [id]);

  useEffect(() => {
    charger();
  }, [charger]);

  useMaj(charger);

  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(''), DUREE_MESSAGE_MS);
    return () => clearTimeout(t);
  }, [message]);

  const statut = detail?.commande.statutCommande;
  const peutTraiter = estPresident && statut === 'EN_ATTENTE';
  const peutAnnuler =
  estResponsable &&
  detail !== null &&
  (statut === 'EN_ATTENTE' || statut === 'EN_COURS_LIVRAISON') &&
  detail.commande.statutPaiement !== 'PAYE';
  const peutPayer = estResponsable && detail !== null && statut !== undefined && statut !== 'REFUSEE' && statut !== 'ANNULEE' && statut !== 'EN_ATTENTE';
  const peutConfirmerReception =
    estPresident &&
    detail !== null &&
    detail.commande.statutPaiement === 'PAYE' &&
    !detail.commande.dateConfirmationPaiement &&
    (statut === 'EN_COURS_LIVRAISON' || statut === 'LIVREE');

  function lireQuantite(idLigne: string): number {
    const valeur = Number((saisie[idLigne] ?? '').replace(',', '.'));
    return Number.isFinite(valeur) ? valeur : 0;
  }

  // Pendant la saisie, le montant suit la quantité tapée ; sinon, celui du serveur
  function montantLigne(l: Ligne): number {
    return peutTraiter ? lireQuantite(l.idLigneCommande) * l.prixUnitaire : l.montantLigne;
  }

  const montantAffiche = useMemo(() => {
    if (!detail) return 0;
    return peutTraiter
      ? detail.lignes.reduce((somme, l) => somme + lireQuantite(l.idLigneCommande) * l.prixUnitaire, 0)
      : detail.commande.montantTotal;
    // lireQuantite dépend de saisie : la dépendance suffit
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail, saisie, peutTraiter]);

  const quantiteDemandee = useMemo(
    () => (detail ? detail.lignes.reduce((somme, l) => somme + Number(l.quantiteDemandee), 0) : 0),
    [detail]
  );

  const libelleMontant = !detail
    ? ''
    : statut === 'EN_ATTENTE'
      ? 'Montant estimé'
      : statut === 'REFUSEE' || statut === 'ANNULEE'
        ? 'Commande sans montant'
        : 'Montant confirmé';

  // Contrôle des quantités saisies avant envoi au serveur
  function verifierQuantites(): string | null {
    if (!detail) return 'Commande introuvable.';
    for (const l of detail.lignes) {
      const q = lireQuantite(l.idLigneCommande);
      if (!(q > 0)) return `La quantité confirmée pour ${l.nomProduit} doit être supérieure à zéro.`;
      if (q > Number(l.quantiteDemandee)) {
        return `La quantité confirmée pour ${l.nomProduit} ne peut pas dépasser la demande.`;
      }
      if (q > Number(l.quantiteRestanteRecolte)) {
        return `Récolte insuffisante pour ${l.nomProduit} : ${formaterKg(l.quantiteRestanteRecolte)} disponibles.`;
      }
    }
    return null;
  }

  async function accepter() {
    if (!detail || !session) return;
    const probleme = verifierQuantites();
    if (probleme) {
      setErreur(probleme);
      return;
    }

    setErreur('');
    setEnvoi(true);
    try {
      await accepterCommande(
        detail.commande.idCommande,
        session.idUser,
        detail.lignes.map((l) => ({
          idLigneCommande: l.idLigneCommande,
          quantiteConfirmee: lireQuantite(l.idLigneCommande),
        }))
      );
      navigate('/commandes', { state: { message: 'La commande a été acceptée.' } });
    } catch (err: any) {
      setErreur(err?.response?.data?.message ?? 'L’acceptation de la commande a échoué. Réessayez.');
      setEnvoi(false);
    }
  }

  async function refuser() {
    if (!detail || !session) return;
    if (!window.confirm('Refuser cette commande ? Aucun stock ne sera modifié.')) return;

    setErreur('');
    setEnvoi(true);
    try {
      await refuserCommande(detail.commande.idCommande, session.idUser);
      navigate('/commandes', { state: { message: 'La commande a été refusée.' } });
    } catch (err: any) {
      setErreur(err?.response?.data?.message ?? 'Le refus de la commande a échoué. Réessayez.');
      setEnvoi(false);
    }
  }

  async function annuler() {
    if (!detail || !session) return;
    if (!window.confirm('Annuler cette commande ? Aucun stock ne sera modifié.')) return;

    setErreur('');
    setEnvoi(true);
    try {
      await annulerCommande(detail.commande.idCommande, session.idUser);
      navigate('/commandes', { state: { message: 'La commande a été annulée.' } });
    } catch (err: any) {
      setErreur(err?.response?.data?.message ?? 'L’annulation de la commande a échoué. Réessayez.');
      setEnvoi(false);
    }
  }

  async function enregistrerPaiement() {
    if (!detail || !session) return;
    setErreur('');
    setMessage('');
    setEnvoi(true);
    try {
      await changerStatutPaiement(detail.commande.idCommande, session.idUser, paiement);
      setMessage('Le statut de paiement a été enregistré.');
      charger();
    } catch (err: any) {
      setErreur(err?.response?.data?.message ?? 'La mise à jour du paiement a échoué. Réessayez.');
    } finally {
      setEnvoi(false);
    }
  }

  async function confirmerReception() {
    if (!detail || !session) return;
    if (!window.confirm('Confirmer la réception du paiement ? La facture sera envoyée au responsable.')) return;

    setErreur('');
    setMessage('');
    setEnvoi(true);
    try {
      await confirmerReceptionPaiement(detail.commande.idCommande, session.idUser);
      setMessage('La réception du paiement est confirmée.');
      charger();
    } catch (err: any) {
      setErreur(err?.response?.data?.message ?? 'La confirmation de la réception a échoué. Réessayez.');
    } finally {
      setEnvoi(false);
    }
  }

  const boutonRetour = (
    <Link to="/commandes" className="btn-lien" aria-label="Revenir à la liste des commandes">
      <ArrowLeft size={16} aria-hidden="true" />
      Retour
    </Link>
  );

  return (
    <AppLayout
      titre={detail ? `Commande du ${formaterDate(detail.commande.dateCommande)}` : 'Détail de la commande'}
      actionEntete={boutonRetour}
    >
      {erreur && <Alerte type="erreur">{erreur}</Alerte>}
      {message && <Alerte type="succes">{message}</Alerte>}

      {chargement && !detail && !erreur && (
        <div className="dash-chargement" role="status">
          <span className="dash-spinner" aria-hidden="true" />
          <span>Chargement de la commande…</span>
        </div>
      )}

      {detail && (
        <>
          <p className="inscription-intro">
            Référence <strong>{detail.commande.idCommande}</strong> · {detail.commande.nomCoop}
          </p>

          {/* Chiffres clés */}
          <section className="app-stats" aria-label="Chiffres clés de la commande">
            <div className="app-stat">
              <span className="app-stat-valeur app-stat-total">{formaterAr(montantAffiche)}</span>
              <span className="app-stat-libelle">{libelleMontant}</span>
            </div>
            <div className="app-stat">
              <span className="app-stat-valeur app-stat-membres">{formaterKg(quantiteDemandee)}</span>
              <span className="app-stat-libelle">Quantité demandée</span>
            </div>
            <div className="app-stat">
              <span className="app-stat-valeur app-stat-membres">{detail.lignes.length}</span>
              <span className="app-stat-libelle">Lignes</span>
            </div>
          </section>

          {/* Informations */}
          <section className="card" aria-labelledby="titre-infos-commande">
            <h2 id="titre-infos-commande" className="carte-titre">Informations</h2>

            <dl className="commande-resume">
              <div>
                <dt>Coopérative</dt>
                <dd>{detail.commande.nomCoop}</dd>
              </div>
              <div>
                <dt>Statut</dt>
                <dd>
                  <span className={`badge ${CLASSES[detail.commande.statutCommande]}`}>
                    {LIBELLES[detail.commande.statutCommande]}
                  </span>
                </dd>
              </div>
              <div>
                <dt>Paiement</dt>
                <dd>
                  <span className={`badge ${detail.commande.dateConfirmationPaiement ? 'livree' : 'attente'}`}>
                    {detail.commande.statutPaiement !== 'PAYE'
                      ? 'Non payé'
                      : detail.commande.dateConfirmationPaiement
                        ? 'Payé et confirmé'
                        : 'Payé, à confirmer'}
                  </span>
                </dd>
              </div>
              <div>
                <dt>Acceptée le</dt>
                <dd>{formaterDate(detail.commande.dateAcceptation)}</dd>
              </div>
              <div>
                <dt>Livrée le</dt>
                <dd>{formaterDate(detail.commande.dateLivraison)}</dd>
              </div>
            </dl>

          </section>

          {/* Paiement : responsable uniquement, tant que la réception n'est pas confirmée */}
          {peutPayer && !detail.commande.dateConfirmationPaiement && (
            <section className="card" aria-labelledby="titre-paiement">
              <h2 id="titre-paiement" className="carte-titre">Paiement</h2>

              <div className="commande-paiement">
                <div className="filtre">
                  <label htmlFor="paiement-statut" className="filtre-label">Statut de paiement</label>
                  <select
                    id="paiement-statut"
                    className="filtre-champ"
                    value={paiement}
                    onChange={(e) => setPaiement(e.target.value as 'PAYE' | 'NON_PAYE')}
                  >
                    <option value="NON_PAYE">Non payé</option>
                    <option value="PAYE">Payé</option>
                  </select>
                </div>

                <div className="filtre">
                  <span className="filtre-label filtre-label-vide" aria-hidden="true">Action</span>
                  <button
                    type="button"
                    className="btn-primary commande-bouton-pleine"
                    disabled={envoi}
                    onClick={enregistrerPaiement}
                  >
                    <Wallet size={16} aria-hidden="true" />
                    Enregistrer le paiement
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* Confirmation de réception : président uniquement */}
          {peutConfirmerReception && (
            <section className="card" aria-labelledby="titre-reception">
              <h2 id="titre-reception" className="carte-titre">Réception du paiement</h2>
              <p className="inscription-intro">
                Le responsable a marqué ce paiement comme effectué. Confirmez sa réception : la facture sera
                envoyée automatiquement au responsable.
              </p>
              <div className="commande-actions">
                <button type="button" className="btn-primary" disabled={envoi} onClick={confirmerReception}>
                  <Check size={16} aria-hidden="true" />
                  Confirmer la réception du paiement
                </button>
              </div>
            </section>
          )}

          {/* Lignes de la commande */}
          <section className="card" aria-labelledby="titre-lignes-commande">
            <div className="carte-entete">
              <h2 id="titre-lignes-commande" className="carte-titre">Lignes de la commande</h2>
            </div>

            <div className="table-wrap">
              <table className="table commande-table">
                <caption className="sr-only">Lignes de la commande, avec les quantités et les montants</caption>
                <thead>
                  <tr>
                    <th scope="col">Produit</th>
                    <th scope="col">Membre producteur</th>
                    <th scope="col">Lieu</th>
                    <th scope="col">Date de récolte</th>
                    <th scope="col" className="col-num">Demandée</th>
                    <th scope="col" className="col-num">Disponible</th>
                    <th scope="col" className="col-num">Confirmée</th>
                    <th scope="col" className="col-num">Prix (Ar/kg)</th>
                    <th scope="col" className="col-num">Montant</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.lignes.map((l) => (
                    <tr key={l.idLigneCommande}>
                      <td className="col-fort">{l.nomProduit}</td>
                      <td>{`${l.prenomMembre ?? ''} ${l.nomMembre ?? ''}`.trim()}</td>
                      <td>
                        {l.communeMembre}
                        <small className="app-code">
                          {l.districtMembre} · {l.fokotanyMembre}
                        </small>
                      </td>
                      <td>{formaterDate(l.dateRecolte)}</td>
                      <td className="col-num">{formaterKg(l.quantiteDemandee)}</td>
                      <td className="col-num">{formaterKg(l.quantiteRestanteRecolte)}</td>
                      <td className="col-num">
                        {peutTraiter ? (
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            className="filtre-champ commande-saisie"
                            aria-label={`Quantité confirmée pour ${l.nomProduit}`}
                            value={saisie[l.idLigneCommande] ?? ''}
                            onChange={(e) =>
                              setSaisie((s) => ({ ...s, [l.idLigneCommande]: e.target.value }))
                            }
                          />
                        ) : (
                          formaterKg(l.quantiteConfirmee)
                        )}
                      </td>
                      <td className="col-num">{formaterAr(l.prixUnitaire)}</td>
                      <td className="col-num">
                        <strong>{formaterAr(montantLigne(l))}</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={8}>Total</td>
                    <td className="col-num">{formaterAr(montantAffiche)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {(peutTraiter || peutAnnuler) && (
              <div className="commande-actions">
                {peutAnnuler && (
                  <button type="button" className="btn-danger" disabled={envoi} onClick={annuler}>
                    <XCircle size={16} aria-hidden="true" />
                    Annuler la commande
                  </button>
                )}
                {peutTraiter && (
                  <>
                    <button type="button" className="btn-danger" disabled={envoi} onClick={refuser}>
                      <XCircle size={16} aria-hidden="true" />
                      Refuser
                    </button>
                    <button type="button" className="btn-primary" disabled={envoi} onClick={accepter}>
                      <Check size={16} aria-hidden="true" />
                      {envoi ? 'Traitement…' : 'Accepter la commande'}
                    </button>
                  </>
                )}
              </div>
            )}
          </section>
        </>
      )}
    </AppLayout>
  );
}