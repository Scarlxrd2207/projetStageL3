import { useId, useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Wheat, Building2, ShoppingCart, Package, MessageSquare, Mail, Lock, Eye, EyeOff, LogIn, AlertCircle } from 'lucide-react';
import { login } from '../../services/auth.service';
import { enregistrerSession } from '../../utils/session';
import Logo from '../../components/logo';
import './connexion.css';

type Role = 'RESPONSABLE' | 'PRESIDENT';

export default function Connexion() {
  const navigate = useNavigate();
  const idEmail = useId();
  const idMotDePasse = useId();
  const idErreur = useId();

  const [email, setEmail] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [voir, setVoir] = useState(false);
  const [erreur, setErreur] = useState('');
  const [envoi, setEnvoi] = useState(false);

  const champsIncomplets = !email.trim() || !motDePasse;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (champsIncomplets || envoi) return;

    setErreur('');
    setEnvoi(true);
    try {
      const u = await login(email.trim(), motDePasse);
      enregistrerSession({
        idUser: u.idUser,
        email: u.email,
        role: u.role as Role,
        idCoop: u.idCoop,
        nomCoop: u.nomCoop,
      });
      navigate(u.role === 'RESPONSABLE' ? '/dashboard/responsable' : '/dashboard/president');
    } catch (err: any) {
      setErreur(
        err?.response?.data?.message ??
          'Connexion impossible. Vérifiez votre connexion internet, ou que le serveur est bien lancé, puis réessayez.'
      );
      // Le focus revient sur le champ e-mail pour corriger rapidement
      document.getElementById(idEmail)?.focus();
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <div className="connexion-fond">
      <div className="connexion-carte">
        <section className="connexion-visuel" aria-labelledby="visuel-titre">
          <div className="connexion-visuel-haut">
            <Wheat size={44} aria-hidden="true" />
            <h2 id="visuel-titre" className="connexion-marque">SOAM</h2>
            <p className="connexion-accroche">
              Achats et livraisons des coopératives de base : commandes, stock, paiements et messages, en temps réel.
            </p>
          </div>

          <ul className="connexion-modules" aria-label="Modules de l'application">
            <li><Building2 size={20} aria-hidden="true" /> Coopératives</li>
            <li><ShoppingCart size={20} aria-hidden="true" /> Commandes</li>
            <li><Package size={20} aria-hidden="true" /> Stock</li>
            <li><MessageSquare size={20} aria-hidden="true" /> Messages</li>
          </ul>
        </section>

        <section className="connexion-formulaire" aria-labelledby="connexion-titre">
          <div className="connexion-logo">
            <Logo taille="grand" />
          </div>

          <h1 id="connexion-titre">Connexion</h1>
          <p className="connexion-sous-titre">Connectez-vous à votre espace.</p>

          <form onSubmit={handleSubmit} noValidate aria-describedby={erreur ? idErreur : undefined}>
            <div className="connexion-champ">
              <label htmlFor={idEmail}>Adresse e-mail</label>
              <div className="connexion-saisie">
                <Mail size={18} className="connexion-icone" aria-hidden="true" />
                <input
                  id={idEmail}
                  type="email"
                  placeholder="nom@exemple.mg"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="username"
                  autoFocus
                  required
                />
              </div>
            </div>

            <div className="connexion-champ">
              <label htmlFor={idMotDePasse}>Mot de passe</label>
              <div className="connexion-saisie">
                <Lock size={18} className="connexion-icone" aria-hidden="true" />
                <input
                  id={idMotDePasse}
                  type={voir ? 'text' : 'password'}
                  value={motDePasse}
                  onChange={(e) => setMotDePasse(e.target.value)}
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  className="connexion-oeil"
                  aria-label={voir ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  aria-pressed={voir}
                  onClick={() => setVoir((v) => !v)}
                >
                  {voir ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="connexion-bouton"
              disabled={envoi || champsIncomplets}
              aria-disabled={envoi || champsIncomplets}
            >
              <LogIn size={18} aria-hidden="true" />
              {envoi ? 'Connexion en cours…' : 'Se connecter'}
            </button>

            {/* Message de statut annoncé pendant l'envoi */}
            <p className="sr-only" role="status" aria-live="polite">
              {envoi ? 'Connexion en cours, veuillez patienter.' : ''}
            </p>
          </form>

          {erreur && (
            <div id={idErreur} className="connexion-erreur" role="alert">
              <AlertCircle size={18} aria-hidden="true" />
              <span>{erreur}</span>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}