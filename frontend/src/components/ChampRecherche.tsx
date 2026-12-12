import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent } from 'react';
import { ChevronDown, X } from 'lucide-react';
import './champ-recherche.css';

// Au-delà, la liste serait trop longue à parcourir : on affiche les premiers résultats
const MAX_SUGGESTIONS = 50;

type Props = {
  id?: string;
  options: string[];
  value: string;
  onChange: (valeur: string) => void;
  placeholder?: string;
  disabled?: boolean;
  style?: CSSProperties;
};

export default function ChampRecherche({
  id,
  options,
  value,
  onChange,
  placeholder,
  disabled = false,
  style,
}: Props) {
  const idGenere = useId();
  const base = id ?? idGenere;
  const idListe = `${base}-liste`;

  const saisieRef = useRef<HTMLInputElement>(null);
  const listeRef = useRef<HTMLUListElement>(null);

  const [saisie, setSaisie] = useState(value);
  const [ouvert, setOuvert] = useState(false);
  const [actif, setActif] = useState(-1);

  // La valeur venant du parent (réinitialisation, par exemple) remplace l'affichage,
  // sauf pendant que l'utilisateur est en train de saisir
  useEffect(() => {
    if (!ouvert) setSaisie(value);
  }, [value, ouvert]);

  const correspondances = useMemo(() => {
    const recherche = saisie.trim().toLowerCase();
    if (!recherche) return options;
    return options.filter((o) => o.toLowerCase().includes(recherche));
  }, [options, saisie]);

  const affichees = correspondances.slice(0, MAX_SUGGESTIONS);
  const masquees = correspondances.length - affichees.length;

  const listeVisible = ouvert && !disabled;
  const listeRendue = listeVisible && affichees.length > 0;

  const idOption = (i: number) => `${base}-option-${i}`;

  // Faire défiler la liste jusqu'à l'option active
  useEffect(() => {
    if (actif < 0) return;
    const option = listeRef.current?.children[actif] as HTMLElement | undefined;
    option?.scrollIntoView?.({ block: 'nearest' });
  }, [actif]);

  function ouvrir() {
    if (!disabled) setOuvert(true);
  }

  function choisir(valeur: string) {
    setSaisie(valeur);
    onChange(valeur);
    setOuvert(false);
    setActif(-1);
  }

  // Sortie du champ : une correspondance exacte est validée, sinon on revient à la valeur choisie
  function fermer() {
    setOuvert(false);
    setActif(-1);

    const exacte = options.find((o) => o.toLowerCase() === saisie.trim().toLowerCase());
    if (exacte) {
      if (exacte !== value) onChange(exacte);
      setSaisie(exacte);
    } else {
      setSaisie(value);
    }
  }

  function changerSaisie(texte: string) {
    setSaisie(texte);
    setOuvert(true);
    setActif(-1);
    if (texte === '') onChange('');
  }

  function effacer() {
    setSaisie('');
    onChange('');
    setActif(-1);
    setOuvert(true);
    saisieRef.current?.focus();
  }

  function toucheClavier(e: KeyboardEvent<HTMLInputElement>) {
    if (disabled) return;

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        if (!ouvert) {
          setOuvert(true);
          setActif(0);
        } else {
          setActif((i) => Math.min(i + 1, affichees.length - 1));
        }
        break;

      case 'ArrowUp':
        e.preventDefault();
        setActif((i) => Math.max(i - 1, 0));
        break;

      case 'Enter':
        if (listeVisible && actif >= 0 && affichees[actif] !== undefined) {
          e.preventDefault();
          choisir(affichees[actif]);
        }
        break;

      case 'Escape':
        if (listeVisible) {
          e.preventDefault();
          setOuvert(false);
          setActif(-1);
          setSaisie(value);
        }
        break;
    }
  }

  const classes = ['champ-recherche', listeVisible ? 'ouvert' : '', disabled ? 'desactive' : '']
    .filter(Boolean)
    .join(' ');

  return (
    <div className={classes} style={style}>
      <div className="champ-recherche-saisie">
        <input
          ref={saisieRef}
          id={id}
          type="text"
          role="combobox"
          autoComplete="off"
          disabled={disabled}
          aria-expanded={listeRendue}
          aria-controls={listeRendue ? idListe : undefined}
          aria-autocomplete="list"
          aria-activedescendant={listeRendue && actif >= 0 ? idOption(actif) : undefined}
          placeholder={placeholder}
          value={saisie}
          onChange={(e) => changerSaisie(e.target.value)}
          onFocus={ouvrir}
          onBlur={fermer}
          onKeyDown={toucheClavier}
        />

        {saisie && !disabled && (
          <button
            type="button"
            className="champ-recherche-effacer"
            // Empêche la perte du focus sur le champ pendant le clic
            onMouseDown={(e) => e.preventDefault()}
            onClick={effacer}
            aria-label="Effacer le choix"
          >
            <X size={14} aria-hidden="true" />
          </button>
        )}

        <ChevronDown size={16} className="champ-recherche-fleche" aria-hidden="true" />
      </div>

      <span className="sr-only" aria-live="polite">
        {listeVisible
          ? affichees.length === 0
            ? 'Aucun résultat'
            : `${correspondances.length} résultat${correspondances.length > 1 ? 's' : ''}`
          : ''}
      </span>

      {listeVisible &&
        (listeRendue ? (
          <ul ref={listeRef} id={idListe} role="listbox" className="champ-recherche-liste">
            {affichees.map((o, i) => {
              const choisie = o === value;
              const active = i === actif;
              return (
                <li
                  key={o}
                  id={idOption(i)}
                  role="option"
                  aria-selected={choisie}
                  className={`champ-recherche-option ${active ? 'actif' : ''} ${choisie ? 'choisie' : ''}`}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    choisir(o);
                  }}
                  onMouseEnter={() => setActif(i)}
                >
                  {o}
                </li>
              );
            })}

            {masquees > 0 && (
              <li className="champ-recherche-info" role="presentation">
                {masquees} autre{masquees > 1 ? 's' : ''} résultat{masquees > 1 ? 's' : ''} masqué{masquees > 1 ? 's' : ''} : affinez la recherche
              </li>
            )}
          </ul>
        ) : (
          <div className="champ-recherche-liste champ-recherche-vide">
            Aucun résultat pour « {saisie.trim()} »
          </div>
        ))}
    </div>
  );
}