import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Languages,
  LogOut,
  Moon,
  Palette,
  Pencil,
  Save,
  Settings,
  ShieldCheck,
  Sun,
  UserCircle,
  X,
} from 'lucide-react';
import AppLayout from '../../components/AppLayout';
import Alerte from '../../components/Alerte';
import { getProfil, modifierProfil, changerMotDePasse } from '../../services/profil.service';
import type { Profil, DonneesIdentite } from '../../services/profil.service';
import { useTheme } from '../../context/ThemeContext';
import { useLangue } from '../../context/LangueContext';
import { LANGUES } from '../../i18n/traductions';
import { effacerSession } from '../../utils/session';
import { deconnecterTempsReel } from '../../services/socket';
import '../../styles/dashboard.css';
import '../CoopViews/cooperative.css';
import './profil.css';

type Onglet = 'compte' | 'securite' | 'parametres';

const LONGUEUR_MIN_MOT_DE_PASSE = 6;
const DUREE_MESSAGE_MS = 5000;

const TITRES_ONGLET: Record<Onglet, string> = {
  compte: 'Mon profil',
  securite: 'Sécurité',
  parametres: 'Paramètres',
};

// "1985-04-12" devient "12/04/1985" ; renvoie null si la date est absente
function formaterDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const [annee, mois, jour] = iso.slice(0, 10).split('-');
  return `${jour}/${mois}/${annee}`;
}

// Valeur affichée, ou un texte explicite si elle n'est pas renseignée
function Valeur({ valeur }: { valeur?: string | null }) {
  return valeur ? <>{valeur}</> : <span className="profil-vide">Non renseigné</span>;
}

// Une ligne d'information : libellé à gauche, valeur à droite
function Ligne({ libelle, children }: { libelle: string; children: React.ReactNode }) {
  return (
    <div className="info-ligne">
      <dt>{libelle}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export default function ProfilPage() {
  const navigate = useNavigate();
  const { theme, setTheme } = useTheme();
  const { langue, setLangue, t } = useLangue();

  const [onglet, setOnglet] = useState<Onglet>('compte');
  const [profil, setProfil] = useState<Profil | null>(null);
  const [chargement, setChargement] = useState(true);
  const [erreurChargement, setErreurChargement] = useState('');

  // Modification des informations
  const [edition, setEdition] = useState(false);
  const [formulaire, setFormulaire] = useState<DonneesIdentite>({
    email: '', nom: '', prenom: '', adresse: '', dateNaissance: '',
  });
  const [erreurCompte, setErreurCompte] = useState('');
  const [messageCompte, setMessageCompte] = useState('');

  // Mot de passe
  const [ancien, setAncien] = useState('');
  const [nouveau, setNouveau] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [voirMotDePasse, setVoirMotDePasse] = useState(false);
  const [erreur, setErreur] = useState('');
  const [message, setMessage] = useState('');
  const [envoi, setEnvoi] = useState(false);

  // Focus : entrée dans le formulaire, retour sur « Modifier » à la sortie
  const boutonModifierRef = useRef<HTMLButtonElement>(null);
  const premierChampRef = useRef<HTMLInputElement>(null);
  const reprendreFocusRef = useRef(false);

  function remplirFormulaire(p: Profil) {
    setFormulaire({
      email: p.email,
      nom: p.nom ?? '',
      prenom: p.prenom ?? '',
      adresse: p.adresse ?? '',
      dateNaissance: p.dateNaissance ?? '',
    });
  }

  function chargerProfil() {
    setChargement(true);
    setErreurChargement('');
    getProfil()
      .then((p) => {
        setProfil(p);
        remplirFormulaire(p);
      })
      .catch((err: any) =>
        setErreurChargement(err?.response?.data?.message ?? 'Le profil n’a pas pu être chargé. Réessayez.')
      )
      .finally(() => setChargement(false));
  }

  useEffect(() => {
    chargerProfil();
  }, []);

  useEffect(() => {
    if (!messageCompte) return;
    const t = setTimeout(() => setMessageCompte(''), DUREE_MESSAGE_MS);
    return () => clearTimeout(t);
  }, [messageCompte]);

  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(''), DUREE_MESSAGE_MS);
    return () => clearTimeout(t);
  }, [message]);

  useEffect(() => {
    if (edition) {
      premierChampRef.current?.focus();
    } else if (reprendreFocusRef.current) {
      reprendreFocusRef.current = false;
      boutonModifierRef.current?.focus();
    }
  }, [edition]);

  function ouvrirEdition() {
    setMessageCompte('');
    reprendreFocusRef.current = true;
    setEdition(true);
  }

  function annulerEdition() {
    if (profil) remplirFormulaire(profil);
    setErreurCompte('');
    setEdition(false);
  }

  async function enregistrerCompte(e: FormEvent) {
    e.preventDefault();
    setErreurCompte('');
    setMessageCompte('');
    setEnvoi(true);
    try {
      const p = await modifierProfil(formulaire);
      setProfil(p);
      remplirFormulaire(p);
      setMessageCompte('Vos informations ont été enregistrées.');
      setEdition(false);
    } catch (err: any) {
      setErreurCompte(
        err?.response?.data?.message ?? 'L’enregistrement a échoué. Vérifiez les champs, puis réessayez.'
      );
    } finally {
      setEnvoi(false);
    }
  }

  async function soumettreMotDePasse(e: FormEvent) {
    e.preventDefault();
    setErreur('');
    setMessage('');

    if (nouveau.length < LONGUEUR_MIN_MOT_DE_PASSE) {
      setErreur(`Le nouveau mot de passe doit contenir au moins ${LONGUEUR_MIN_MOT_DE_PASSE} caractères.`);
      document.getElementById('pw-nouveau')?.focus();
      return;
    }
    if (nouveau !== confirmation) {
      setErreur('Les deux mots de passe ne sont pas identiques.');
      document.getElementById('pw-confirmation')?.focus();
      return;
    }

    setEnvoi(true);
    try {
      await changerMotDePasse(ancien, nouveau);
      setMessage(t('securite.ok'));
      setAncien('');
      setNouveau('');
      setConfirmation('');
    } catch (err: any) {
      setErreur(err?.response?.data?.message ?? 'La modification a échoué. Vérifiez votre mot de passe actuel.');
    } finally {
      setEnvoi(false);
    }
  }

  function deconnexion() {
    if (!window.confirm(t('profil.confirmerDeconnexion'))) return;
    deconnecterTempsReel();
    effacerSession();
    navigate('/login');
  }

  const estPresident = profil?.role === 'PRESIDENT';
  const libelleRole = estPresident ? t('role.president') : t('role.responsable');
  const nomComplet =
    profil?.nom || profil?.prenom
      ? `${profil?.prenom ?? ''} ${profil?.nom ?? ''}`.trim()
      : profil?.email ?? '';
  const initiale = (profil?.prenom || profil?.email || '?').charAt(0).toUpperCase();
  const aujourdhui = new Date().toISOString().slice(0, 10);

  return (
    <AppLayout titre={TITRES_ONGLET[onglet]}>
      {erreurChargement && (
        <Alerte type="erreur">
          {erreurChargement}{' '}
          <button type="button" className="btn-lien" onClick={chargerProfil}>
            Réessayer
          </button>
        </Alerte>
      )}

      {chargement && !profil && !erreurChargement && (
        <div className="dash-chargement" role="status">
          <span className="dash-spinner" aria-hidden="true" />
          <span>Chargement du profil…</span>
        </div>
      )}

      {profil && (
        <div className="profil-page">
          {/* ===== Colonne gauche : identité et sections ===== */}
          <aside className="card profil-colonne" aria-label="Identité et sections du profil">
            <div className="profil-identite">
              <span className="profil-avatar" aria-hidden="true">{initiale}</span>
              <div className="profil-identite-texte">
                <strong>{nomComplet}</strong>
                <span>{libelleRole}</span>
              </div>
            </div>

            <nav className="profil-menu" aria-label="Sections du profil">
              <button
                type="button"
                className={onglet === 'compte' ? 'actif' : ''}
                aria-current={onglet === 'compte' ? 'page' : undefined}
                onClick={() => setOnglet('compte')}
              >
                <UserCircle size={18} aria-hidden="true" />
                {t('profil.compte')}
              </button>
              <button
                type="button"
                className={onglet === 'securite' ? 'actif' : ''}
                aria-current={onglet === 'securite' ? 'page' : undefined}
                onClick={() => setOnglet('securite')}
              >
                <ShieldCheck size={18} aria-hidden="true" />
                {t('profil.securite')}
              </button>
              <button
                type="button"
                className={onglet === 'parametres' ? 'actif' : ''}
                aria-current={onglet === 'parametres' ? 'page' : undefined}
                onClick={() => setOnglet('parametres')}
              >
                <Settings size={18} aria-hidden="true" />
                {t('profil.parametres')}
              </button>
            </nav>

            <div className="profil-sortie">
              <button type="button" className="profil-deconnexion" onClick={deconnexion}>
                <LogOut size={18} aria-hidden="true" />
                {t('profil.deconnexion')}
              </button>
            </div>
          </aside>

          {/* ===== Colonne droite : contenu de la section ===== */}
          <section className="profil-contenu" aria-labelledby="titre-section-profil">
            <h2 id="titre-section-profil" className="sr-only">{TITRES_ONGLET[onglet]}</h2>

            {/* ----- Informations du compte ----- */}
            {onglet === 'compte' && (
              <div className="card">
                <div className="carte-entete-profil">
                  <h3 className="carte-titre">Informations du compte</h3>
                  {!edition && (
                    <button ref={boutonModifierRef} type="button" className="btn-primary" onClick={ouvrirEdition}>
                      <Pencil size={16} aria-hidden="true" />
                      Modifier
                    </button>
                  )}
                </div>

                {messageCompte && <Alerte type="succes">{messageCompte}</Alerte>}

                {!edition && (
                  <dl className="info-liste">
                    <Ligne libelle="Identifiant">
                      <Valeur valeur={profil.idUser} />
                    </Ligne>
                    <Ligne libelle="Nom">
                      <Valeur valeur={profil.nom} />
                    </Ligne>
                    <Ligne libelle="Prénom">
                      <Valeur valeur={profil.prenom} />
                    </Ligne>
                    <Ligne libelle="Date de naissance">
                      <Valeur valeur={formaterDate(profil.dateNaissance)} />
                    </Ligne>
                    <Ligne libelle="Adresse">
                      <Valeur valeur={profil.adresse} />
                    </Ligne>
                    <Ligne libelle="E-mail">
                      <Valeur valeur={profil.email} />
                    </Ligne>
                    <Ligne libelle="Rôle">
                      <Valeur valeur={libelleRole} />
                    </Ligne>
                    {estPresident && (
                      <Ligne libelle="Coopérative">
                        <Valeur valeur={profil.nomCoop ?? profil.idCoop} />
                      </Ligne>
                    )}
                  </dl>
                )}

                {edition && (
                  <form onSubmit={enregistrerCompte} noValidate aria-busy={envoi} className="profil-form">
                    <div className="profil-champs">
                      <div className="filtre">
                        <label htmlFor="pf-nom" className="filtre-label">Nom</label>
                        <input
                          ref={premierChampRef}
                          id="pf-nom"
                          className="filtre-champ"
                          autoComplete="family-name"
                          value={formulaire.nom}
                          onChange={(e) => setFormulaire({ ...formulaire, nom: e.target.value })}
                        />
                      </div>
                      <div className="filtre">
                        <label htmlFor="pf-prenom" className="filtre-label">Prénom</label>
                        <input
                          id="pf-prenom"
                          className="filtre-champ"
                          autoComplete="given-name"
                          value={formulaire.prenom}
                          onChange={(e) => setFormulaire({ ...formulaire, prenom: e.target.value })}
                        />
                      </div>
                      <div className="filtre">
                        <label htmlFor="pf-naissance" className="filtre-label">Date de naissance</label>
                        <input
                          id="pf-naissance"
                          className="filtre-champ"
                          type="date"
                          max={aujourdhui}
                          value={formulaire.dateNaissance}
                          onChange={(e) => setFormulaire({ ...formulaire, dateNaissance: e.target.value })}
                        />
                      </div>
                      <div className="filtre">
                        <label htmlFor="pf-adresse" className="filtre-label">Adresse</label>
                        <input
                          id="pf-adresse"
                          className="filtre-champ"
                          autoComplete="street-address"
                          value={formulaire.adresse}
                          onChange={(e) => setFormulaire({ ...formulaire, adresse: e.target.value })}
                        />
                      </div>
                      <div className="filtre">
                        <label htmlFor="pf-email" className="filtre-label">E-mail</label>
                        <input
                          id="pf-email"
                          className="filtre-champ"
                          type="email"
                          autoComplete="email"
                          value={formulaire.email}
                          onChange={(e) => setFormulaire({ ...formulaire, email: e.target.value })}
                        />
                      </div>
                    </div>

                    <p className="profil-note">
                      L’identifiant, le rôle et la coopérative sont gérés par la SOAM et ne se modifient pas ici.
                    </p>

                    {erreurCompte && <Alerte type="erreur">{erreurCompte}</Alerte>}

                    <div className="profil-actions">
                      <button type="button" className="btn-secondaire" onClick={annulerEdition} disabled={envoi}>
                        <X size={16} aria-hidden="true" />
                        Annuler
                      </button>
                      <button type="submit" className="btn-primary" disabled={envoi}>
                        <Save size={16} aria-hidden="true" />
                        {envoi ? 'Enregistrement…' : 'Enregistrer'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {/* ----- Sécurité ----- */}
            {onglet === 'securite' && (
              <div className="card profil-carte-etroite">
                <div className="carte-entete-profil">
                  <h3 className="carte-titre">{t('securite.titre')}</h3>
                </div>

                {message && <Alerte type="succes">{message}</Alerte>}

                <form onSubmit={soumettreMotDePasse} noValidate aria-busy={envoi} className="profil-champs-verticaux">
                  <div className="filtre">
                    <label htmlFor="pw-ancien" className="filtre-label">{t('securite.actuel')}</label>
                    <input
                      id="pw-ancien"
                      className="filtre-champ"
                      type="password"
                      autoComplete="current-password"
                      value={ancien}
                      onChange={(e) => setAncien(e.target.value)}
                    />
                  </div>

                  <div className="filtre">
                    <label htmlFor="pw-nouveau" className="filtre-label">{t('securite.nouveau')}</label>
                    <div className="profil-saisie">
                      <input
                        id="pw-nouveau"
                        className="filtre-champ"
                        type={voirMotDePasse ? 'text' : 'password'}
                        autoComplete="new-password"
                        aria-describedby="pw-aide"
                        value={nouveau}
                        onChange={(e) => setNouveau(e.target.value)}
                      />
                      <button
                        type="button"
                        className="profil-oeil"
                        aria-label={voirMotDePasse ? 'Masquer les mots de passe' : 'Afficher les mots de passe'}
                        aria-pressed={voirMotDePasse}
                        onClick={() => setVoirMotDePasse((v) => !v)}
                      >
                        {voirMotDePasse ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
                      </button>
                    </div>
                    <span id="pw-aide" className="profil-aide">
                      {LONGUEUR_MIN_MOT_DE_PASSE} caractères minimum
                    </span>
                  </div>

                  <div className="filtre">
                    <label htmlFor="pw-confirmation" className="filtre-label">{t('securite.confirmer')}</label>
                    <input
                      id="pw-confirmation"
                      className="filtre-champ"
                      type={voirMotDePasse ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmation}
                      onChange={(e) => setConfirmation(e.target.value)}
                    />
                  </div>

                  {erreur && <Alerte type="erreur">{erreur}</Alerte>}

                  <div className="profil-actions">
                    <button type="submit" className="btn-primary" disabled={envoi}>
                      <KeyRound size={16} aria-hidden="true" />
                      {envoi ? t('commun.chargement') : t('securite.bouton')}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* ----- Paramètres ----- */}
            {onglet === 'parametres' && (
              <>
                <div className="card">
                  <h3 className="carte-titre">{t('param.apparence')}</h3>
                  <p className="profil-description">{t('param.apparenceDesc')}</p>

                  <div className="theme-cartes" role="group" aria-label={t('param.apparence')}>
                    <button
                      type="button"
                      className={`theme-carte ${theme === 'clair' ? 'actif' : ''}`}
                      aria-pressed={theme === 'clair'}
                      onClick={() => setTheme('clair')}
                    >
                      <span className="apercu clair" aria-hidden="true" />
                      <span className="theme-carte-titre">
                        <Sun size={18} aria-hidden="true" /> {t('param.clair')}
                        {theme === 'clair' && <Check size={16} className="coche" aria-hidden="true" />}
                      </span>
                    </button>

                    <button
                      type="button"
                      className={`theme-carte ${theme === 'sombre' ? 'actif' : ''}`}
                      aria-pressed={theme === 'sombre'}
                      onClick={() => setTheme('sombre')}
                    >
                      <span className="apercu sombre" aria-hidden="true" />
                      <span className="theme-carte-titre">
                        <Moon size={18} aria-hidden="true" /> {t('param.sombre')}
                        {theme === 'sombre' && <Check size={16} className="coche" aria-hidden="true" />}
                      </span>
                    </button>

                    <button
                      type="button"
                      className={`theme-carte ${theme === 'savane' ? 'actif' : ''}`}
                      aria-pressed={theme === 'savane'}
                      onClick={() => setTheme('savane')}
                    >
                      <span className="apercu savane" aria-hidden="true" />
                      <span className="theme-carte-titre">
                        <Palette size={18} aria-hidden="true" /> Savane
                        {theme === 'savane' && <Check size={16} className="coche" aria-hidden="true" />}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="card">
                  <h3 className="carte-titre">{t('param.langue')}</h3>
                  <p className="profil-description">{t('param.langueDesc')}</p>

                  <div className="theme-cartes" role="group" aria-label={t('param.langue')}>
                    {LANGUES.map((l) => {
                      const actif = langue === l.code;
                      return (
                        <button
                          key={l.code}
                          type="button"
                          className={`theme-carte ${actif ? 'actif' : ''}`}
                          aria-pressed={actif}
                          onClick={() => setLangue(l.code)}
                        >
                          <span className="theme-carte-titre">
                            <Languages size={18} aria-hidden="true" /> {l.libelle}
                            {actif && <Check size={16} className="coche" aria-hidden="true" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </AppLayout>
  );
}