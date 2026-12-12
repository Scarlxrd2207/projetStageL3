   import { useState } from 'react';
import { Wheat } from 'lucide-react';

type Props = {
  taille?: 'petit' | 'grand';
};

// Hauteur du logo selon l'emplacement : barre de travail (petit) ou page de connexion (grand)
const HAUTEUR = { petit: 36, grand: 96 } as const;

export default function Logo({ taille = 'petit' }: Props) {
  const [absent, setAbsent] = useState(false);
  const hauteur = HAUTEUR[taille];

  // Si le fichier manque, on affiche le nom de l'application plutôt qu'une image cassée
  if (absent) {
    return (
      <span
        aria-label="SOAM"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          fontWeight: 800,
          fontSize: hauteur * 0.5,
          color: 'var(--vert-soam)',
        }}
      >
        <Wheat size={hauteur * 0.7} />
        SOAM
      </span>
    );
  }

  return (
    <img
      src="/logo-soam.jpg"
      alt="Logo SOAM"
      onError={() => setAbsent(true)}
      style={{ height: hauteur, width: 'auto', display: 'block' }}
    />
  );
}