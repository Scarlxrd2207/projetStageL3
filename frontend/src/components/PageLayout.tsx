import type { ReactNode } from 'react';
import Sidebar from './Sidebar';

export default function PageLayout({ children }: { children: ReactNode }) {
  return (
    <div className="dash">
      <a href="#contenu" className="lien-evitement">Aller au contenu</a>
      <Sidebar />
      <main id="contenu" className="dash-main" tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}