import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import AppLayout from '../../components/AppLayout';
import FormulaireProduit from '../../components/FormulaireProduit';
import { creerProduit } from '../../services/produit.service';
import type { DonneesProduit } from '../../services/produit.service';
import '../../styles/dashboard.css';
import '../CoopViews/cooperative.css';
import './produit.css';

// Message renvoyé par le serveur, ou un message par défaut
function messageErreur(err: unknown, defaut: string): string {
  const e = err as { response?: { data?: { message?: string } } };
  return e.response?.data?.message ?? defaut;
}

export default function AjouterProduit() {
  const navigate = useNavigate();

  // Renvoie null si l'ajout réussit, sinon le message d'erreur à afficher dans le formulaire
  async function enregistrer(d: DonneesProduit): Promise<string | null> {
    try {
      await creerProduit(d);
      navigate('/produits', {
        state: { message: `Le produit « ${d.nomProduit} » a été ajouté.` },
      });
      return null;
    } catch (err) {
      return messageErreur(err, 'L’ajout du produit a échoué. Vérifiez les informations, puis réessayez.');
    }
  }

  const boutonRetour = (
    <Link to="/produits" className="btn-lien" aria-label="Revenir à la liste des produits">
      <ArrowLeft size={16} aria-hidden="true" />
      Retour
    </Link>
  );

  return (
    <AppLayout titre="Ajouter un produit" actionEntete={boutonRetour}>
      <div className="inscription">
        <p className="inscription-intro">
          Renseignez le nom du produit et son prix au kilogramme. Le prix peut être saisi avec une virgule ou un point.
        </p>

        <section className="card inscription-carte" aria-labelledby="titre-formulaire-produit">
          <h2 id="titre-formulaire-produit" className="carte-titre">Informations du produit</h2>

          <FormulaireProduit
            initial={{ nomProduit: '', prixUnitaire: '' }}
            libelleBouton="Ajouter le produit"
            onSubmit={enregistrer}
            onAnnuler={() => navigate('/produits')}
          />
        </section>
      </div>
    </AppLayout>
  );
}