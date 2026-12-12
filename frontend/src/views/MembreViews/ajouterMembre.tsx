import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import AppLayout from '../../components/AppLayout';
import Alerte from '../../components/Alerte';
import FormulaireMembre from '../../components/FormulaireMembre';
import { creerMembre } from '../../services/membre.service';
import type { DonneesMembre } from '../../services/membre.service';
import { getCooperativesFiltrees } from '../../services/cooperative.service';
import type { Cooperative } from '../../services/cooperative.service';
import { lireSession } from '../../utils/session';
import '../../styles/dashboard.css';
import '../CoopViews/cooperative.css';
import './membre.css';

export default function AjouterMembre() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const session = lireSession();
  const estPresident = session?.role === 'PRESIDENT';

  // Président : sa coopérative est imposée. Responsable : celle de l'adresse, ou à choisir.
  const coopInitiale = estPresident ? (session?.idCoop ?? '') : (params.get('idCoop') ?? '');

  const [cooperatives, setCooperatives] = useState<Cooperative[]>([]);
  const [erreurChargement, setErreurChargement] = useState('');
  const [chargement, setChargement] = useState(true);

  useEffect(() => {
    let actif = true;
    getCooperativesFiltrees({})
      .then((liste) => {
        if (actif) setCooperatives(liste.filter((c) => c.inscrite === 'Oui'));
      })
      .catch(() => {
        if (actif) setErreurChargement('Les coopératives n’ont pas pu être chargées. Vérifiez votre connexion.');
      })
      .finally(() => {
        if (actif) setChargement(false);
      });
    return () => {
      actif = false;
    };
  }, []);

  // Renvoie null si l'ajout réussit, sinon le message d'erreur à afficher dans le formulaire
  async function enregistrer(d: DonneesMembre): Promise<string | null> {
    try {
      await creerMembre(d);
      navigate('/membres', {
        state: { message: `${d.prenomMembre} ${d.nomMembre} a été ajouté.` },
      });
      return null;
    } catch (err: any) {
      return err?.response?.data?.message ?? 'L’ajout du membre a échoué. Vérifiez les informations, puis réessayez.';
    }
  }

  const boutonRetour = (
    <Link to="/membres" className="btn-lien" aria-label="Revenir à la liste des membres">
      <ArrowLeft size={16} aria-hidden="true" />
      Retour
    </Link>
  );

  return (
    <AppLayout titre="Ajouter un membre" actionEntete={boutonRetour}>
      <div className="inscription">
        <p className="inscription-intro">
          Renseignez l’identité du membre et son lieu de résidence. Le membre pourra ensuite déclarer ses récoltes.
          {estPresident && ' Votre coopérative est choisie automatiquement.'}
        </p>

        {erreurChargement && <Alerte type="erreur">{erreurChargement}</Alerte>}

        {chargement && (
          <div className="dash-chargement" role="status">
            <span className="dash-spinner" aria-hidden="true" />
            <span>Chargement des coopératives…</span>
          </div>
        )}

        {!chargement && (
          <section className="card inscription-carte" aria-labelledby="titre-formulaire-membre">
            <h2 id="titre-formulaire-membre" className="carte-titre">Informations du membre</h2>

            <FormulaireMembre
              initial={{
                nomMembre: '',
                prenomMembre: '',
                telephoneMembre: '',
                fokotanyMembre: '',
                idCoop: coopInitiale,
              }}
              cooperatives={cooperatives}
              coopVerrouillee={estPresident}
              libelleBouton="Ajouter le membre"
              onSubmit={enregistrer}
              onAnnuler={() => navigate('/membres')}
            />
          </section>
        )}
      </div>
    </AppLayout>
  );
}