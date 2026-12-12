import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Inbox } from 'lucide-react';
import AppLayout from '../../components/AppLayout';
import FormulaireRecolte from '../../components/FormulaireRecolte';
import type { ValeursRecolte } from '../../components/FormulaireRecolte';
import { creerRecolte } from '../../services/recolte.service';
import type { DonneesRecolte } from '../../services/recolte.service';
import { getCooperativesFiltrees } from '../../services/cooperative.service';
import type { Cooperative } from '../../services/cooperative.service';
import { getProduits } from '../../services/produit.service';
import type { Produit } from '../../services/produit.service';
import { dateAujourdhui } from '../../utils/dates';
import { lireSession } from '../../utils/session';
import '../../styles/dashboard.css';
import '../CoopViews/cooperative.css';
import './recolte.css';

export default function AjouterRecolte() {
  const navigate = useNavigate();
  const session = lireSession();
  const estPresident = session?.role === 'PRESIDENT';

  const [cooperatives, setCooperatives] = useState<Cooperative[]>([]);
  const [produits, setProduits] = useState<Produit[]>([]);
  const [erreurCoop, setErreurCoop] = useState('');
  const [erreurProduits, setErreurProduits] = useState('');
  const [chargement, setChargement] = useState(true);

  useEffect(() => {
    let actif = true;

    Promise.allSettled([getCooperativesFiltrees({}), getProduits()]).then(([coops, prods]) => {
      if (!actif) return;

      if (coops.status === 'fulfilled') {
        setCooperatives(coops.value.filter((c) => c.inscrite === 'Oui'));
      } else {
        setErreurCoop('Les coopératives n’ont pas pu être chargées. Vérifiez votre connexion, puis réessayez.');
      }

      if (prods.status === 'fulfilled') {
        setProduits(prods.value);
      } else {
        setErreurProduits('Les produits n’ont pas pu être chargés. Vérifiez votre connexion, puis réessayez.');
      }

      setChargement(false);
    });

    return () => {
      actif = false;
    };
  }, []);

  // Le formulaire n'est affiché que si les deux listes sont disponibles
  const formulairePossible =
    !chargement && !erreurCoop && !erreurProduits && !(estPresident && !session?.idCoop);

  // Président : sa coopérative est imposée. Responsable : il la choisit.
  const initial: ValeursRecolte = {
    idCoop: estPresident ? (session?.idCoop ?? '') : '',
    idMembre: '',
    idProduit: '',
    dateRecolte: dateAujourdhui(),
    quantiteDeclaree: '',
  };

  // Renvoie null si l'ajout réussit, sinon le message d'erreur à afficher dans le formulaire
  async function enregistrer(d: DonneesRecolte): Promise<string | null> {
    try {
      await creerRecolte(d);
      navigate('/recoltes', {
        state: { message: 'La récolte a été déclarée.' },
      });
      return null;
    } catch (err: any) {
      return err?.response?.data?.message ?? 'La déclaration a échoué. Vérifiez les informations, puis réessayez.';
    }
  }

  const boutonRetour = (
    <Link to="/recoltes" className="btn-lien" aria-label="Revenir à la liste des récoltes">
      <ArrowLeft size={16} aria-hidden="true" />
      Retour
    </Link>
  );

  return (
    <AppLayout titre="Déclarer une récolte" actionEntete={boutonRetour}>
      <div className="inscription">
        <p className="inscription-intro">
          Choisissez le membre, le produit et la quantité récoltée. La quantité sera disponible dans le stock de la
          coopérative.
          {estPresident && ' Votre coopérative est choisie automatiquement.'}
        </p>

        {chargement && (
          <div className="dash-chargement" role="status">
            <span className="dash-spinner" aria-hidden="true" />
            <span>Chargement des listes…</span>
          </div>
        )}

        {erreurCoop && (
          <div className="dash-alerte erreur" role="alert">
            <AlertCircle size={18} aria-hidden="true" />
            <span className="dash-alerte-texte">{erreurCoop}</span>
          </div>
        )}

        {erreurProduits && (
          <div className="dash-alerte erreur" role="alert">
            <AlertCircle size={18} aria-hidden="true" />
            <span className="dash-alerte-texte">{erreurProduits}</span>
          </div>
        )}

        {estPresident && !session?.idCoop && (
          <div className="dash-alerte erreur" role="alert">
            <AlertCircle size={18} aria-hidden="true" />
            <span className="dash-alerte-texte">
              Votre compte n’est rattaché à aucune coopérative. Contactez le responsable de la SOAM.
            </span>
          </div>
        )}

        {!chargement && !erreurCoop && !erreurProduits && cooperatives.length === 0 && !estPresident && (
          <div className="dash-vide">
            <Inbox size={32} aria-hidden="true" />
            <p>Aucune coopérative inscrite pour le moment. Inscrivez une coopérative avant de déclarer une récolte.</p>
          </div>
        )}

        {formulairePossible && (
          <section className="card inscription-carte" aria-labelledby="titre-formulaire-recolte">
            <h2 id="titre-formulaire-recolte" className="carte-titre">Informations de la récolte</h2>

            <FormulaireRecolte
              initial={initial}
              cooperatives={cooperatives}
              produits={produits}
              coopVerrouillee={estPresident}
              modeEdition={false}
              libelleBouton="Déclarer la récolte"
              onSubmit={enregistrer}
              onAnnuler={() => navigate('/recoltes')}
            />
          </section>
        )}
      </div>
    </AppLayout>
  );
}