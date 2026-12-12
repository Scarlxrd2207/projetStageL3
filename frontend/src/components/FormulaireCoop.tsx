import { useState } from 'react';
import type { FormEvent } from 'react';
import { Building2, MapPin, Calendar, Save, X } from 'lucide-react';
import ChampForm from './ChampForm';
import ChampRecherche from './ChampRecherche';
import { NOMS_DISTRICTS, communesDe } from '../utils/localites';
import type { DonneesCooperative } from '../services/cooperative.service';

type Props = {
  initial: DonneesCooperative;
  libelleBouton: string;
  onSubmit: (d: DonneesCooperative) => Promise<string | null>;
  onAnnuler: () => void;
};

type Cle = 'nomCoop' | 'districtCoop' | 'communeCoop' | 'fokotanyCoop' | 'dateAdhesion';
type Erreurs = Partial<Record<Cle, string>>;

const aujourdhui = (): string => new Date().toISOString().slice(0, 10);

export default function FormulaireCoop({ initial, libelleBouton, onSubmit, onAnnuler }: Props) {
  const [nomCoop, setNomCoop] = useState(initial.nomCoop);
  const [districtCoop, setDistrictCoop] = useState(initial.districtCoop);
  const [communeCoop, setCommuneCoop] = useState(initial.communeCoop);
  const [fokotanyCoop, setFokotanyCoop] = useState(initial.fokotanyCoop);
  const [dateAdhesion, setDateAdhesion] = useState(initial.dateAdhesion || aujourdhui());
  const [erreurs, setErreurs] = useState<Erreurs>({});
  const [bandeau, setBandeau] = useState('');
  const [envoi, setEnvoi] = useState(false);

  const communes = districtCoop ? communesDe(districtCoop) : [];

  // Changer de district remet la commune à zéro
  function changerDistrict(valeur: string) {
    setDistrictCoop(valeur);
    setCommuneCoop('');
  }

  function controler(): boolean {
    const e: Erreurs = {};
    if (nomCoop.trim() === '') e.nomCoop = 'Le nom de la coopérative est obligatoire';

    if (!districtCoop) e.districtCoop = 'Choisissez un district';
    else if (!NOMS_DISTRICTS.includes(districtCoop)) e.districtCoop = 'District inconnu';

    if (!communeCoop) e.communeCoop = 'Choisissez une commune';
    else if (!communesDe(districtCoop).includes(communeCoop)) {
      e.communeCoop = "Cette commune n'appartient pas au district choisi";
    }

    if (fokotanyCoop.trim() === '') e.fokotanyCoop = 'Le fokontany est obligatoire';

    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateAdhesion)) e.dateAdhesion = 'Date invalide';
    else if (dateAdhesion > aujourdhui()) e.dateAdhesion = "La date d'adhésion ne peut pas être dans le futur";

    setErreurs(e);
    return Object.keys(e).length === 0;
  }

  async function handleSubmit(ev: FormEvent) {
    ev.preventDefault();
    setBandeau('');
    if (!controler()) return;
    setEnvoi(true);
    const message = await onSubmit({
      nomCoop: nomCoop.trim(),
      districtCoop,
      communeCoop,
      fokotanyCoop: fokotanyCoop.trim(),
      dateAdhesion,
    });
    if (message) setBandeau(message);
    setEnvoi(false);
  }

  return (
    <form className="form-carte" onSubmit={handleSubmit} noValidate>
      <h2 className="form-titre">Informations de la coopérative</h2>
      <p className="form-sous-titre">La commune doit appartenir au district choisi.</p>

      <div className="form-grille">
        <ChampForm id="coop-nom" label="Nom de la coopérative" icone={Building2} obligatoire pleine erreur={erreurs.nomCoop}>
          <input
            id="coop-nom"
            className={`form-input${erreurs.nomCoop ? ' invalide' : ''}`}
            value={nomCoop}
            onChange={(e) => setNomCoop(e.target.value)}
            maxLength={150}
            placeholder="Ex. Soamiray"
          />
        </ChampForm>

        <ChampForm id="coop-district" label="District" icone={MapPin} obligatoire erreur={erreurs.districtCoop}>
          <ChampRecherche
            options={NOMS_DISTRICTS}
            value={districtCoop}
            onChange={changerDistrict}
            placeholder="Choisir un district"
            style={{ marginBottom: 0, width: '100%' }}
          />
        </ChampForm>

        <ChampForm
          id="coop-commune"
          label="Commune"
          icone={MapPin}
          obligatoire
          erreur={erreurs.communeCoop}
          aide={districtCoop ? undefined : "Choisissez d'abord le district"}
        >
          <ChampRecherche
            options={communes}
            value={communeCoop}
            onChange={setCommuneCoop}
            placeholder={districtCoop ? 'Choisir une commune' : 'Choisissez le district'}
            style={{ marginBottom: 0, width: '100%' }}
          />
        </ChampForm>

        <ChampForm id="coop-fokotany" label="Fokontany" icone={MapPin} obligatoire erreur={erreurs.fokotanyCoop}>
          <input
            id="coop-fokotany"
            className={`form-input${erreurs.fokotanyCoop ? ' invalide' : ''}`}
            value={fokotanyCoop}
            onChange={(e) => setFokotanyCoop(e.target.value)}
            maxLength={100}
          />
        </ChampForm>

        <ChampForm id="coop-date" label="Date d'adhésion" icone={Calendar} obligatoire erreur={erreurs.dateAdhesion}>
          <input
            id="coop-date"
            type="date"
            className={`form-input${erreurs.dateAdhesion ? ' invalide' : ''}`}
            value={dateAdhesion}
            max={aujourdhui()}
            onChange={(e) => setDateAdhesion(e.target.value)}
          />
        </ChampForm>
      </div>

      {bandeau && <div className="form-bandeau-erreur">{bandeau}</div>}

      <div className="form-actions">
        <button type="button" className="form-btn-secondaire" onClick={onAnnuler}>
          <X size={16} /> Annuler
        </button>
        <button type="submit" className="form-btn-principal" disabled={envoi}>
          <Save size={16} /> {envoi ? 'Enregistrement…' : libelleBouton}
        </button>
      </div>
    </form>
  );
}