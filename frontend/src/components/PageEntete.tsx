import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

type Props = {
  titre: string;
  sousTitre?: string;
  retour?: { to: string; libelle: string };
  actions?: ReactNode;
};

export default function PageEntete({ titre, sousTitre, retour, actions }: Props) {
  const navigate = useNavigate();

  return (
    <header className="page-entete">
      <div>
        {retour && (
          <button type="button" className="btn-secondaire" onClick={() => navigate(retour.to)} style={{ marginBottom: 12 }}>
            <ArrowLeft size={16} aria-hidden="true" /> {retour.libelle}
          </button>
        )}
        <h1>{titre}</h1>
        {sousTitre && <p className="page-sous-titre">{sousTitre}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  );
}