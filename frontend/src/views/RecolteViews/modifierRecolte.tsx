import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Info } from 'lucide-react';
import AppLayout from '../../components/AppLayout';
import FormulaireRecolte from '../../components/FormulaireRecolte';
import type { ValeursRecolte } from '../../components/FormulaireRecolte';
import { getRecolte, modifierRecolte } from '../../services/recolte.service';
import type { DonneesRecolte, Recolte } from '../../services/recolte.service';
import { getCooperativesFiltrees } from '../../services/cooperative.service';
import type { Cooperative } from '../../services/cooperative.service';
import { getProduits } from '../../services/produit.service';
import type { Produit } from '../../services/produit.service';
import '../../styles/dashboard.css';
import '../CoopViews/cooperative.css';
import './recolte.css';

// 1500 devient "1 500 kg"
function formaterKg(n: number): string {
  return `${Number(n).toLocaleString('fr-FR')} kg`;
}

export default function ModifierRecolte() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [recolte, setRecolte] = useState<Recolte | null>(null);
  const [cooperatives, setCooperatives] = useState<Cooperative[]>([]);
  const [produits, setProduits] = useState<Produit[]>([]);
  const [erreurChargement, setErreurChargement] = useState('');

  useEffect(() => {
    if (!id) return;
    getRecolte(id)
      .then(setRecolte)
      .catch(() => setErreurChargement('La récolte est introuvable. Retournez à la liste et réessayez.'));
  }, [id]);

  useEffect(() => {
    getCooperativesFiltrees({}).then(setCooperatives).catch(() => {});
    getProduits().then(setProduits).catch(() => {});
  }, []);

  // Valeurs de départ, prises dans la récolte chargée
  const initial: ValeursRecolte | null = recolte
    ? {
        idCoop: recolte.idCoop,
        idMembre: recolte.idMembre,
        idProduit: recolte.idProduit,
        dateRecolte: recolte.dateRecolte,
        quantiteDeclaree: String(recolte.quantiteDeclaree),
      }
    : null;

  // Quantité déjà commandée : la quantité déclarée ne peut pas descendre en dessous
  const dejaCommande = recolte ? Number(recolte.quantiteDeclaree) - Number(recolte.quantiteRestante) : 0;

  // Renvoie null si la modification réussit, sinon le message d'erreur du formulaire
  async function enregistrer(d: DonneesRecolte): Promise<string | null> {
    if (!id) return 'Récolte introuvable';
    try {
      await modifierRecolte(id, {
        dateRecolte: d.dateRecolte,
        quantiteDeclaree: d.quantiteDeclaree,
      });
      navigate('/recoltes', {
        state: { message: 'La récolte a été modifiée.' },
      });
      return null;
    } catch (err: any) {
      return err?.response?.data?.message ?? 'La modification a échoué. Vérifiez les informations, puis réessayez.';
    }
  }

  const boutonRetour = (
    <Link to="/recoltes" className="btn-lien" aria-label="Revenir à la liste des récoltes">
      <ArrowLeft size={16} aria-hidden="true" />
      Retour
    </Link>
  );

  return (
    <AppLayout titre="Modifier la récolte" actionEntete={boutonRetour}>
      <div className="inscription">
        {erreurChargement && (
          <div className="dash-alerte erreur" role="alert">
            <AlertCircle size={18} aria-hidden="true" />
            <span className="dash-alerte-texte">{erreurChargement}</span>
          </div>
        )}

        {!erreurChargement && !initial && (
          <div className="dash-chargement" role="status">
            <span className="dash-spinner" aria-hidden="true" />
            <span>Chargement de la récolte…</span>
          </div>
        )}

        {initial && (
          <>
            <p className="inscription-intro">
              Vous pouvez modifier la date et la quantité déclarée. Le membre, le produit et la coopérative ne se modifient pas.
            </p>

            {dejaCommande > 0 && (
              <div className="recolte-info" role="note">
                <Info size={18} aria-hidden="true" />
                <span>
                  {formaterKg(dejaCommande)} ont déjà été commandés. La quantité déclarée ne peut pas descendre en
                  dessous de ce montant.
                </span>
              </div>
            )}

            <section className="card inscription-carte" aria-labelledby="titre-formulaire-modif-recolte">
              <h2 id="titre-formulaire-modif-recolte" className="carte-titre">Informations de la récolte</h2>

              <FormulaireRecolte
                initial={initial}
                cooperatives={cooperatives}
                produits={produits}
                coopVerrouillee
                modeEdition
                libelleBouton="Enregistrer les modifications"
                onSubmit={enregistrer}
                onAnnuler={() => navigate('/recoltes')}
              />
            </section>
          </>
        )}
      </div>
    </AppLayout>
  );
}