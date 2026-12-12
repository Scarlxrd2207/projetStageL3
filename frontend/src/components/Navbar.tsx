import { useCallback, useEffect, useState } from 'react';
import { NavLink, Link, useNavigate } from 'react-router-dom';
import {
  Building2,
  ShoppingCart,
  Warehouse,
  Truck,
  Users,
  Sprout,
  MessageSquare,
  LogOut,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import ClocheNotifications from './ClocheNotifications';
import PanierBouton from './PanierBouton';
import { lireSession, effacerSession } from '../utils/session';
import { getCompteurs } from '../services/notification.service';
import type { Compteurs } from '../services/notification.service';
import { deconnecterTempsReel } from '../services/socket';
import { useMaj } from '../hooks/useTempsReel';
import '../styles/navbar.css';

type Lien = {
  to: string;
  label: string;
  Icone: LucideIcon;
  compteur?: keyof Compteurs;
};

const liensResponsable: Lien[] = [
  { to: '/cooperatives', label: 'Coopératives', Icone: Building2 },
  { to: '/commandes', label: 'Commandes', Icone: ShoppingCart, compteur: 'commandes' },
  { to: '/stock', label: 'Stock', Icone: Warehouse },
  { to: '/livraisons', label: 'Livraisons', Icone: Truck, compteur: 'livraisons' },
];

const liensPresident: Lien[] = [
  { to: '/membres', label: 'Membres', Icone: Users },
  { to: '/recoltes', label: 'Récoltes', Icone: Sprout },
  { to: '/stock', label: 'Stock', Icone: Warehouse },
  { to: '/commandes', label: 'Commandes reçues', Icone: ShoppingCart, compteur: 'commandes' },
  { to: '/livraisons', label: 'Livraisons', Icone: Truck, compteur: 'livraisons' },
];

const COMPTEURS_VIDES: Compteurs = { commandes: 0, messages: 0, livraisons: 0 };

function nomAccessible(label: string, n: number): string {
  if (n <= 0) return label;
  return `${label}, ${n} nouveauté${n > 1 ? 's' : ''}`;
}

export default function Navbar() {
  const navigate = useNavigate();
  const session = lireSession();
  const [compteurs, setCompteurs] = useState<Compteurs>(COMPTEURS_VIDES);

  const liens: Lien[] =
    session?.role === 'RESPONSABLE'
      ? liensResponsable
      : session?.role === 'PRESIDENT'
        ? liensPresident
        : [];

  const tous: Lien[] = session
    ? [...liens, { to: '/messages', label: 'Messages', Icone: MessageSquare, compteur: 'messages' }]
    : liens;

  const charger = useCallback(() => {
    if (!session) return;
    getCompteurs().then(setCompteurs).catch(() => {});
  }, [session]);

  useEffect(() => {
    charger();
    const minuterie = setInterval(charger, 30000);
    window.addEventListener('focus', charger);
    return () => {
      clearInterval(minuterie);
      window.removeEventListener('focus', charger);
    };
  }, [charger]);

  useMaj(charger);

  function deconnexion() {
    if (!window.confirm('Voulez-vous vraiment vous déconnecter ?')) return;
    deconnecterTempsReel();
    effacerSession();
    navigate('/login');
  }

  return (
    <header className="nv-entete">
      <nav className="nv" aria-label="Navigation principale">
        <Link to="/" className="nv-logo">
          SOAM
        </Link>

        <ul className="nv-liens">
          {tous.map(({ to, label, Icone, compteur }) => {
            const n = compteur ? compteurs[compteur] : 0;
            return (
              <li key={to}>
                <NavLink
                  to={to}
                  className={({ isActive }) => `nv-lien ${isActive ? 'actif' : ''}`}
                  aria-label={nomAccessible(label, n)}
                >
                  <Icone size={17} aria-hidden="true" />
                  <span className="nv-texte">{label}</span>
                  {n > 0 && (
                    <span className="nv-pastille" aria-hidden="true">
                      {n > 9 ? '9+' : n}
                    </span>
                  )}
                </NavLink>
              </li>
            );
          })}
        </ul>

        {session && (
          <div className="nv-actions">
            <div className="nv-outil">
              <PanierBouton />
            </div>
            <div className="nv-outil">
              <ClocheNotifications />
            </div>
            <button type="button" className="nv-sortie" onClick={deconnexion}>
              <LogOut size={17} aria-hidden="true" />
              <span className="nv-texte">Déconnexion</span>
            </button>
          </div>
        )}
      </nav>
    </header>
  );
}