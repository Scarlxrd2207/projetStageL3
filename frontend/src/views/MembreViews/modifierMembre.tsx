import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import AppLayout from '../../components/AppLayout';
import Alerte from '../../components/Alerte';
import FormulaireMembre from '../../components/FormulaireMembre';
import { getMembre, modifierMembre } from '../../services/membre.service';
import type { DonneesMembre, Membre } from '../../services/membre.service';
import { getCooperative } from '../../services/cooperative.service';
import type { Cooperative } from '../../services/cooperative.service';
import '../../styles/dashboard.css';
import '../CoopViews/cooperative.css';
import './membre.css';

export default function ModifierMembre() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [membre, setMembre] = useState<Membre | null>(null);
  const [coop, setCoop] = useState<Cooperative | null>(null);
  const [erreurChargement, setErreurChargement] = useState('');
  const [chargement, setChargement] = useState(true);

  function chargerMembre() {
    if (!id) return;
    setChargement(true);
    setErreurChargement('');
    getMembre(id)
      .then(setMembre)
      .catch(() => setErreurChargement('Le membre est introuvable. Revenez à la liste et réessayez.'))
      .finally(() => setChargement(false));
  }

  useEffect(() => {
    chargerMembre();
  }, [id]);

  // La coopérative du membre sert à afficher son district et sa commune
  useEffect(() => {
    if (!membre) return;
    getCooperative(membre.idCoop)
      .then(setCoop)
      .catch(() => setErreurChargement('La coopérative du membre n’a pas pu être chargée.'));
  }, [membre]);

  // Renvoie null si la modification réussit, sinon le message d'erreur à afficher dans le formulaire
  async function enregistrer(d: DonneesMembre): Promise<string | null> {
    if (!id) return 'Membre introuvable';
    try {
      await modifierMembre(id, d);
      navigate('/membres', {
        state: { message: `Les informations de ${d.prenomMembre} ${d.nomMembre} ont été modifiées.` },
      });
      return null;
    } catch (err: any) {
      return err?.response?.data?.message ?? 'La modification a échoué. Vérifiez les informations, puis réessayez.';
    }
  }

  const boutonRetour = (
    <Link to="/membres" className="btn-lien" aria-label="Revenir à la liste des membres">
      <ArrowLeft size={16} aria-hidden="true" />
      Retour
    </Link>
  );

  const nomComplet = membre ? `${membre.prenomMembre ?? ''} ${membre.nomMembre ?? ''}`.trim() : '';

  return (
    <AppLayout titre={nomComplet ? `Modifier ${nomComplet}` : 'Modifier le membre'} actionEntete={boutonRetour}>
      <div className="inscription">
        {erreurChargement && (
          <Alerte type="erreur">
            {erreurChargement}{' '}
            <button type="button" className="btn-lien" onClick={chargerMembre}>
              Réessayer
            </button>
          </Alerte>
        )}

        {chargement && (
          <div className="dash-chargement" role="status">
            <span className="dash-spinner" aria-hidden="true" />
            <span>Chargement du membre…</span>
          </div>
        )}

        {membre && coop && (
          <>
            <p className="inscription-intro">
              Vous pouvez modifier le nom, le téléphone et le fokontany. La coopérative ne se modifie pas.
            </p>

            <section className="card inscription-carte" aria-labelledby="titre-formulaire-modif-membre">
              <h2 id="titre-formulaire-modif-membre" className="carte-titre">Informations du membre</h2>

              <FormulaireMembre
                initial={{
                  nomMembre: membre.nomMembre,
                  prenomMembre: membre.prenomMembre,
                  telephoneMembre: membre.telephoneMembre ?? '',
                  fokotanyMembre: membre.fokotanyMembre,
                  idCoop: membre.idCoop,
                }}
                cooperatives={[coop]}
                coopVerrouillee
                libelleBouton="Enregistrer les modifications"
                onSubmit={enregistrer}
                onAnnuler={() => navigate('/membres')}
              />
            </section>
          </>
        )}
      </div>
    </AppLayout>
  );
}