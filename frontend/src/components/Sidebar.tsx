import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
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
  Menu,
  X,
  ChevronLeft,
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
import '../styles/tiroir.css';

type ElementMenu = {
  cle: string;
  to: string;
  Icone: LucideIcon;
  compteur?: keyof Compteurs;
};

const menuResponsable: ElementMenu[] = [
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

const menuPresident: ElementMenu[] = [
  { cle: 'menu.tableau', to: '/dashboard/president', Icone: LayoutDashboard },
  { cle: 'menu.membres', to: '/membres', Icone: Users },
  { cle: 'menu.recoltes', to: '/recoltes', Icone: Sprout },
  { cle: 'menu.statistiques', to: '/statistiques', Icone: BarChart3 },
  { cle: 'menu.stock', to: '/stock', Icone: Warehouse },
  { cle: 'menu.commandesRecues', to: '/commandes', Icone: ShoppingCart, compteur: 'commandes' },
  { cle: 'menu.livraisons', to: '/livraisons', Icone: Truck, compteur: 'livraisons' },
  { cle: 'menu.messages', to: '/messages', Icone: MessageSquare, compteur: 'messages' },
];

// Compteurs suivis dans le navigateur : pastille retirée quand la page est ouverte
const CLES_LOCALES: Array<keyof Compteurs> = ['commandes', 'livraisons'];

const REQUETE_BUREAU = '(min-width: 900px)';
const CLE_REDUIT = 'tiroir-reduit';

export default function Sidebar() {
  const location = useLocation();
  const { t } = useLangue();
  const session = lireSession();
  const idUser = session?.idUser ?? '';
  const estPresident = session?.role === 'PRESIDENT';
  const liste = estPresident ? menuPresident : menuResponsable;
  const initiale = session ? session.email.charAt(0).toUpperCase() : '?';
  const libelleRole = estPresident
    ? `${t('role.president')} · ${session?.nomCoop ?? session?.idCoop ?? ''}`
    : t('role.responsable');

  const [ouvert, setOuvert] = useState(false);
  const [compteurs, setCompteurs] = useState<Compteurs>({ commandes: 0, messages: 0, livraisons: 0 });
  const [vus, setVus] = useState<Vus>(() => lireVus(idUser));

  const [bureau, setBureau] = useState(() => window.matchMedia(REQUETE_BUREAU).matches);
  const [reduit, setReduit] = useState(() => localStorage.getItem(CLE_REDUIT) === '1');

  const boutonRef = useRef<HTMLButtonElement>(null);
  const navRef = useRef<HTMLElement>(null);

  // Passage mobile / bureau en temps réel
  useEffect(() => {
    const media = window.matchMedia(REQUETE_BUREAU);
    const suivre = () => setBureau(media.matches);
    media.addEventListener('change', suivre);
    return () => media.removeEventListener('change', suivre);
  }, []);

  // Mémorisation du mode réduit
  useEffect(() => {
    localStorage.setItem(CLE_REDUIT, reduit ? '1' : '0');
  }, [reduit]);

  // Le mode est lu par tiroir.css : mobile, bureau ou rail
  useEffect(() => {
    document.documentElement.dataset.tiroir = !bureau ? 'mobile' : reduit ? 'rail' : 'bureau';
  }, [bureau, reduit]);

  // Sur bureau, le tiroir est toujours visible : on referme le mode mobile
  useEffect(() => {
    if (bureau) setOuvert(false);
  }, [bureau]);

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

  // Fermeture du tiroir mobile à chaque changement de page
  useEffect(() => {
    setOuvert(false);
  }, [location.pathname]);

  // Échap ferme le tiroir mobile et redonne le focus au bouton du menu
  useEffect(() => {
    if (!ouvert) return;

    function touche(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOuvert(false);
        boutonRef.current?.focus();
      }
    }
    window.addEventListener('keydown', touche);
    return () => window.removeEventListener('keydown', touche);
  }, [ouvert]);

  // Mobile : blocage du défilement et focus sur le premier lien
  useEffect(() => {
    if (!ouvert || bureau) {
      document.body.style.overflow = '';
      return;
    }
    document.body.style.overflow = 'hidden';
    navRef.current?.querySelector<HTMLAnchorElement>('a')?.focus();
    return () => {
      document.body.style.overflow = '';
    };
  }, [ouvert, bureau]);

  // Pastilles locales : quand une page est ouverte, son compteur est considéré comme vu
  useEffect(() => {
    const actif = liste.find((i) => i.compteur && location.pathname.startsWith(i.to));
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
  }, [location.pathname, compteurs, idUser, liste]);

  function pastille(cle?: keyof Compteurs): number {
    if (!cle) return 0;
    if (cle === 'messages') return compteurs.messages;
    return Math.max(0, compteurs[cle] - (vus[cle] ?? 0));
  }

  const elementActif = liste.find((i) => location.pathname.startsWith(i.to));
  const titre = location.pathname.startsWith('/profil')
    ? t('menu.profil')
    : location.pathname.startsWith('/panier')
      ? 'Panier'
      : elementActif
        ? t(elementActif.cle)
        : 'SOAM';

  const modeRail = bureau && reduit;
  const libelleReduire = reduit ? 'Agrandir le menu' : 'Réduire le menu';

  return (
    <>
      <header className="barre">
        <button
          ref={boutonRef}
          type="button"
          className="bouton-icone bouton-menu"
          aria-label={ouvert ? t('menu.replier') : t('menu.ouvrir')}
          aria-expanded={ouvert}
          aria-controls="tiroir-navigation"
          onClick={() => setOuvert((o) => !o)}
        >
          {ouvert ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
        </button>

        <Logo taille="petit" />
        <h1 className="barre-titre">{titre}</h1>
        <span className="barre-espace" />

        <div className="barre-actions">
          <PanierBouton />
          <ClocheNotifications />
        </div>
      </header>

      {ouvert && !bureau && (
        <div className="overlay" onClick={() => setOuvert(false)} aria-hidden="true" />
      )}

      <aside
        id="tiroir-navigation"
        className={`tiroir ${ouvert ? 'ouvert' : ''} ${modeRail ? 'reduit' : ''}`}
        aria-label={t('menu.navigation')}
      >
        <div className="nav-section">{t('menu.navigation')}</div>
        <div className="nav-separateur" />

        <nav className="nav-liste" ref={navRef} aria-label={t('menu.navigation')}>
          {liste.map((item) => {
            const n = pastille(item.compteur);
            const actif = location.pathname.startsWith(item.to);
            const Icone = item.Icone;
            const libelle = t(item.cle);
            const nomAccessible = n > 0 ? `${libelle}, ${n} nouvelle${n > 1 ? 's' : ''}` : libelle;

            return (
              <Link
                key={item.to}
                to={item.to}
                title={modeRail ? libelle : undefined}
                aria-current={actif ? 'page' : undefined}
                aria-label={nomAccessible}
                className={`nav-item ${actif ? 'actif' : ''}`}
              >
                <span className="icone" aria-hidden="true">
                  <Icone size={19} strokeWidth={actif ? 2.4 : 2} />
                </span>
                <span className="libelle">{libelle}</span>
                {n > 0 && (
                  <span className="pastille" aria-hidden="true">
                    {n > 9 ? '9+' : n}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="tiroir-pied">
          <button
            type="button"
            className="bouton-reduire"
            onClick={() => setReduit((r) => !r)}
            aria-expanded={!reduit}
            aria-controls="tiroir-navigation"
            aria-label={libelleReduire}
            title={libelleReduire}
          >
            {reduit ? <ChevronRight size={18} aria-hidden="true" /> : <ChevronLeft size={18} aria-hidden="true" />}
          </button>

          <Link
            to="/profil"
            title={modeRail ? t('menu.profil') : undefined}
            className={`profil-carte ${location.pathname === '/profil' ? 'actif' : ''}`}
            aria-current={location.pathname === '/profil' ? 'page' : undefined}
          >
            <span className="avatar-wrap" aria-hidden="true">
              <span className="avatar">{initiale}</span>
              <span className="point-vert" />
            </span>
            <span className="profil-texte">
              <strong>{session?.email}</strong>
              <small>{libelleRole}</small>
            </span>
            <ChevronRight size={16} className="profil-fleche" aria-hidden="true" />
          </Link>
        </div>
      </aside>
    </>
  );
}