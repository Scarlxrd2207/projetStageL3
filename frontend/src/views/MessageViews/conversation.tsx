import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent, KeyboardEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowDown, ArrowLeft, Paperclip, Send } from 'lucide-react';
import AppLayout from '../../components/AppLayout';
import Alerte from '../../components/Alerte';
import { getMessages, envoyerMessage, envoyerFichier } from '../../services/message.service';
import type { DetailConversation, MessageAffiche } from '../../services/message.service';
import { lireSession } from '../../utils/session';
import { useMaj } from '../../hooks/useTempsReel';
import type { Maj } from '../../services/socket';
import {
  LONGUEUR_MAX,
  MSG_INTROUVABLE,
  SEUIL_COMPTEUR,
  comportementDefilement,
  construireFil,
  ecrireBrouillon,
  initiales,
  lireBrouillon,
  pluriel,
} from '../../components/elementsMessagerie';
import type { MessageEnAttente } from '../../components/elementsMessagerie';
import '../../styles/dashboard.css';
import '../CoopViews/cooperative.css';
import './messagerie.css';

const RAFRAICHISSEMENT_MS = 15000;
const EXTENSIONS_ACCEPTEES = ['pdf', 'png', 'jpg', 'jpeg', 'gif', 'docx', 'xlsx', 'txt'];
const ACCEPT = EXTENSIONS_ACCEPTEES.map((x) => `.${x}`).join(',');

export default function Conversation() {
  const { id } = useParams<{ id: string }>();
  const session = lireSession();
  const estResponsable = session?.role === 'RESPONSABLE';

  // La discussion est mémorisée avec son identifiant : on n'affiche jamais celle d'une autre
  const [charge, setCharge] = useState<{ id: string; detail: DetailConversation } | null>(null);
  const [texte, setTexte] = useState('');
  const [erreur, setErreur] = useState('');
  const [fichierEnCours, setFichierEnCours] = useState('');
  const [enAttente, setEnAttente] = useState<MessageEnAttente[]>([]);
  const [nouveaux, setNouveaux] = useState(0);
  const [horsLigne, setHorsLigne] = useState(() => !navigator.onLine);

  const detail = charge && charge.id === id ? charge.detail : null;
  const detailPret = detail !== null;

  const fichierRef = useRef<HTMLInputElement>(null);
  const filRef = useRef<HTMLDivElement>(null);
  const saisieRef = useRef<HTMLTextAreaElement>(null);
  const enBasRef = useRef(true);
  const idCourantRef = useRef(id);
  const detailPretRef = useRef(false);
  const precedentRef = useRef({ id: '', nb: 0 });
  const fileEnvoi = useRef<Promise<void>>(Promise.resolve());

  idCourantRef.current = id;
  detailPretRef.current = detailPret;

  /* ----- Chargements ----- */

  const chargerDetail = useCallback((): Promise<void> => {
    if (!id) return Promise.resolve();
    return getMessages(id)
      .then((d) => {
        if (idCourantRef.current !== id) return; // discussion changée entre-temps
        setCharge({ id, detail: d });
        setErreur((prec) => (prec === MSG_INTROUVABLE ? '' : prec));
      })
      .catch(() => {
        // Un échec ponctuel n'efface pas une discussion déjà affichée
        if (idCourantRef.current === id && !detailPretRef.current) setErreur(MSG_INTROUVABLE);
      });
  }, [id]);

  // Changement de discussion : écran propre, avec le brouillon de cette discussion
  useEffect(() => {
    setErreur('');
    setNouveaux(0);
    setTexte(id ? lireBrouillon(id) : '');
    enBasRef.current = true;
    chargerDetail();
  }, [id, chargerDetail]);

  // Filet de sécurité si le temps réel est coupé (en pause quand l'onglet est caché)
  useEffect(() => {
    const rafraichir = () => {
      if (document.hidden) return;
      chargerDetail();
    };
    const minuterie = setInterval(rafraichir, RAFRAICHISSEMENT_MS);
    document.addEventListener('visibilitychange', rafraichir);
    window.addEventListener('online', rafraichir);
    return () => {
      clearInterval(minuterie);
      document.removeEventListener('visibilitychange', rafraichir);
      window.removeEventListener('online', rafraichir);
    };
  }, [chargerDetail]);

  useEffect(() => {
    const perdu = () => setHorsLigne(true);
    const retrouve = () => setHorsLigne(false);
    window.addEventListener('offline', perdu);
    window.addEventListener('online', retrouve);
    return () => {
      window.removeEventListener('offline', perdu);
      window.removeEventListener('online', retrouve);
    };
  }, []);

  const surMaj = useCallback(
    (m: Maj) => {
      if (m.type === 'message' && m.idConversation === id) chargerDetail();
    },
    [id, chargerDetail]
  );
  useMaj(surMaj);

  /* ----- Défilement ----- */

  const attenteCourante = enAttente.filter((m) => m.idConversation === id);
  const nbAffiches = (detail?.messages.length ?? 0) + attenteCourante.length;
  const dernierEstMoi =
    attenteCourante.length > 0 || Boolean(detail?.messages[detail.messages.length - 1]?.estMoi);

  function defilerVersLeBas(comportement: ScrollBehavior) {
    const fil = filRef.current;
    if (fil) fil.scrollTo({ top: fil.scrollHeight, behavior: comportement });
  }

  useEffect(() => {
    if (!detailPret) {
      precedentRef.current = { id: '', nb: 0 };
      return;
    }
    const prec = precedentRef.current;
    const premier = prec.id !== (id ?? '');
    const ajout = premier ? 0 : nbAffiches - prec.nb;
    precedentRef.current = { id: id ?? '', nb: nbAffiches };

    if (premier) {
      defilerVersLeBas('auto');
      return;
    }
    if (ajout <= 0) return;
    // On suit la discussion si l'on est en bas ou si l'on vient d'écrire
    if (enBasRef.current || dernierEstMoi) {
      defilerVersLeBas(comportementDefilement());
      setNouveaux(0);
    } else {
      setNouveaux((n) => n + ajout);
    }
  }, [nbAffiches, dernierEstMoi, detailPret, id]);

  function surDefilement() {
    const fil = filRef.current;
    if (!fil) return;
    enBasRef.current = fil.scrollHeight - fil.scrollTop - fil.clientHeight < 80;
    if (enBasRef.current) setNouveaux(0);
  }

  /* ----- Saisie et envoi ----- */

  useEffect(() => {
    const champ = saisieRef.current;
    if (!champ) return;
    champ.style.height = 'auto';
    champ.style.height = `${Math.min(champ.scrollHeight + 2, 140)}px`;
  }, [texte, detailPret]);

  useEffect(() => {
    if (detailPret && window.matchMedia('(pointer: fine)').matches) saisieRef.current?.focus();
  }, [id, detailPret]);

  function modifierTexte(valeur: string) {
    setTexte(valeur);
    if (id) ecrireBrouillon(id, valeur);
  }

  // Le message apparaît aussitôt ; les envois sont mis en file pour garder l'ordre
  async function transmettre(m: MessageEnAttente): Promise<void> {
    try {
      await envoyerMessage(m.idConversation, m.contenu);
    } catch (err: any) {
      setEnAttente((l) => l.map((x) => (x.cle === m.cle ? { ...x, etat: 'echec' } : x)));
      if (idCourantRef.current === m.idConversation) {
        setErreur(
          err?.response?.data?.message ??
            'Le message n’a pas pu être envoyé. Utilisez « Réessayer » sous votre message.'
        );
      }
      return;
    }
    if (idCourantRef.current === m.idConversation) await chargerDetail();
    setEnAttente((l) => l.filter((x) => x.cle !== m.cle));
  }

  function mettreEnFile(m: MessageEnAttente) {
    fileEnvoi.current = fileEnvoi.current.then(() => transmettre(m));
  }

  function envoyer() {
    const propre = texte.trim();
    if (!propre || !id) return;
    const message: MessageEnAttente = {
      cle: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      idConversation: id,
      contenu: propre,
      etat: 'envoi',
    };
    setEnAttente((l) => [...l, message]);
    modifierTexte('');
    setErreur('');
    mettreEnFile(message);
  }

  function reessayer(cle: string) {
    const m = enAttente.find((x) => x.cle === cle);
    if (!m) return;
    const relance: MessageEnAttente = { ...m, etat: 'envoi' };
    setErreur('');
    setEnAttente((l) => l.map((x) => (x.cle === cle ? relance : x)));
    mettreEnFile(relance);
  }

  // Annuler un envoi raté remet le texte dans le champ, pour le corriger
  function annuler(cle: string) {
    const m = enAttente.find((x) => x.cle === cle);
    setEnAttente((l) => l.filter((x) => x.cle !== cle));
    setErreur('');
    if (m && !texte.trim()) modifierTexte(m.contenu);
    saisieRef.current?.focus();
  }

  // Entrée envoie ; Maj + Entrée passe à la ligne
  function toucheSaisie(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      envoyer();
    }
  }

  async function choisirFichier(e: ChangeEvent<HTMLInputElement>) {
    const fichier = e.target.files?.[0];
    e.target.value = '';
    if (!fichier || !id) return;

    const extension = fichier.name.split('.').pop()?.toLowerCase() ?? '';
    if (!EXTENSIONS_ACCEPTEES.includes(extension)) {
      setErreur(
        `Le format « .${extension} » n’est pas accepté. Formats possibles : PDF, PNG, JPG, GIF, DOCX, XLSX, TXT.`
      );
      return;
    }

    setFichierEnCours(fichier.name);
    setErreur('');
    try {
      await envoyerFichier(id, fichier);
      if (idCourantRef.current === id) await chargerDetail();
    } catch (err: any) {
      setErreur(err?.response?.data?.message ?? `Le fichier « ${fichier.name} » n’a pas pu être envoyé. Réessayez.`);
    } finally {
      setFichierEnCours('');
    }
  }

  /* ----- Données affichées ----- */

  const titre = estResponsable ? detail?.nomCoop ?? '' : 'Responsable SOAM';
  const reste = LONGUEUR_MAX - texte.length;

  const rendreFil = (messages: MessageAffiche[]) =>
    construireFil(messages, attenteCourante, {
      onErreur: setErreur,
      onReessayer: reessayer,
      onAnnuler: annuler,
    });

  return (
    <AppLayout titre="Messages">
      {horsLigne && (
        <Alerte type="avertissement">
          Vous êtes hors connexion. Les messages se mettront à jour dès le retour du réseau.
        </Alerte>
      )}

      <div className="msg-app seule avec-discussion">
        <section className="msg-droite" aria-label="Discussion">
          {!detail && (
            <div className="msg-vide-plein" role="status">
              {erreur ? (
                <>
                  <Alerte type="erreur">{erreur}</Alerte>
                  <button
                    type="button"
                    className="btn-lien"
                    onClick={() => {
                      setErreur('');
                      chargerDetail();
                    }}
                  >
                    Réessayer
                  </button>
                  {estResponsable && <Link to="/messages" className="btn-lien">Retour aux discussions</Link>}
                </>
              ) : (
                <>
                  <span className="dash-spinner" aria-hidden="true" />
                  <p>Chargement de la discussion…</p>
                </>
              )}
            </div>
          )}

          {detail && (
            <>
              <header className="msg-droite-entete">
                {estResponsable && (
                  <Link to="/messages" className="msg-retour toujours" aria-label="Retour aux discussions">
                    <ArrowLeft size={20} aria-hidden="true" />
                  </Link>
                )}
                <span className="msg-avatar-wrap" aria-hidden="true">
                  <span className="msg-avatar">{initiales(titre)}</span>
                </span>
                <div className="msg-entete-texte">
                  <h2 className="msg-titre-discussion">{titre}</h2>
                </div>
              </header>

              <div className="msg-fil-zone">
                <div
                  className="msg-fil"
                  ref={filRef}
                  onScroll={surDefilement}
                  role="log"
                  aria-live="polite"
                  aria-label={`Messages avec ${titre}`}
                >
                  {detail.messages.length === 0 && attenteCourante.length === 0 ? (
                    <div className="msg-vide">Aucun message pour l’instant. Écrivez le premier !</div>
                  ) : (
                    rendreFil(detail.messages)
                  )}
                </div>

                {nouveaux > 0 && (
                  <button
                    type="button"
                    className="msg-nouveaux"
                    onClick={() => {
                      defilerVersLeBas(comportementDefilement());
                      setNouveaux(0);
                    }}
                  >
                    <ArrowDown size={16} aria-hidden="true" />
                    {`${nouveaux} nouveau${nouveaux > 1 ? 'x' : ''} message${nouveaux > 1 ? 's' : ''}`}
                  </button>
                )}
              </div>

              {erreur && <Alerte type="erreur">{erreur}</Alerte>}
              {fichierEnCours && <Alerte type="info">Envoi du fichier « {fichierEnCours} »…</Alerte>}

              <form
                className="msg-saisie"
                onSubmit={(e) => {
                  e.preventDefault();
                  envoyer();
                }}
                aria-busy={Boolean(fichierEnCours)}
              >
                <input ref={fichierRef} type="file" hidden accept={ACCEPT} onChange={choisirFichier} />
                <button
                  type="button"
                  className="msg-rond"
                  aria-label="Joindre un fichier"
                  title="Joindre un fichier"
                  disabled={Boolean(fichierEnCours)}
                  onClick={() => fichierRef.current?.click()}
                >
                  <Paperclip size={18} aria-hidden="true" />
                </button>

                <div className="msg-zone">
                  <textarea
                    ref={saisieRef}
                    rows={1}
                    value={texte}
                    onChange={(e) => modifierTexte(e.target.value)}
                    onKeyDown={toucheSaisie}
                    maxLength={LONGUEUR_MAX}
                    placeholder="Écrire un message…"
                    aria-label="Votre message"
                    title="Entrée pour envoyer, Maj + Entrée pour passer à la ligne"
                  />
                  {reste <= SEUIL_COMPTEUR && (
                    <p className="msg-compteur" aria-live="polite">
                      Il reste {pluriel(reste, 'caractère')}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  className="msg-rond primaire"
                  aria-label="Envoyer le message"
                  title="Envoyer"
                  disabled={!texte.trim()}
                >
                  <Send size={18} aria-hidden="true" />
                </button>
              </form>
            </>
          )}
        </section>
      </div>
    </AppLayout>
  );
}