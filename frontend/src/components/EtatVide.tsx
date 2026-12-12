import type { ReactNode } from 'react';

type Props = {
  icone?: ReactNode;
  titre: string;
  texte?: string;
  children?: ReactNode;
};

export default function EtatVide({ icone, titre, texte, children }: Props) {
  return (
    <div className="etat-vide">
      {icone}
      <h3>{titre}</h3>
      {texte && <p>{texte}</p>}
      {children && <div style={{ marginTop: 16 }}>{children}</div>}
    </div>
  );
}