import type { ReactNode } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

type Type = 'succes' | 'erreur' | 'avertissement' | 'info';

const ICONES = {
  succes: CheckCircle2,
  erreur: AlertCircle,
  avertissement: AlertTriangle,
  info: Info,
} as const;

type Props = {
  type?: Type;
  titre?: string;
  children: ReactNode;
  onFermer?: () => void;
};

export default function Alerte({ type = 'info', titre, children, onFermer }: Props) {
  const Icone = ICONES[type];

  // Une erreur est annoncée immédiatement ; les autres messages sont annoncés poliment
  const role = type === 'erreur' ? 'alert' : 'status';

  return (
    <div className={`alerte alerte-${type}`} role={role}>
      <Icone size={18} aria-hidden="true" className="alerte-icone" />

      <div className="alerte-corps">
        {titre && <strong className="alerte-titre">{titre}</strong>}
        <div>{children}</div>
      </div>

      {onFermer && (
        <button
          type="button"
          className="alerte-fermer"
          onClick={onFermer}
          aria-label="Fermer le message"
        >
          <X size={16} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}