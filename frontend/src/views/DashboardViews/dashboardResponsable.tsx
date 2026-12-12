import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  ClipboardList,
  PackageX,
  Receipt,
  TriangleAlert,
  Truck,
  Wallet,
} from 'lucide-react';
import AppLayout from '../../components/AppLayout';
import Alerte from '../../components/Alerte';
import { getCommandes } from '../../services/commande.service';
import type { Commande, StatutCommande } from '../../services/commande.service';
import { getStockSoam } from '../../services/stock.service';
import type { StockSoam } from '../../services/stock.service';
import { useMaj } from '../../hooks/useTempsReel';
import { dansPeriode } from '../../utils/filtres';
import { formaterAr } from '../../utils/format';
import { SEUIL_STOCK_BAS_KG, stockBas } from '../../utils/stock';

type TypePeriode = 'jour' | 'semaine' | 'mois' | 'annee' | 'personnalisee';

const PERIODES: { valeur: TypePeriode; libelle: string }[] = [
  { valeur: 'jour', libelle: "Aujourd'hui" },
  { valeur: 'semaine', libelle: 'Semaine' },
  { valeur: 'mois', libelle: 'Mois' },
  { valeur: 'annee', libelle: 'Année' },
  { valeur: 'personnalisee', libelle: 'Dates' },
];

const STATUTS: Record<StatutCommande, { libelle: string; classe: string }> = {
  EN_ATTENTE: {
    libelle: 'En attente',
    classe: 'bg-[var(--badge-attente-fond)] text-[var(--badge-attente-texte)]',
  },
  EN_COURS_LIVRAISON: {
    libelle: 'En cours',
    classe: 'bg-[var(--badge-cours-fond)] text-[var(--badge-cours-texte)]',
  },
  LIVREE: {
    libelle: 'Livrée',
    classe: 'bg-[var(--badge-livree-fond)] text-[var(--badge-livree-texte)]',
  },
  REFUSEE: {
    libelle: 'Refusée',
    classe: 'bg-[var(--badge-refusee-fond)] text-[var(--badge-refusee-texte)]',
  },
  ANNULEE: {
    libelle: 'Annulée',
    classe: 'bg-survol text-texte-doux',
  },
};

// Couleurs des tuiles « À traiter » : chaque ton reprend une variable de badge du thème
const TONS = {
  ambre: 'bg-[var(--badge-attente-fond)] text-[var(--badge-attente-texte)]',
  bleu: 'bg-[var(--badge-cours-fond)] text-[var(--badge-cours-texte)]',
  rouge: 'bg-[var(--badge-refusee-fond)] text-[var(--badge-refusee-texte)]',
  neutre: 'bg-survol text-texte-doux',
} as const;

/* ---------- Dates ---------- */

function formaterISO(date: Date): string {
  const annee = date.getFullYear();
  const mois = String(date.getMonth() + 1).padStart(2, '0');
  const jour = String(date.getDate()).padStart(2, '0');
  return `${annee}-${mois}-${jour}`;
}

function bornesPeriode(type: TypePeriode, debutPerso: string, finPerso: string) {
  const auj = new Date();
  const aujISO = formaterISO(auj);

  if (type === 'jour') return { du: aujISO, au: aujISO };

  if (type === 'semaine') {
    const debut = new Date(auj);
    debut.setDate(auj.getDate() - ((auj.getDay() + 6) % 7));
    const fin = new Date(debut);
    fin.setDate(debut.getDate() + 6);
    return { du: formaterISO(debut), au: formaterISO(fin) };
  }

  if (type === 'mois') {
    return { du: formaterISO(new Date(auj.getFullYear(), auj.getMonth(), 1)), au: aujISO };
  }

  if (type === 'annee') {
    return { du: `${auj.getFullYear()}-01-01`, au: `${auj.getFullYear()}-12-31` };
  }

  return { du: debutPerso, au: finPerso };
}

// Période de même durée juste avant celle choisie, pour la comparaison
function periodePrecedente(du: string, au: string) {
  const aujISO = formaterISO(new Date());
  const auEffectif = au > aujISO ? aujISO : au;

  const debut = new Date(`${du}T00:00:00`);
  const fin = new Date(`${auEffectif}T00:00:00`);
  const jours = Math.max(Math.round((fin.getTime() - debut.getTime()) / 86_400_000) + 1, 1);

  const finPrec = new Date(debut);
  finPrec.setDate(finPrec.getDate() - 1);
  const debutPrec = new Date(finPrec);
  debutPrec.setDate(debutPrec.getDate() - (jours - 1));

  return { du: formaterISO(debutPrec), au: formaterISO(finPrec) };
}

function formaterJour(iso: string) {
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }).format(
    new Date(`${iso}T00:00:00`)
  );
}

function formaterIntervalle(du: string, au: string) {
  return du === au ? formaterJour(du) : `du ${formaterJour(du)} au ${formaterJour(au)}`;
}

function formaterDateCourte(date: string) {
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }).format(new Date(date));
}

const formaterNombre = (valeur: number) =>
  new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(valeur);

/* ---------- Calculs ---------- */

// Bilan d'une liste de commandes. Les refusées et annulées ne comptent pas dans le nombre de ventes.
function bilan(liste: Commande[]) {
  const retenues = liste.filter((c) => c.statutCommande !== 'REFUSEE' && c.statutCommande !== 'ANNULEE');
  const acceptees = retenues.filter(
    (c) => c.statutCommande === 'EN_COURS_LIVRAISON' || c.statutCommande === 'LIVREE'
  );
  return {
    montant: liste.reduce((somme, c) => somme + Number(c.montantTotal), 0),
    nombre: retenues.length,
    total: liste.length,
    payees: acceptees.filter((c) => c.statutPaiement === 'PAYE').length,
    nonPayees: acceptees.filter((c) => c.statutPaiement !== 'PAYE').length,
  };
}

type Variation =
  | { type: 'hausse' | 'baisse'; pct: number }
  | { type: 'stable' | 'nouveau' | 'aucune' };

function calculerVariation(actuel: number, precedent: number): Variation {
  if (precedent === 0) return actuel > 0 ? { type: 'nouveau' } : { type: 'aucune' };
  const pct = Math.round(((actuel - precedent) / precedent) * 100);
  if (pct === 0) return { type: 'stable' };
  return { type: pct > 0 ? 'hausse' : 'baisse', pct: Math.abs(pct) };
}

/* ---------- Petits composants ---------- */

function Squelette({ className, sombre = false }: { className: string; sombre?: boolean }) {
  return (
    <span
      className={`inline-block animate-pulse rounded-md ${sombre ? 'bg-accent-texte/20' : 'bg-survol'} ${className}`}
    />
  );
}

function TuileAlerte({
  to,
  icone: Icone,
  titre,
  valeur,
  detail,
  ton,
}: {
  to: string;
  icone: typeof Truck;
  titre: string;
  valeur: number | null;
  detail: string;
  ton: keyof typeof TONS;
}) {
  const aTraiter = valeur !== null && valeur > 0;

  return (
    <Link
      to={to}
      className="group flex items-start gap-4 rounded-carte border border-bordure bg-fond-carte p-5 shadow-carte transition hover:border-accent hover:shadow-survol"
    >
      <div
        className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${
          aTraiter ? TONS[ton] : 'bg-survol text-texte-doux'
        }`}
      >
        {valeur === 0 ? <CheckCircle2 size={22} /> : <Icone size={22} />}
      </div>

      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-texte-doux">{titre}</p>
        <p className="mt-1 text-3xl font-bold leading-none text-texte">
          {valeur === null ? <Squelette className="h-7 w-10" /> : valeur}
        </p>
        <p className="mt-2 text-xs text-texte-doux">{valeur === 0 ? 'Rien à signaler' : detail}</p>
      </div>

      <ArrowRight
        size={18}
        className="mt-1 shrink-0 text-texte-doux transition group-hover:translate-x-0.5 group-hover:text-accent"
      />
    </Link>
  );
}

function Carte({
  titre,
  sousTitre,
  lien,
  children,
}: {
  titre: string;
  sousTitre?: string;
  lien?: { to: string; libelle: string };
  children: React.ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-carte border border-bordure bg-fond-carte shadow-carte">
      <div className="flex items-start justify-between gap-3 border-b border-bordure px-5 py-4">
        <div>
          <h2 className="font-bold text-texte">{titre}</h2>
          {sousTitre && <p className="mt-0.5 text-xs text-texte-doux">{sousTitre}</p>}
        </div>
        {lien && (
          <Link
            to={lien.to}
            className="flex shrink-0 items-center gap-1 text-xs font-semibold text-accent-lien hover:underline"
          >
            {lien.libelle}
            <ArrowRight size={14} />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

/* ---------- Page ---------- */

export default function DashboardResponsable() {
  const maintenant = new Date();

  const [typePeriode, setTypePeriode] = useState<TypePeriode>('mois');
  const [dateDebut, setDateDebut] = useState(
    formaterISO(new Date(maintenant.getFullYear(), maintenant.getMonth(), 1))
  );
  const [dateFin, setDateFin] = useState(formaterISO(maintenant));

  const [commandes, setCommandes] = useState<Commande[] | null>(null);
  const [stock, setStock] = useState<StockSoam[] | null>(null);
  const [erreur, setErreur] = useState('');

  const charger = useCallback(() => {
    Promise.all([getCommandes(), getStockSoam()])
      .then(([liste, stockSoam]) => {
        setCommandes(liste);
        setStock(stockSoam);
        setErreur('');
      })
      .catch(() => setErreur('Les données du tableau de bord n’ont pas pu être chargées.'));
  }, []);

  useEffect(() => {
    charger();
  }, [charger]);

  // Mise à jour dès qu'une commande, un paiement ou une livraison change
  useMaj(charger);

  const periodeInvalide = typePeriode === 'personnalisee' && (!dateDebut || !dateFin || dateDebut > dateFin);
  const periode = useMemo(
    () => bornesPeriode(typePeriode, dateDebut, dateFin),
    [typePeriode, dateDebut, dateFin]
  );
  const precedente = useMemo(() => periodePrecedente(periode.du, periode.au), [periode]);

  const commandesPeriode = useMemo(
    () => (commandes ?? []).filter((c) => dansPeriode(c.dateCommande, periode.du, periode.au)),
    [commandes, periode]
  );
  const commandesPrecedentes = useMemo(
    () => (commandes ?? []).filter((c) => dansPeriode(c.dateCommande, precedente.du, precedente.au)),
    [commandes, precedente]
  );

  const actuel = useMemo(() => bilan(commandesPeriode), [commandesPeriode]);
  const avant = useMemo(() => bilan(commandesPrecedentes), [commandesPrecedentes]);
  const variation = calculerVariation(actuel.montant, avant.montant);

  const tauxPaiement =
    actuel.payees + actuel.nonPayees > 0
      ? Math.round((actuel.payees / (actuel.payees + actuel.nonPayees)) * 100)
      : 0;

  // À traiter : état actuel, indépendant de la période
  const enAttente = commandes ? commandes.filter((c) => c.statutCommande === 'EN_ATTENTE').length : null;
  const nonPayees = commandes
    ? commandes.filter(
        (c) =>
          (c.statutCommande === 'EN_COURS_LIVRAISON' || c.statutCommande === 'LIVREE') &&
          c.statutPaiement !== 'PAYE'
      ).length
    : null;
  const enLivraison = commandes ? commandes.filter((c) => c.statutCommande === 'EN_COURS_LIVRAISON').length : null;
  const stockBasNb = stock ? stock.filter((s) => stockBas(s.quantiteStock)).length : null;

  const dernieres = useMemo(
    () => [...commandesPeriode].sort((a, b) => b.dateCommande.localeCompare(a.dateCommande)).slice(0, 6),
    [commandesPeriode]
  );

  const maxStock = stock ? Math.max(...stock.map((s) => Number(s.quantiteStock)), 1) : 1;

  const dateDuJour = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(maintenant);

  const periodeTexte = periodeInvalide ? 'Période invalide' : formaterIntervalle(periode.du, periode.au);

  return (
    <AppLayout titre="Tableau de bord">
      <div className="mx-auto max-w-7xl space-y-8">
        {/* En-tête : date et sélecteur de période */}
        <header className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-texte sm:text-3xl">Bonjour</h1>
            <p className="mt-1 text-sm capitalize text-texte-doux">{dateDuJour}</p>
          </div>

          <div className="space-y-3">
            <div className="inline-flex max-w-full flex-wrap gap-1 rounded-xl bg-fond-carte p-1 ring-1 ring-bordure">
              {PERIODES.map((p) => (
                <button
                  key={p.valeur}
                  type="button"
                  onClick={() => setTypePeriode(p.valeur)}
                  aria-pressed={typePeriode === p.valeur}
                  className={`rounded-lg px-3.5 py-2 text-sm font-semibold transition ${
                    typePeriode === p.valeur
                      ? 'bg-accent text-accent-texte shadow-sm'
                      : 'text-texte-doux hover:bg-survol'
                  }`}
                >
                  {p.libelle}
                </button>
              ))}
            </div>

            {typePeriode === 'personnalisee' && (
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <label htmlFor="dateDebut" className="mb-1 block text-xs font-medium text-texte-doux">
                    Du
                  </label>
                  <input
                    id="dateDebut"
                    type="date"
                    max={dateFin || undefined}
                    value={dateDebut}
                    onChange={(e) => setDateDebut(e.target.value)}
                    className="rounded-xl border border-bordure bg-fond-carte px-3 py-2 text-sm text-texte outline-none transition focus:border-accent"
                  />
                </div>
                <div>
                  <label htmlFor="dateFin" className="mb-1 block text-xs font-medium text-texte-doux">
                    Au
                  </label>
                  <input
                    id="dateFin"
                    type="date"
                    min={dateDebut || undefined}
                    value={dateFin}
                    onChange={(e) => setDateFin(e.target.value)}
                    className="rounded-xl border border-bordure bg-fond-carte px-3 py-2 text-sm text-texte outline-none transition focus:border-accent"
                  />
                </div>
              </div>
            )}
          </div>
        </header>

        {erreur && <Alerte type="erreur">{erreur}</Alerte>}

        {/* Bloc principal : montant de la période */}
        <section className="grid gap-6 rounded-3xl bg-accent p-6 text-accent-texte shadow-carte sm:p-8 lg:grid-cols-[1.4fr_1fr]">
          <div className="flex flex-col justify-between gap-8">
            <div>
              <p className="text-sm font-medium text-accent-texte/70">Montant commandé</p>

              <p className="mt-3 flex items-baseline gap-3">
                {commandes === null ? (
                  <Squelette sombre className="h-14 w-64" />
                ) : (
                  <>
                    <span className="text-4xl font-extrabold tracking-tight sm:text-6xl">
                      {formaterNombre(actuel.montant)}
                    </span>
                    <span className="text-xl font-bold text-surbrillance">Ar</span>
                  </>
                )}
              </p>

              <p className="mt-3 text-sm text-accent-texte/70">Commandes {periodeTexte}</p>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-sm">
              {commandes === null ? (
                <Squelette sombre className="h-7 w-72" />
              ) : (
                <>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-bold ${
                      variation.type === 'baisse' ? 'bg-erreur/25 text-accent-texte' : 'bg-accent-texte/15 text-surbrillance'
                    }`}
                  >
                    {variation.type === 'hausse' && <ArrowUpRight size={16} />}
                    {variation.type === 'baisse' && <ArrowDownRight size={16} />}
                    {variation.type === 'hausse' && `+${variation.pct} %`}
                    {variation.type === 'baisse' && `−${variation.pct} %`}
                    {variation.type === 'stable' && 'Stable'}
                    {variation.type === 'nouveau' && 'Nouveau'}
                    {variation.type === 'aucune' && 'Aucune vente'}
                  </span>
                  <span className="text-accent-texte/70">par rapport à la période précédente</span>
                </>
              )}
            </div>
          </div>

          {/* Nombre de commandes et paiement */}
          <div className="rounded-2xl bg-accent-texte/10 p-5 ring-1 ring-accent-texte/15">
            <p className="text-sm font-medium text-accent-texte/70">Commandes retenues</p>
            <p className="mt-2 text-4xl font-extrabold">
              {commandes === null ? <Squelette sombre className="h-9 w-20" /> : actuel.nombre}
            </p>

            <div className="mt-5 h-2.5 overflow-hidden rounded-full bg-accent-texte/15">
              <div className="h-full rounded-full bg-surbrillance transition-all" style={{ width: `${tauxPaiement}%` }} />
            </div>

            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="flex items-center gap-2 text-accent-texte/80">
                  <span className="h-2.5 w-2.5 rounded-full bg-surbrillance" />
                  Payées
                </dt>
                <dd className="font-semibold">{actuel.payees}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="flex items-center gap-2 text-accent-texte/80">
                  <span className="h-2.5 w-2.5 rounded-full bg-accent-texte/30" />
                  Non payées
                </dt>
                <dd className="font-semibold">{actuel.nonPayees}</dd>
              </div>
            </dl>
          </div>
        </section>

        {/* À traiter */}
        <section>
          <h2 className="mb-4 text-lg font-semibold text-texte">À traiter</h2>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
            <TuileAlerte
              to="/commandes"
              icone={ClipboardList}
              titre="Commandes en attente"
              valeur={enAttente}
              detail="En attente de décision du président"
              ton="ambre"
            />
            <TuileAlerte
              to="/commandes"
              icone={Wallet}
              titre="Commandes non payées"
              valeur={nonPayees}
              detail="Acceptées, paiement non réglé"
              ton="bleu"
            />
            <TuileAlerte
              to="/livraisons"
              icone={Truck}
              titre="Livraisons en cours"
              valeur={enLivraison}
              detail="Commandes acceptées, pas encore livrées"
              ton="bleu"
            />
            <TuileAlerte
              to="/stock"
              icone={stockBasNb && stockBasNb > 0 ? TriangleAlert : PackageX}
              titre="Produits à stock bas"
              valeur={stockBasNb}
              detail={`Seuil : ${SEUIL_STOCK_BAS_KG} kg ou moins`}
              ton="rouge"
            />
          </div>
        </section>

        {/* Détails */}
        <div className="grid gap-6 xl:grid-cols-3">
          <div className="space-y-6 xl:col-span-2">
            <Carte titre="Dernières commandes" sousTitre={`Sur la période : ${periodeTexte}`} lien={{ to: '/commandes', libelle: 'Toutes les commandes' }}>
              {commandes === null ? (
                <div className="space-y-3 p-5">
                  {[0, 1, 2, 3].map((i) => (
                    <Squelette key={i} className="h-12 w-full" />
                  ))}
                </div>
              ) : dernieres.length === 0 ? (
                <div className="flex flex-col items-center px-5 py-10 text-center text-texte-doux">
                  <Receipt size={28} />
                  <p className="mt-2 text-sm">Aucune commande sur cette période.</p>
                </div>
              ) : (
                <ul className="divide-y divide-bordure">
                  {dernieres.map((c) => (
                    <li key={c.idCommande} className="flex items-center gap-4 px-5 py-3.5">
                      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-survol text-accent-lien">
                        <ClipboardList size={19} />
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-texte">
                          {c.idCommande} · {c.nomCoop}
                        </p>
                        <p className="mt-0.5 text-xs text-texte-doux">
                          {formaterDateCourte(c.dateCommande)} · {c.statutPaiement === 'PAYE' ? 'Payée' : 'Non payée'}
                        </p>
                      </div>

                      <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${STATUTS[c.statutCommande].classe}`}>
                        {STATUTS[c.statutCommande].libelle}
                      </span>

                      <p className="w-28 shrink-0 text-right text-sm font-bold text-texte">
                        {formaterAr(c.montantTotal)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Carte>
          </div>

          <div className="space-y-6">
            {/* Bilan des commandes */}
            <Carte titre="Commandes" sousTitre={`Sur la période : ${periodeTexte}`}>
              <div className="p-5">
                {commandes === null ? (
                  <Squelette className="h-24 w-full" />
                ) : (
                  <>
                    <div className="flex items-end justify-between gap-3">
                      <div>
                        <p className="text-4xl font-extrabold text-texte">{actuel.total}</p>
                        <p className="mt-1 text-xs text-texte-doux">commande(s) passée(s)</p>
                      </div>
                      <p className="text-right">
                        <span className="text-2xl font-bold text-accent-lien">{tauxPaiement} %</span>
                        <span className="block text-xs text-texte-doux">réglées</span>
                      </p>
                    </div>

                    <div className="mt-4 flex h-2.5 overflow-hidden rounded-full bg-survol">
                      <div className="h-full bg-accent" style={{ width: `${tauxPaiement}%` }} />
                      <div className="h-full bg-or" style={{ width: `${100 - tauxPaiement}%` }} />
                    </div>

                    <dl className="mt-4 space-y-2 text-sm">
                      <div className="flex items-center justify-between">
                        <dt className="flex items-center gap-2 text-texte-doux">
                          <span className="h-2.5 w-2.5 rounded-full bg-accent" />
                          Payées
                        </dt>
                        <dd className="font-semibold text-texte">{actuel.payees}</dd>
                      </div>
                      <div className="flex items-center justify-between">
                        <dt className="flex items-center gap-2 text-texte-doux">
                          <span className="h-2.5 w-2.5 rounded-full bg-or" />
                          Non payées
                        </dt>
                        <dd className="font-semibold text-texte">{actuel.nonPayees}</dd>
                      </div>
                    </dl>
                  </>
                )}
              </div>
            </Carte>

            {/* Stock central */}
            <Carte titre="Stock central" sousTitre={stock ? `${stock.length} produit(s)` : undefined} lien={{ to: '/stock', libelle: 'Voir le stock' }}>
              {stock === null ? (
                <div className="space-y-3 p-5">
                  {[0, 1, 2].map((i) => (
                    <Squelette key={i} className="h-10 w-full" />
                  ))}
                </div>
              ) : stock.length === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-texte-doux">Aucun stock enregistré.</p>
              ) : (
                <ul className="max-h-[26rem] space-y-4 overflow-y-auto p-5">
                  {stock.map((s) => {
                    const quantite = Number(s.quantiteStock);
                    const bas = stockBas(s.quantiteStock);
                    return (
                      <li key={s.idProduit}>
                        <div className="flex items-center justify-between gap-3 text-sm">
                          <span className="truncate font-semibold text-texte">{s.nomProduit}</span>
                          <span className="shrink-0 text-texte-doux">
                            {formaterNombre(quantite)} kg
                            {bas && <span className="ml-2 font-semibold text-erreur">Stock bas</span>}
                          </span>
                        </div>
                        <div className="mt-2 h-2 overflow-hidden rounded-full bg-survol">
                          <div
                            className={`h-full rounded-full ${bas ? 'bg-erreur' : 'bg-accent'}`}
                            style={{ width: `${Math.max((quantite / maxStock) * 100, 2)}%` }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Carte>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}