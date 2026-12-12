import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, MessageSquare, ShoppingCart, Truck, AlertTriangle } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { getNotifications } from '../services/notification.service';
import type { NotificationItem } from '../services/notification.service';
import { useMaj } from '../hooks/useTempsReel';
import { lireSession } from '../utils/session';
import { lireVus, ecrireVus } from '../utils/vu';
import { useLangue } from '../context/LangueContext';
import AlerteStock from './AlerteStock';

const ICONES: Record<NotificationItem['type'], LucideIcon> = {
  MESSAGE: MessageSquare,
  COMMANDE: ShoppingCart,
  LIVRAISON: Truck,
  STOCK: AlertTriangle,
};

// "2026-11-18T14:25:00" devient "18/11 14:25"
function formaterDate(iso: string): string {
  const [date, heure = ''] = iso.split('T');
  const [, mois, jour] = date.split('-');
  return `${jour}/${mois} ${heure.slice(0, 5)}`;
}

export default function ClocheNotifications() {
  const navigate = useNavigate();
  const { t } = useLangue();
  const idUser = lireSession()?.idUser ?? '';

  const [ouvert, setOuvert] = useState(false);
  const [liste, setListe] = useState<NotificationItem[]>([]);
  const [vu, setVu] = useState<number>(() => lireVus(idUser).notifications ?? 0);

  const charger = useCallback(() => {
    getNotifications()
      .then((d) => {
        setListe(d.notifications);
        setVu((v) => Math.min(v, d.notifications.length));
      })
      .catch(() => {});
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

  // Échap ferme le panneau
  useEffect(() => {
    if (!ouvert) return;
    function touche(e: KeyboardEvent) {
      if (e.key === 'Escape') setOuvert(false);
    }
    window.addEventListener('keydown', touche);
    return () => window.removeEventListener('keydown', touche);
  }, [ouvert]);

  function basculer() {
    const nouvelEtat = !ouvert;
    setOuvert(nouvelEtat);
    if (nouvelEtat) {
      // Ouvrir le panneau marque les notifications comme vues
      ecrireVus(idUser, { ...lireVus(idUser), notifications: liste.length });
      setVu(liste.length);
    }
  }

  function ouvrir(n: NotificationItem) {
    setOuvert(false);
    navigate(n.lien);
  }

  const badge = Math.max(0, liste.length - vu);
  const libelle = badge > 0 ? `${t('notif.titre')}, ${badge} nouvelle${badge > 1 ? 's' : ''}` : t('notif.titre');

  return (
    <div className="cloche">
      <button
        type="button"
        className="bouton-icone cloche-bouton"
        aria-label={libelle}
        aria-expanded={ouvert}
        aria-haspopup="true"
        onClick={basculer}
      >
        <Bell size={20} aria-hidden="true" />
        {badge > 0 && (
          <span className="cloche-badge" aria-hidden="true">
            {badge > 9 ? '9+' : badge}
          </span>
        )}
      </button>

      <AlerteStock />

      {ouvert && (
        <>
          <div className="overlay-leger" onClick={() => setOuvert(false)} aria-hidden="true" />

          <div className="cloche-panneau" role="region" aria-label={t('notif.titre')}>
            <div className="cloche-entete">
              <strong>{t('notif.titre')}</strong>
              <span className="texte-doux petit">
                {liste.length} {t('notif.aTraiter')}
              </span>
            </div>

            {liste.length === 0 ? (
              <p className="cloche-vide">{t('notif.vide')}</p>
            ) : (
              <ul className="cloche-liste">
                {liste.map((n) => {
                  const Icone = ICONES[n.type];
                  return (
                    <li key={n.id}>
                      <button type="button" className="notif-item" onClick={() => ouvrir(n)}>
                        <span className="notif-icone" aria-hidden="true">
                          <Icone size={18} />
                        </span>
                        <span className="notif-corps">
                          <span className="notif-titre">{n.titre}</span>
                          <span className="notif-contenu">{n.contenu}</span>
                          <span className="notif-date">{formaterDate(n.date)}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}