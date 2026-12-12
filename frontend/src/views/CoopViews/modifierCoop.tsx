import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Sidebar from '../../components/Sidebar';
import FormulaireCoop from '../../components/FormulaireCoop';
import { getCooperative, modifierCooperative } from '../../services/cooperative.service';
import type { Cooperative, DonneesCooperative } from '../../services/cooperative.service';
import '../../styles/dashboard.css';

export default function ModifierCoop() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [coop, setCoop] = useState<Cooperative | null>(null);
  const [erreurChargement, setErreurChargement] = useState('');

  useEffect(() => {
    if (!id) return;
    getCooperative(id)
      .then(setCoop)
      .catch(() => setErreurChargement('Coopérative introuvable'));
  }, [id]);

  async function enregistrer(d: DonneesCooperative): Promise<string | null> {
    try {
      await modifierCooperative(id!, d);
      navigate('/cooperatives');
      return null;
    } catch (err: any) {
      return err?.response?.data?.message ?? 'Serveur inaccessible';
    }
  }

  return (
    <div className="dash">
      <Sidebar />
      <main className="dash-main">
        <header className="dash-header">
          <h1>Modifier la coopérative</h1>
        </header>
        <section className="card">
          {erreurChargement && <p style={{ color: '#ef4444' }}>{erreurChargement}</p>}
          {!erreurChargement && !coop && <p>Chargement...</p>}
          {coop && (
            <FormulaireCoop
              initial={{
                nomCoop: coop.nomCoop,
                districtCoop: coop.districtCoop,
                communeCoop: coop.communeCoop,
                fokotanyCoop: coop.fokotanyCoop,
                dateAdhesion: String(coop.dateAdhesion).slice(0, 10),
              }}
              libelleBouton="Enregistrer les modifications"
              onSubmit={enregistrer}
              onAnnuler={() => navigate('/cooperatives')}
            />
          )}
        </section>
      </main>
    </div>
  );
}