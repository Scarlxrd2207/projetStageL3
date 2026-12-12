import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Loader2 } from 'lucide-react';
import AppLayout from '../../components/AppLayout';
import FormulaireCoop from '../../components/FormulaireCoop';
import { creerCooperative } from '../../services/cooperative.service';
import type { DonneesCooperative } from '../../services/cooperative.service';
import '../../styles/dashboard.css';
import './cooperative.css';

// Date du jour au format AAAA-MM-JJ, pour le champ date
const aujourdhui = (): string => new Date().toISOString().slice(0, 10);

export default function AjouterCoop() {
  const navigate = useNavigate();
  const [erreur, setErreur] = useState('');
  const [envoi, setEnvoi] = useState(false);

  // Retourne null si l'enregistrement a réussi, sinon le message d'erreur à afficher
  async function enregistrer(d: DonneesCooperative): Promise<string | null> {
    setErreur('');
    setEnvoi(true);
    try {
      await creerCooperative(d);
      // Le message est transmis à la liste, qui l'affiche après la redirection
      navigate('/cooperatives', {
        state: { message: `La coopérative « ${d.nomCoop} » a été inscrite.` },
      });
      return null;
    } catch (err: any) {
      const texte =
        err?.response?.data?.message ??
        'L’inscription n’a pas pu être enregistrée. Vérifiez votre connexion, puis réessayez.';
      setErreur(texte);
      return texte;
    } finally {
      setEnvoi(false);
    }
  }

  const boutonRetour = (
    <Link to="/cooperatives" className="btn-lien" aria-label="Revenir à la liste des coopératives">
      <ArrowLeft size={16} aria-hidden="true" />
      Retour
    </Link>
  );

  return (
    <AppLayout titre="Inscrire une coopérative" actionEntete={boutonRetour}>
      <div className="inscription">
        <p className="inscription-intro">
          Renseignez les informations de la coopérative. Les champs marqués d’un astérisque sont obligatoires.
          Le président pourra être ajouté ensuite, depuis la liste des coopératives.
        </p>

        {erreur && (
          <div className="dash-alerte erreur" role="alert">
            <AlertCircle size={18} aria-hidden="true" />
            <span className="dash-alerte-texte">{erreur}</span>
          </div>
        )}

        <section className="card inscription-carte" aria-labelledby="titre-formulaire">
          <h2 id="titre-formulaire" className="carte-titre">Informations de la coopérative</h2>

          <FormulaireCoop
            initial={{
              nomCoop: '',
              districtCoop: '',
              communeCoop: '',
              fokotanyCoop: '',
              dateAdhesion: aujourdhui(),
            }}
            libelleBouton="Inscrire la coopérative"
            onSubmit={enregistrer}
            onAnnuler={() => navigate('/cooperatives')}
          />

          {envoi && (
            <p className="inscription-envoi" role="status" aria-live="polite">
              <Loader2 size={16} className="inscription-tourne" aria-hidden="true" />
              Enregistrement en cours…
            </p>
          )}
        </section>
      </div>
    </AppLayout>
  );
}