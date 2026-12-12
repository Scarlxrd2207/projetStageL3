import { Users, Sprout, Warehouse, ShoppingCart, Truck, CreditCard, RotateCw } from 'lucide-react';
import AppLayout from '../../components/AppLayout';
import {
  AlerteErreur,
  CarteIndicateur,
  Chargement,
  TableauCommandes,
} from '../../components/ElementsDashboard';
import { getDashboardPresident } from '../../services/dashboard.service';
import { useDonneesDashboard } from '../../hooks/useDonneesDashboard';
import { formaterKg } from '../../utils/formats';
import '../../styles/dashboard.css';

function BarreActualisation({
  sousTitre,
  majA,
  enCours,
  onActualiser,
}: {
  sousTitre: string;
  majA: Date | null;
  enCours: boolean;
  onActualiser: () => void;
}) {
  const heure = majA?.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

  return (
    <div className="dash-entete-page">
      <p className="dash-soustitre">{sousTitre}</p>
      <div className="dash-actualisation">
        <span className="dash-maj" aria-live="polite">
          {enCours ? 'Actualisation…' : heure ? `Mis à jour à ${heure}` : ''}
        </span>
        <button type="button" className="btn-lien" onClick={onActualiser} disabled={enCours}>
          <RotateCw size={14} aria-hidden="true" />
          Actualiser
        </button>
      </div>
    </div>
  );
}

export default function DashboardPresident() {
  const { donnees, erreur, enCours, majA, charger } = useDonneesDashboard(getDashboardPresident);

  return (
    <AppLayout titre="Tableau de bord">
      <BarreActualisation
        sousTitre="Suivi de vos membres, récoltes, stock et commandes"
        majA={majA}
        enCours={enCours}
        onActualiser={charger}
      />

      {erreur && <AlerteErreur message={erreur} onReessayer={charger} />}

      {!donnees && !erreur && <Chargement />}

      {donnees && (
        <>
          {/* Six chiffres clés, sur trois colonnes */}
          <section className="kpi-grid kpi-grid-3" aria-label="Indicateurs clés">
            <CarteIndicateur
              libelle="Membres actifs"
              valeur={String(donnees.indicateurs.membresActifs)}
              Icone={Users}
              vers="/membres"
            />
            <CarteIndicateur
              libelle="Récoltes déclarées"
              valeur={String(donnees.indicateurs.recoltes)}
              Icone={Sprout}
              vers="/recoltes"
            />
            <CarteIndicateur
              libelle="Stock disponible"
              valeur={formaterKg(donnees.indicateurs.stockKg)}
              Icone={Warehouse}
              vers="/stock"
            />
            <CarteIndicateur
              libelle="Commandes à traiter"
              valeur={String(donnees.indicateurs.commandesAttente)}
              Icone={ShoppingCart}
              vers="/commandes"
              aTraiter={donnees.indicateurs.commandesAttente > 0}
            />
            <CarteIndicateur
              libelle="Livraisons en cours"
              valeur={String(donnees.indicateurs.livraisonsEnCours)}
              Icone={Truck}
              vers="/livraisons"
            />
            <CarteIndicateur
              libelle="Paiements en attente"
              valeur={String(donnees.indicateurs.paiementsEnAttente)}
              Icone={CreditCard}
              vers="/commandes"
              aTraiter={donnees.indicateurs.paiementsEnAttente > 0}
            />
          </section>

          <TableauCommandes
            titre="Dernières commandes reçues"
            messageVide="Aucune commande reçue."
            commandes={donnees.commandes}
          />
        </>
      )}
    </AppLayout>
  );
}