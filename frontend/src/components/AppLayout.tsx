import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Building2,
  UserCog,
  Wheat,
  Warehouse,
  ShoppingCart,
  Truck,
  MessageSquare,
  Users,
  Sprout,
  BarChart3,
  Search,
  Menu,
  X,
  ChevronRight,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import ClocheNotifications from './ClocheNotifications';
import PanierBouton from './PanierBouton';
import Logo from './logo';
import { lireSession } from '../utils/session';
import { getCompteurs } from '../services/notification.service';
import type { Compteurs } from '../services/notification.service';
import { useMaj } from '../hooks/useTempsReel';
import { lireVus, ecrireVus } from '../utils/vu';
import type { Vus } from '../utils/vu';
import { useLangue } from '../context/LangueContext';
import '../styles/layout.css';

type ElementMenu = {
  cle: string;
  to: string;
  Icone: LucideIcon;
  compteur?: keyof Compteurs;
};

const MENU_RESPONSABLE: ElementMenu[] = [
  { cle: 'menu.tableau', to: '/dashboard/responsable', Icone: LayoutDashboard },
  { cle: 'menu.cooperatives', to: '/cooperatives', Icone: Building2 },
  { cle: 'menu.produits', to: '/produits', Icone: Wheat },
  { cle: 'menu.stock', to: '/stock', Icone: Warehouse },
  { cle: 'menu.commandes', to: '/commandes', Icone: ShoppingCart, compteur: 'commandes' },
  { cle: 'menu.livraisons', to: '/livraisons', Icone: Truck, compteur: 'livraisons' },
  { cle: 'menu.messages', to: '/messages', Icone: MessageSquare, compteur: 'messages' },
  { cle: 'menu.statistiques', to: '/statistiques', Icone: BarChart3 },
  { cle: 'menu.presidents', to: '/presidents', Icone: UserCog },
];

const MENU_PRESIDENT: ElementMenu[] = [
  { cle: 'menu.tableau', to: '/dashboard/president', Icone: LayoutDashboard },
  { cle: 'menu.membres', to: '/membres', Icone: Users },
  { cle: 'menu.recoltes', to: '/recoltes', Icone: Sprout },
  { cle: 'menu.statistiques', to: '/statistiques', Icone: BarChart3 },
  { cle: 'menu.stock', to: '/stock', Icone: Warehouse },
  { cle: 'menu.commandesRecues', to: '/commandes', Icone: ShoppingCart, compteur: 'commandes' },
  { cle: 'menu.livraisons', to: '/livraisons', Icone: Truck, compteur: 'livraisons' },
  { cle: 'menu.messages', to: '/messages', Icone: MessageSquare, compteur: 'messages' },
];

// Compteurs suivis dans le navigateur : la pastille disparaît quand la page est ouverte
const CLES_LOCALES: Array<keyof Compteurs> = ['commandes', 'livraisons'];

const COMPTEURS_VIDES: Compteurs = { commandes: 0, messages: 0, livraisons: 0 };

// Recherche affichée dans l'en-tête : la page contrôle sa valeur
export type RechercheEntete = {
  valeur: string;
  onChange: (valeur: string) => void;
  placeholder?: string;
};

type Props = {
  titre: string;
  recherche?: RechercheEntete;
  // Action propre à la page, affichée à gauche du panier (ex. « Ajouter »)
  actionEntete?: ReactNode;
  children: ReactNode;
};

export default function AppLayout({ titre, recherche, actionEntete, children }: Props) {
  const location = useLocation();
  const { t } = useLangue();
  const session = lireSession();
  const idUser = session?.idUser ?? '';
  const estPresident = session?.role === 'PRESIDENT';
  const menu = estPresident ? MENU_PRESIDENT : MENU_RESPONSABLE;
  const initiale = session?.email?.charAt(0).toUpperCase() ?? '?';
  const libelleRole = estPresident
    ? `${t('role.president')} · ${session?.nomCoop ?? session?.idCoop ?? ''}`
    : t('role.responsable');

  const [menuOuvert, setMenuOuvert] = useState(false);
  const [compteurs, setCompteurs] = useState<Compteurs>(COMPTEURS_VIDES);
  const [vus, setVus] = useState<Vus>(() => lireVus(idUser));

  const charger = useCallback(() => {
    getCompteurs().then(setCompteurs).catch(() => {});
  }, []);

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

  // Sur mobile, le menu se referme à chaque changement de page
  useEffect(() => {
    setMenuOuvert(false);
  }, [location.pathname]);

  // Échap referme le menu mobile
  useEffect(() => {
    if (!menuOuvert) return;
    function touche(e: KeyboardEvent) {
      if (e.key === 'Escape') setMenuOuvert(false);
    }
    window.addEventListener('keydown', touche);
    return () => window.removeEventListener('keydown', touche);
  }, [menuOuvert]);

  // Pastilles locales : la page ouverte marque son compteur comme vu
  const cheminCourant = location.pathname;
  useEffect(() => {
    const actif = menu.find((i) => i.compteur && cheminCourant.startsWith(i.to));
    const suivant: Vus = { ...lireVus(idUser) };
    let change = false;

    for (const cle of CLES_LOCALES) {
      const courant = compteurs[cle];
      const vu = suivant[cle] ?? 0;
      const consultee = actif?.compteur === cle;
      if ((consultee && vu !== courant) || vu > courant) {
        suivant[cle] = courant;
        change = true;
      }
    }

    if (change) {
      ecrireVus(idUser, suivant);
      setVus(suivant);
    }
  }, [cheminCourant, compteurs, idUser, menu]);

  const pastilles = useMemo(() => {
    return (cle?: keyof Compteurs): number => {
      if (!cle) return 0;
      if (cle === 'messages') return compteurs.messages;
      return Math.max(0, compteurs[cle] - (vus[cle] ?? 0));
    };
  }, [compteurs, vus]);

  const profilActif = cheminCourant === '/profil';

  return (
    <div className="app-racine">
      <aside
        id="menu-principal"
        className={`app-menu ${menuOuvert ? 'ouvert' : ''}`}
        aria-label={t('menu.navigation')}
      >
        <Link to="/" className="app-logo" aria-label="SOAM, accueil">
          <Logo taille="petit" />
        </Link>

        <nav className="app-liens" aria-label={t('menu.navigation')}>
          {menu.map((item) => {
            const n = pastilles(item.compteur);
            const Icone = item.Icone;
            const libelle = t(item.cle);
            const nomAccessible = n > 0 ? `${libelle}, ${n} nouvelle${n > 1 ? 's' : ''}` : libelle;

            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => `app-lien ${isActive ? 'active' : ''}`}
                aria-label={nomAccessible}
              >
                <Icone size={18} aria-hidden="true" />
                <span className="app-lien-texte">{libelle}</span>
                {n > 0 && (
                  <span className="app-pastille" aria-hidden="true">
                    {n > 9 ? '9+' : n}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        {/* Bas du menu : profil. La déconnexion se trouve dans la page Profil. */}
        <Link
          to="/profil"
          className={`app-profil ${profilActif ? 'actif' : ''}`}
          aria-current={profilActif ? 'page' : undefined}
        >
          <span className="app-avatar" aria-hidden="true">{initiale}</span>
          <span className="app-profil-texte">
            <strong>{session?.email}</strong>
            <small>{libelleRole}</small>
          </span>
          <ChevronRight size={16} className="app-profil-fleche" aria-hidden="true" />
        </Link>
      </aside>

      {menuOuvert && (
        <div className="app-voile" onClick={() => setMenuOuvert(false)} aria-hidden="true" />
      )}

      <div className="app-principal">
        <header className="app-entete">
          <button
            type="button"
            className="app-bouton-menu"
            aria-label={menuOuvert ? t('menu.replier') : t('menu.ouvrir')}
            aria-expanded={menuOuvert}
            aria-controls="menu-principal"
            onClick={() => setMenuOuvert((o) => !o)}
          >
            {menuOuvert ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
          </button>

          <h1 className="app-titre">{titre}</h1>

          {recherche && (
            <div className="app-recherche">
              <Search size={16} className="app-recherche-icone" aria-hidden="true" />
              <label htmlFor="app-recherche-champ" className="sr-only">
                {recherche.placeholder ?? 'Rechercher'}
              </label>
              <input
                id="app-recherche-champ"
                type="search"
                placeholder={recherche.placeholder ?? 'Rechercher'}
                value={recherche.valeur}
                onChange={(e) => recherche.onChange(e.target.value)}
              />
            </div>
          )}

          <div className="app-entete-outils">
            {actionEntete}
            <PanierBouton />
            <ClocheNotifications />
          </div>
        </header>

        <div className="app-contenu">{children}</div>
      </div>
    </div>
  );
}