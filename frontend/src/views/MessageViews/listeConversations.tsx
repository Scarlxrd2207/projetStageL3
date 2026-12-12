import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, X } from 'lucide-react';
import AppLayout from '../../components/AppLayout';
import Alerte from '../../components/Alerte';
import { getConversations, ouvrirConversation } from '../../services/message.service';
import type { ConversationListe } from '../../services/message.service';
import { getCooperativesFiltrees } from '../../services/cooperative.service';
import type { Cooperative } from '../../services/cooperative.service';
import { lireSession } from '../../utils/session';
import { useMaj, usePresence } from '../../hooks/useTempsReel';
import { contient } from '../../utils/filtres';
import { initiales, pluriel } from '../../components/elementsMessagerie';
import '../../styles/dashboard.css';
import '../CoopViews/cooperative.css';
import './messagerie.css';

const RAFRAICHISSEMENT_MS = 30000;
const MSG_LISTE = 'Les discussions n’ont pas pu être chargées. Nouvel essai automatique dans un instant.';

export default function ListeConversations() {
  const navigate = useNavigate();
  const session = lireSession();
  const connecte = Boolean(session);
  const estResponsable = session?.role === 'RESPONSABLE';
  const enLigne = usePresence();

  const coopsEnLigne = useMemo(
    () => new Set(enLigne.map((p) => p.idCoop).filter((x): x is string => Boolean(x))),
    [enLigne]
  );

  const [conversations, setConversations] = useState<ConversationListe[]>([]);
  const [listeChargee, setListeChargee] = useState(false);
  const [erreurListe, setErreurListe] = useState(false);
  const [cooperatives, setCooperatives] = useState<Cooperative[]>([]);
  const [recherche, setRecherche] = useState('');
  const [erreur, setErreur] = useState('');

  const chargerListe = useCallback(() => {
    getConversations()
      .then((liste) => {
        setConversations(liste);
        setErreurListe(false);
      })
      .catch(() => setErreurListe(true))
      .finally(() => setListeChargee(true));
  }, []);

  // Le président n'a qu'une discussion : on l'ouvre directement
  const ouvrirMaConversation = useCallback(() => {
    setErreur('');
    ouvrirConversation()
      .then((r) => navigate(`/messages/${r.idConversation}`, { replace: true }))
      .catch((err: any) =>
        setErreur(err?.response?.data?.message ?? 'La messagerie n’a pas pu être ouverte. Réessayez.')
      );
  }, [navigate]);

  useEffect(() => {
    if (!connecte) return;
    if (!estResponsable) {
      ouvrirMaConversation();
      return;
    }
    chargerListe();
    getCooperativesFiltrees({})
      .then((liste) => setCooperatives(liste.filter((c) => c.inscrite === 'Oui')))
      .catch(() => {});
  }, [connecte, estResponsable, chargerListe, ouvrirMaConversation]);

  // Temps réel, avec un filet de sécurité (en pause quand l'onglet est caché)
  const surMaj = useCallback(() => {
    if (estResponsable) chargerListe();
  }, [estResponsable, chargerListe]);
  useMaj(surMaj);

  useEffect(() => {
    if (!estResponsable) return;
    const rafraichir = () => {
      if (!document.hidden) chargerListe();
    };
    const minuterie = setInterval(rafraichir, RAFRAICHISSEMENT_MS);
    document.addEventListener('visibilitychange', rafraichir);
    window.addEventListener('online', rafraichir);
    return () => {
      clearInterval(minuterie);
      document.removeEventListener('visibilitychange', rafraichir);
      window.removeEventListener('online', rafraichir);
    };
  }, [estResponsable, chargerListe]);

  async function ouvrirAvec(idCoop: string) {
    setErreur('');
    try {
      const r = await ouvrirConversation(idCoop);
      navigate(`/messages/${r.idConversation}`);
    } catch (err: any) {
      setErreur(err?.response?.data?.message ?? 'La discussion n’a pas pu être ouverte. Réessayez.');
    }
  }

  if (!connecte) {
    return (
      <AppLayout titre="Messages">
        <Alerte type="erreur">Votre session a expiré. Reconnectez-vous pour accéder à la messagerie.</Alerte>
      </AppLayout>
    );
  }

  if (!estResponsable) {
    return (
      <AppLayout titre="Messages">
        {erreur ? (
          <Alerte type="erreur">
            {erreur}{' '}
            <button type="button" className="btn-lien" onClick={ouvrirMaConversation}>
              Réessayer
            </button>
          </Alerte>
        ) : (
          <div className="dash-chargement" role="status">
            <span className="dash-spinner" aria-hidden="true" />
            <span>Ouverture de votre discussion…</span>
          </div>
        )}
      </AppLayout>
    );
  }

  const totalNonLus = conversations.reduce((somme, c) => somme + c.nbNonLus, 0);

  // Les discussions non lues passent en tête
  const listeFiltree = conversations
    .filter((c) => contient(recherche, [c.nomCoop]))
    .sort((a, b) => Number(b.nbNonLus > 0) - Number(a.nbNonLus > 0));

  // Coopératives sans discussion : un clic suffit pour en démarrer une
  const dejaOuvertes = new Set(conversations.map((c) => c.idCoop));
  const autresCoops = listeChargee
    ? cooperatives.filter((c) => !dejaOuvertes.has(c.idCoop) && contient(recherche, [c.nomCoop]))
    : [];

  return (
    <AppLayout titre="Messages">
      {erreurListe && <Alerte type="info">{MSG_LISTE}</Alerte>}
      {erreur && <Alerte type="erreur">{erreur}</Alerte>}

      <div className="msg-app seule">
        <aside className="msg-gauche" aria-label="Discussions">
          <div className="msg-gauche-entete">
            <h2 className="msg-titre">
              Discussions
              {totalNonLus > 0 && <span className="msg-badge">{totalNonLus}</span>}
            </h2>

            <div className="msg-recherche">
              <Search size={16} className="loupe" aria-hidden="true" />
              <input
                type="search"
                placeholder="Rechercher une coopérative"
                aria-label="Rechercher une coopérative"
                value={recherche}
                onChange={(e) => setRecherche(e.target.value)}
              />
              {recherche && (
                <button
                  type="button"
                  className="effacer"
                  aria-label="Effacer la recherche"
                  onClick={() => setRecherche('')}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <nav className="msg-liste" aria-label="Liste des discussions">
            {listeFiltree.map((c) => {
              const enLigneCoop = coopsEnLigne.has(c.idCoop);
              const nonLu = c.nbNonLus > 0;
              const libelleNonLus = nonLu
                ? `, ${pluriel(c.nbNonLus, 'message')} non lu${c.nbNonLus > 1 ? 's' : ''}`
                : '';
              return (
                <Link
                  key={c.idConversation}
                  to={`/messages/${c.idConversation}`}
                  className={`msg-conv ${nonLu ? 'non-lu' : ''}`}
                  aria-label={`${c.nomCoop}${enLigneCoop ? ', en ligne' : ''}${libelleNonLus}`}
                >
                  <span className="msg-avatar-wrap" aria-hidden="true">
                    <span className="msg-avatar">{initiales(c.nomCoop)}</span>
                    {enLigneCoop && <span className="point-vert-liste" />}
                  </span>
                  <span className="msg-conv-corps" aria-hidden="true">
                    <span className="msg-conv-ligne">
                      <span className="msg-conv-nom">{c.nomCoop}</span>
                      {nonLu && <span className="msg-badge">{c.nbNonLus}</span>}
                    </span>
                    <span className="msg-conv-apercu">{c.dernierMessage ?? 'Aucun message'}</span>
                  </span>
                </Link>
              );
            })}

            {!listeChargee && <p className="msg-vide" role="status">Chargement des discussions…</p>}

            {autresCoops.length > 0 && (
              <>
                <h3 className="msg-section">Nouvelle discussion</h3>
                {autresCoops.map((c) => (
                  <button key={c.idCoop} type="button" className="msg-conv" onClick={() => ouvrirAvec(c.idCoop)}>
                    <span className="msg-avatar-wrap" aria-hidden="true">
                      <span className="msg-avatar clair">{initiales(c.nomCoop)}</span>
                      {coopsEnLigne.has(c.idCoop) && <span className="point-vert-liste" />}
                    </span>
                    <span className="msg-conv-nom">{c.nomCoop}</span>
                  </button>
                ))}
              </>
            )}

            {listeChargee && listeFiltree.length === 0 && autresCoops.length === 0 && (
              <p className="msg-vide">
                {recherche ? 'Aucune coopérative ne correspond à cette recherche.' : 'Aucune discussion pour le moment.'}
              </p>
            )}
          </nav>
        </aside>
      </div>
    </AppLayout>
  );
}