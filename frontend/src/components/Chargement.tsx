import type { ReactNode } from 'react';

export default function Chargement({ children = 'Chargement…' }: { children?: ReactNode }) {
  return (
    <div className="chargement" role="status" aria-live="polite">
      {children}
    </div>
  );
}