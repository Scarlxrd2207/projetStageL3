import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import { ShieldCheck, ShieldOff, Pencil, Save, X, Lock, User, Mail, Calendar, MapPin, KeyRound, AlertCircle } from 'lucide-react';
import AppLayout from '../../components/AppLayout';
import ChampForm from '../../components/ChampForm';
import { getPresidents, modifierPresident, changerActifPresident } from '../../services/president.service';
import type { PresidentLigne } from '../../services/president.service';
import '../../styles/dashboard.css';
import './cooperative.css';

type Formulaire = {
  nom: string;
  prenom: string;
  dateNaissance: string;
  adresse: string;
  email: string;
  nouveauMotDePasse: string;
};

type Erreurs = Partial<Record<keyof Formulaire, string>>;

type Confirmation = { type: 'modif' } | { type: 'actif'; cible: PresidentLigne; actif: boolean };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DUREE_MESSAGE_MS = 6000;

function messageDe(err: unknown, defaut: string): string {
  const e = err as { response?: { data?: { message?: string } } };
  return e.response?.data?.message ?? defaut;
}

// "2026-11-18" devient "18/11/2026"
function dateFr(iso: string | null): string {
  if (!iso) return '—';
  const [annee, mois, jour] = iso.slice(0, 10).split('-');
  return `${jour}/${mois}/${annee}`;
}

// Initiales de l'avatar : "Jean Rakoto" devient "JR"
function initiales(p: PresidentLigne): string {
  const source = `${p.prenom ?? ''} ${p.nom ?? ''}`.trim() || p.email;
  return source
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((m) => m[0])
    .join('')
    .toUpperCase();
}

export default function GererPresidents() {
  const [presidents, setPresidents] = useState<PresidentLigne[]>([]);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState('');
  const [message, setMessage] = useState('');

  const [edition, setEdition] = useState<PresidentLigne | null>(null);
  const [form, setForm] = useState<Formulaire>({
    nom: '', prenom: '', dateNaissance: '', adresse: '', email: '', nouveauMotDePasse: '',
  });
  const [erreursForm, setErreursForm] = useState<Erreurs>({});

  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [motDePasseResp, setMotDePasseResp] = useState('');
  const [erreurModal, setErreurModal] = useState('');
  const [envoi, setEnvoi] = useState(false);

  // Bouton qui a ouvert la confirmation : le focus y revient à la fermeture
  const declencheurRef = useRef<HTMLElement | null>(null);
  const formulaireRef = useRef<HTMLFormElement | null>(null);

  const aujourdhui = new Date().toISOString().slice(0, 10);

  const charger = useCallback(() => {
    getPresidents()
      .then((liste) => {
        setPresidents(liste);
        setErreur('');
      })
      .catch((err) => setErreur(messageDe(err, 'Les présidents n’ont pas pu être chargés. Réessayez.')))
      .finally(() => setChargement(false));
  }, []);

  useEffect(() => {
    charger();
  }, [charger]);

  // Message de confirmation : disparaît après un délai, sauf en cas de changement
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(''), DUREE_MESSAGE_MS);
    return () => clearTimeout(t);
  }, [message]);

  // Échap ferme la confirmation
  useEffect(() => {
    if (!confirmation) return;
    function touche(e: globalThis.KeyboardEvent) {
      if (e.key === 'Escape') annulerConfirmation();
    }
    window.addEventListener('keydown', touche);
    return () => window.removeEventListener('keydown', touche);
  }, [confirmation]);

  function ouvrirEdition(p: PresidentLigne, declencheur: HTMLElement) {
    declencheurRef.current = declencheur;
    setErreur('');
    setMessage('');
    setEdition(p);
    setForm({
      nom: p.nom ?? '',
      prenom: p.prenom ?? '',
      dateNaissance: p.dateNaissance ?? '',
      adresse: p.adresse ?? '',
      email: p.email,
      nouveauMotDePasse: '',
    });
    setErreursForm({});
    // Le focus passe au formulaire, pour que le lecteur d'écran annonce l'édition
    setTimeout(() => formulaireRef.current?.querySelector<HTMLInputElement>('input')?.focus(), 0);
  }

  function fermerEdition() {
    setEdition(null);
    setErreursForm({});
    declencheurRef.current?.focus();
  }

  function controler(): Erreurs {
    const e: Erreurs = {};
    if (form.nom.trim() === '') e.nom = 'Le nom est obligatoire.';
    if (form.prenom.trim() === '') e.prenom = 'Le prénom est obligatoire.';
    if (form.dateNaissance && form.dateNaissance > aujourdhui) {
      e.dateNaissance = 'La date de naissance ne peut pas être dans le futur.';
    }
    if (form.email.trim() === '') e.email = 'L’adresse e-mail est obligatoire.';
    else if (!EMAIL_RE.test(form.email.trim())) e.email = 'Cette adresse e-mail n’est pas valide.';
    if (form.nouveauMotDePasse !== '' && form.nouveauMotDePasse.length < 6) {
      e.nouveauMotDePasse = 'Le mot de passe doit contenir au moins 6 caractères.';
    }
    return e;
  }

  function soumettre(ev: FormEvent) {
    ev.preventDefault();
    const e = controler();
    setErreursForm(e);
    if (Object.keys(e).length > 0) {
      // Le focus va sur le premier champ en erreur
      const premier = Object.keys(e)[0];
      document.getElementById(`gp-${premier === 'dateNaissance' ? 'naissance' : premier === 'nouveauMotDePasse' ? 'mdp' : premier}`)?.focus();
      return;
    }
    declencheurRef.current = document.activeElement as HTMLElement;
    setMotDePasseResp('');
    setErreurModal('');
    setConfirmation({ type: 'modif' });
  }

  function demanderActivation(p: PresidentLigne, declencheur: HTMLElement) {
    declencheurRef.current = declencheur;
    setErreur('');
    setMessage('');
    setMotDePasseResp('');
    setErreurModal('');
    setConfirmation({ type: 'actif', cible: p, actif: p.actifUtilisateur !== 'Oui' });
  }

  async function confirmer(ev: FormEvent) {
    ev.preventDefault();
    if (!confirmation) return;
    if (motDePasseResp === '') {
      setErreurModal('Saisissez votre mot de passe pour confirmer.');
      return;
    }

    setEnvoi(true);
    setErreurModal('');
    try {
      if (confirmation.type === 'modif' && edition) {
        await modifierPresident(edition.idUser, {
          nom: form.nom.trim(),
          prenom: form.prenom.trim(),
          dateNaissance: form.dateNaissance,
          adresse: form.adresse.trim(),
          email: form.email.trim(),
          nouveauMotDePasse: form.nouveauMotDePasse || undefined,
          motDePasseResponsable: motDePasseResp,
        });
        setMessage('Les informations du président ont été modifiées.');
        setEdition(null);
        setErreursForm({});
      } else if (confirmation.type === 'actif') {
        await changerActifPresident(confirmation.cible.idUser, confirmation.actif, motDePasseResp);
        setMessage(
          confirmation.actif
            ? 'Le compte du président a été réactivé.'
            : 'Le compte du président a été désactivé.'
        );
      }
      setConfirmation(null);
      setMotDePasseResp('');
      charger();
      declencheurRef.current?.focus();
    } catch (err) {
      setErreurModal(messageDe(err, 'La confirmation n’a pas abouti. Vérifiez votre mot de passe.'));
    } finally {
      setEnvoi(false);
    }
  }

  function annulerConfirmation() {
    setConfirmation(null);
    setMotDePasseResp('');
    setErreurModal('');
    declencheurRef.current?.focus();
  }

  const titreModal =
    confirmation?.type === 'modif'
      ? 'Confirmer la modification'
      : confirmation?.type === 'actif' && confirmation.actif
        ? 'Réactiver le compte'
        : 'Désactiver le compte';

  const texteModal =
    confirmation?.type === 'modif'
      ? 'Les informations du président seront modifiées.'
      : confirmation?.type === 'actif'
        ? confirmation.actif
          ? `Le compte de ${confirmation.cible.prenom ?? ''} ${confirmation.cible.nom ?? ''} pourra de nouveau se connecter.`
          : `Le compte de ${confirmation.cible.prenom ?? ''} ${confirmation.cible.nom ?? ''} ne pourra plus se connecter.`
        : '';

  return (
    <AppLayout titre="Présidents">
      <div className="presidents-entete">
        <p className="presidents-intro">
          Toute modification ou désactivation demande votre mot de passe pour confirmation.
        </p>
      </div>

      {message && (
        <div className="dash-alerte succes" role="status">
          <span className="dash-alerte-texte">{message}</span>
        </div>
      )}

      {erreur && (
        <div className="dash-alerte erreur" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <span className="dash-alerte-texte">{erreur}</span>
          <button type="button" className="btn-lien" onClick={charger}>
            Réessayer
          </button>
        </div>
      )}

      {/* Formulaire de modification */}
      {edition && (
        <form
          ref={formulaireRef}
          className="form-carte presidents-form"
          onSubmit={soumettre}
          noValidate
          aria-labelledby="titre-edition"
        >
          <h2 id="titre-edition" className="form-titre">Modifier le président</h2>
          <p className="form-sous-titre">
            {edition.nomCoop ?? 'Coopérative'} · identifiant {edition.idUser}
          </p>

          <div className="form-grille">
            <ChampForm id="gp-nom" label="Nom" icone={User} obligatoire erreur={erreursForm.nom}>
              <input
                id="gp-nom"
                className={`form-input${erreursForm.nom ? ' invalide' : ''}`}
                value={form.nom}
                onChange={(e) => setForm({ ...form, nom: e.target.value })}
                maxLength={100}
                aria-invalid={Boolean(erreursForm.nom)}
              />
            </ChampForm>

            <ChampForm id="gp-prenom" label="Prénom" icone={User} obligatoire erreur={erreursForm.prenom}>
              <input
                id="gp-prenom"
                className={`form-input${erreursForm.prenom ? ' invalide' : ''}`}
                value={form.prenom}
                onChange={(e) => setForm({ ...form, prenom: e.target.value })}
                maxLength={100}
                aria-invalid={Boolean(erreursForm.prenom)}
              />
            </ChampForm>

            <ChampForm
              id="gp-naissance"
              label="Date de naissance"
              icone={Calendar}
              erreur={erreursForm.dateNaissance}
            >
              <input
                id="gp-naissance"
                type="date"
                className={`form-input${erreursForm.dateNaissance ? ' invalide' : ''}`}
                value={form.dateNaissance}
                max={aujourdhui}
                onChange={(e) => setForm({ ...form, dateNaissance: e.target.value })}
                aria-invalid={Boolean(erreursForm.dateNaissance)}
              />
            </ChampForm>

            <ChampForm id="gp-adresse" label="Adresse" icone={MapPin}>
              <input
                id="gp-adresse"
                className="form-input"
                value={form.adresse}
                onChange={(e) => setForm({ ...form, adresse: e.target.value })}
                maxLength={200}
              />
            </ChampForm>

            <ChampForm
              id="gp-email"
              label="Adresse e-mail"
              icone={Mail}
              obligatoire
              pleine
              erreur={erreursForm.email}
            >
              <input
                id="gp-email"
                type="email"
                className={`form-input${erreursForm.email ? ' invalide' : ''}`}
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                autoComplete="off"
                aria-invalid={Boolean(erreursForm.email)}
              />
            </ChampForm>

            <ChampForm
              id="gp-mdp"
              label="Nouveau mot de passe"
              icone={KeyRound}
              pleine
              erreur={erreursForm.nouveauMotDePasse}
              aide="Laissez vide pour garder le mot de passe actuel. 6 caractères minimum."
            >
              <input
                id="gp-mdp"
                type="password"
                className={`form-input${erreursForm.nouveauMotDePasse ? ' invalide' : ''}`}
                value={form.nouveauMotDePasse}
                onChange={(e) => setForm({ ...form, nouveauMotDePasse: e.target.value })}
                autoComplete="new-password"
                aria-invalid={Boolean(erreursForm.nouveauMotDePasse)}
              />
            </ChampForm>
          </div>

          <div className="form-actions">
            <button type="button" className="form-btn-secondaire" onClick={fermerEdition}>
              <X size={16} aria-hidden="true" /> Annuler
            </button>
            <button type="submit" className="form-btn-principal">
              <Save size={16} aria-hidden="true" /> Enregistrer les modifications
            </button>
          </div>
        </form>
      )}

      {/* Liste des présidents */}
      <section className="card" aria-labelledby="titre-liste-presidents">
        <div className="carte-entete">
          <h2 id="titre-liste-presidents" className="carte-titre">Liste des présidents</h2>
          {!chargement && presidents.length > 0 && (
            <span className="dash-compteur" role="status" aria-live="polite">
              {presidents.length} président{presidents.length > 1 ? 's' : ''}
            </span>
          )}
        </div>

        {chargement && (
          <div className="dash-chargement" role="status">
            <span className="dash-spinner" aria-hidden="true" />
            <span>Chargement des présidents…</span>
          </div>
        )}

        {!chargement && presidents.length === 0 && !erreur && (
          <div className="dash-vide">
            <p>Aucun président enregistré pour le moment.</p>
          </div>
        )}

        {!chargement && presidents.length > 0 && (
          <div className="table-wrap">
            <table className="table">
              <caption className="sr-only">Présidents de coopérative, avec leurs actions</caption>
              <thead>
                <tr>
                  <th scope="col">Président</th>
                  <th scope="col">Coopérative</th>
                  <th scope="col">Adresse e-mail</th>
                  <th scope="col">Naissance</th>
                  <th scope="col">Statut</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {presidents.map((p) => {
                  const actif = p.actifUtilisateur === 'Oui';
                  const nomComplet = `${p.prenom ?? ''} ${p.nom ?? ''}`.trim() || p.email;
                  return (
                    <tr key={p.idUser}>
                      <td>
                        <div className="presidents-personne">
                          <span className="presidents-avatar" aria-hidden="true">{initiales(p)}</span>
                          <span className="col-fort">{nomComplet}</span>
                        </div>
                      </td>
                      <td>{p.nomCoop ?? p.idCoop ?? '—'}</td>
                      <td>{p.email}</td>
                      <td>
                        <time dateTime={p.dateNaissance?.slice(0, 10) ?? undefined}>
                          {dateFr(p.dateNaissance)}
                        </time>
                      </td>
                      <td>
                        <span className={`badge ${actif ? 'livree' : 'refusee'}`}>
                          {actif ? 'Actif' : 'Désactivé'}
                        </span>
                      </td>
                      <td>
                        <div className="actions-ligne">
                          <button
                            type="button"
                            className="btn-lien"
                            onClick={(e) => ouvrirEdition(p, e.currentTarget)}
                            aria-label={`Modifier ${nomComplet}`}
                          >
                            <Pencil size={14} aria-hidden="true" /> Modifier
                          </button>
                          <button
                            type="button"
                            className={actif ? 'btn-danger' : 'btn-reactiver'}
                            onClick={(e) => demanderActivation(p, e.currentTarget)}
                            aria-label={`${actif ? 'Désactiver' : 'Réactiver'} ${nomComplet}`}
                          >
                            {actif ? <ShieldOff size={14} aria-hidden="true" /> : <ShieldCheck size={14} aria-hidden="true" />}
                            {actif ? 'Désactiver' : 'Réactiver'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Confirmation par mot de passe */}
      {confirmation && (
        <div
          className="modal-fond"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) annulerConfirmation();
          }}
        >
          <form
            className="form-carte modal"
            onSubmit={confirmer}
            noValidate
            role="dialog"
            aria-modal="true"
            aria-labelledby="titre-confirmation"
            aria-describedby="texte-confirmation"
          >
            <h2 id="titre-confirmation" className="form-titre modal-titre">
              <Lock size={18} aria-hidden="true" /> {titreModal}
            </h2>
            <p id="texte-confirmation" className="form-sous-titre">{texteModal}</p>

            <div className="form-champ pleine">
              <label className="form-label" htmlFor="gp-mdp-resp">
                Votre mot de passe (responsable)
                <span className="obligatoire" aria-hidden="true"> *</span>
              </label>
              <div className="form-entree avec-icone">
                <Lock size={16} aria-hidden="true" />
                <input
                  id="gp-mdp-resp"
                  type="password"
                  className={`form-input${erreurModal ? ' invalide' : ''}`}
                  value={motDePasseResp}
                  onChange={(e) => setMotDePasseResp(e.target.value)}
                  autoFocus
                  autoComplete="current-password"
                  aria-invalid={Boolean(erreurModal)}
                  aria-describedby={erreurModal ? 'erreur-confirmation' : undefined}
                />
              </div>
              {erreurModal && (
                <span id="erreur-confirmation" className="form-erreur-champ" role="alert">
                  {erreurModal}
                </span>
              )}
            </div>

            <div className="form-actions">
              <button type="button" className="form-btn-secondaire" onClick={annulerConfirmation}>
                <X size={16} aria-hidden="true" /> Annuler
              </button>
              <button
                type="submit"
                className={confirmation.type === 'actif' && confirmation.actif ? 'form-btn-principal' : 'form-btn-danger'}
                disabled={envoi}
              >
                {envoi ? 'Confirmation…' : 'Confirmer'}
              </button>
            </div>
          </form>
        </div>
      )}
    </AppLayout>
  );
}