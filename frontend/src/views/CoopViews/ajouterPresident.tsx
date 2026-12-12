import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { User, Calendar, MapPin, Mail, Lock, Eye, EyeOff, UserPlus, X, ArrowLeft, AlertCircle } from 'lucide-react';
import AppLayout from '../../components/AppLayout';
import ChampForm from '../../components/ChampForm';
import { getCooperative } from '../../services/cooperative.service';
import type { Cooperative } from '../../services/cooperative.service';
import { creerPresident } from '../../services/profil.service';
import '../../styles/dashboard.css';
import './cooperative.css';

type Cle = 'nom' | 'prenom' | 'dateNaissance' | 'email' | 'motDePasse' | 'confirmation';
type Erreurs = Partial<Record<Cle, string>>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LONGUEUR_MIN = 6;

export default function AjouterPresident() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [coop, setCoop] = useState<Cooperative | null>(null);
  const [chargementCoop, setChargementCoop] = useState(true);
  const [erreurChargement, setErreurChargement] = useState('');

  const [nom, setNom] = useState('');
  const [prenom, setPrenom] = useState('');
  const [dateNaissance, setDateNaissance] = useState('');
  const [adresse, setAdresse] = useState('');
  const [email, setEmail] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [voirMotDePasse, setVoirMotDePasse] = useState(false);

  const [erreurs, setErreurs] = useState<Erreurs>({});
  const [bandeau, setBandeau] = useState('');
  const [envoi, setEnvoi] = useState(false);

  const aujourdhui = new Date().toISOString().slice(0, 10);

  function chargerCoop() {
    if (!id) return;
    setChargementCoop(true);
    setErreurChargement('');
    getCooperative(id)
      .then(setCoop)
      .catch(() => setErreurChargement('La coopérative est introuvable. Retournez à la liste et réessayez.'))
      .finally(() => setChargementCoop(false));
  }

  useEffect(() => {
    chargerCoop();
  }, [id]);

  // Une erreur disparaît dès que le champ concerné est corrigé
  function effacerErreur(cle: Cle) {
    setErreurs((e) => {
      if (!e[cle]) return e;
      const suivant = { ...e };
      delete suivant[cle];
      return suivant;
    });
  }

  // Vérifie tous les champs et renvoie le premier champ en erreur, ou null
  function controler(): Cle | null {
    const e: Erreurs = {};
    if (nom.trim() === '') e.nom = 'Le nom est obligatoire.';
    if (prenom.trim() === '') e.prenom = 'Le prénom est obligatoire.';
    if (dateNaissance && dateNaissance > aujourdhui) {
      e.dateNaissance = 'La date de naissance ne peut pas être dans le futur.';
    }
    if (email.trim() === '') e.email = 'L’adresse e-mail est obligatoire.';
    else if (!EMAIL_RE.test(email.trim())) e.email = 'Cette adresse e-mail n’est pas valide.';
    if (motDePasse.length < LONGUEUR_MIN) {
      e.motDePasse = `Le mot de passe doit contenir au moins ${LONGUEUR_MIN} caractères.`;
    }
    if (confirmation !== motDePasse) e.confirmation = 'Les deux mots de passe ne sont pas identiques.';

    setErreurs(e);
    const premier = (['nom', 'prenom', 'dateNaissance', 'email', 'motDePasse', 'confirmation'] as Cle[]).find(
      (cle) => e[cle]
    );
    return premier ?? null;
  }

  function identifiantChamp(cle: Cle): string {
    return `pres-${cle === 'motDePasse' ? 'mdp' : cle === 'dateNaissance' ? 'naissance' : cle}`;
  }

  async function soumettre(ev: FormEvent) {
    ev.preventDefault();
    setBandeau('');
    if (!id) return;

    const premierEnErreur = controler();
    if (premierEnErreur) {
      document.getElementById(identifiantChamp(premierEnErreur))?.focus();
      return;
    }

    setEnvoi(true);
    try {
      await creerPresident({
        idCoop: id,
        nom: nom.trim(),
        prenom: prenom.trim(),
        dateNaissance,
        adresse: adresse.trim(),
        email: email.trim(),
        motDePasse,
      });
      navigate('/cooperatives', {
        state: { message: `Le compte du président de « ${coop?.nomCoop ?? ''} » a été créé.` },
      });
    } catch (err: any) {
      setBandeau(err?.response?.data?.message ?? 'La création du compte a échoué. Vérifiez les informations, puis réessayez.');
    } finally {
      setEnvoi(false);
    }
  }

  const boutonRetour = (
    <Link to="/cooperatives" className="btn-lien" aria-label="Revenir à la liste des coopératives">
      <ArrowLeft size={16} aria-hidden="true" />
      Retour
    </Link>
  );

  const titre = coop ? `Président : ${coop.nomCoop}` : 'Créer le compte du président';

  return (
    <AppLayout titre={titre} actionEntete={boutonRetour}>
      <div className="presidents-entete">
        {chargementCoop && (
          <div className="dash-chargement" role="status">
            <span className="dash-spinner" aria-hidden="true" />
            <span>Chargement de la coopérative…</span>
          </div>
        )}

        {erreurChargement && (
          <div className="dash-alerte erreur" role="alert">
            <AlertCircle size={18} aria-hidden="true" />
            <span className="dash-alerte-texte">{erreurChargement}</span>
            <button type="button" className="btn-lien" onClick={chargerCoop}>
              Réessayer
            </button>
          </div>
        )}

        {coop && (
          <p className="presidents-intro">
            Coopérative : <strong>{coop.nomCoop}</strong> ({coop.idCoop}). Le président se connectera avec
            l’adresse e-mail et le mot de passe définis ici.
          </p>
        )}
      </div>

      {coop && (
        <form className="form-carte ajout-president" onSubmit={soumettre} noValidate aria-label="Informations du président">
          <h2 className="form-titre">Identité</h2>
          <p className="form-sous-titre">Ces informations identifient le président de la coopérative.</p>

          <div className="form-grille">
            <ChampForm id="pres-nom" label="Nom" icone={User} obligatoire erreur={erreurs.nom}>
              <input
                id="pres-nom"
                className={`form-input${erreurs.nom ? ' invalide' : ''}`}
                value={nom}
                onChange={(e) => {
                  setNom(e.target.value);
                  effacerErreur('nom');
                }}
                maxLength={100}
                aria-invalid={Boolean(erreurs.nom)}
              />
            </ChampForm>

            <ChampForm id="pres-prenom" label="Prénom" icone={User} obligatoire erreur={erreurs.prenom}>
              <input
                id="pres-prenom"
                className={`form-input${erreurs.prenom ? ' invalide' : ''}`}
                value={prenom}
                onChange={(e) => {
                  setPrenom(e.target.value);
                  effacerErreur('prenom');
                }}
                maxLength={100}
                aria-invalid={Boolean(erreurs.prenom)}
              />
            </ChampForm>

            <ChampForm
              id="pres-naissance"
              label="Date de naissance"
              icone={Calendar}
              erreur={erreurs.dateNaissance}
              aide="Facultative"
            >
              <input
                id="pres-naissance"
                type="date"
                className={`form-input${erreurs.dateNaissance ? ' invalide' : ''}`}
                value={dateNaissance}
                max={aujourdhui}
                onChange={(e) => {
                  setDateNaissance(e.target.value);
                  effacerErreur('dateNaissance');
                }}
                aria-invalid={Boolean(erreurs.dateNaissance)}
              />
            </ChampForm>

            <ChampForm id="pres-adresse" label="Adresse" icone={MapPin} pleine aide="Facultative">
              <input
                id="pres-adresse"
                className="form-input"
                value={adresse}
                onChange={(e) => setAdresse(e.target.value)}
                maxLength={200}
                placeholder="Ex. Ankofafa Ambony, Fianarantsoa"
              />
            </ChampForm>
          </div>

          <h2 className="form-titre ajout-president-titre">Accès</h2>
          <p className="form-sous-titre">Le président se connecte avec cette adresse e-mail et ce mot de passe.</p>

          <div className="form-grille">
            <ChampForm id="pres-email" label="Adresse e-mail" icone={Mail} obligatoire pleine erreur={erreurs.email}>
              <input
                id="pres-email"
                type="email"
                className={`form-input${erreurs.email ? ' invalide' : ''}`}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  effacerErreur('email');
                }}
                autoComplete="off"
                aria-invalid={Boolean(erreurs.email)}
              />
            </ChampForm>

            <ChampForm
              id="pres-mdp"
              label="Mot de passe"
              icone={Lock}
              obligatoire
              erreur={erreurs.motDePasse}
              aide={`${LONGUEUR_MIN} caractères minimum`}
            >
              <div className="ajout-president-saisie">
                <input
                  id="pres-mdp"
                  type={voirMotDePasse ? 'text' : 'password'}
                  className={`form-input avec-oeil${erreurs.motDePasse ? ' invalide' : ''}`}
                  value={motDePasse}
                  onChange={(e) => {
                    setMotDePasse(e.target.value);
                    effacerErreur('motDePasse');
                  }}
                  autoComplete="new-password"
                  aria-invalid={Boolean(erreurs.motDePasse)}
                />
                <button
                  type="button"
                  className="ajout-president-oeil"
                  aria-label={voirMotDePasse ? 'Masquer les mots de passe' : 'Afficher les mots de passe'}
                  aria-pressed={voirMotDePasse}
                  onClick={() => setVoirMotDePasse((v) => !v)}
                >
                  {voirMotDePasse ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
                </button>
              </div>
            </ChampForm>

            <ChampForm
              id="pres-confirmation"
              label="Confirmer le mot de passe"
              icone={Lock}
              obligatoire
              erreur={erreurs.confirmation}
            >
              <input
                id="pres-confirmation"
                type={voirMotDePasse ? 'text' : 'password'}
                className={`form-input${erreurs.confirmation ? ' invalide' : ''}`}
                value={confirmation}
                onChange={(e) => {
                  setConfirmation(e.target.value);
                  effacerErreur('confirmation');
                }}
                autoComplete="new-password"
                aria-invalid={Boolean(erreurs.confirmation)}
              />
            </ChampForm>
          </div>

          {bandeau && (
            <div className="dash-alerte erreur ajout-president-bandeau" role="alert">
              <AlertCircle size={18} aria-hidden="true" />
              <span className="dash-alerte-texte">{bandeau}</span>
            </div>
          )}

          <div className="form-actions">
            <button type="button" className="form-btn-secondaire" onClick={() => navigate('/cooperatives')}>
              <X size={16} aria-hidden="true" /> Annuler
            </button>
            <button type="submit" className="form-btn-principal" disabled={envoi}>
              <UserPlus size={16} aria-hidden="true" /> {envoi ? 'Création en cours…' : 'Créer le compte'}
            </button>
          </div>
        </form>
      )}
    </AppLayout>
  );
}