import { useCallback, useEffect, useRef, useState } from 'react';
import { useMaj } from './useTempsReel';

const MESSAGE_ERREUR = 'Impossible de charger le tableau de bord.';

// Chargement commun aux tableaux de bord : données, erreur, état « en cours »
// et heure de la dernière mise à jour (feedback immédiat pour l'utilisateur).
// `recuperer` doit être une référence stable (fonction importée du service).
export function useDonneesDashboard<T>(recuperer: () => Promise<T>, messageErreur: string = MESSAGE_ERREUR) {
  const [donnees, setDonnees] = useState<T | null>(null);
  const [erreur, setErreur] = useState('');
  const [enCours, setEnCours] = useState(false);
  const [majA, setMajA] = useState<Date | null>(null);

  // Évite de modifier l'état d'une page déjà quittée
  const actif = useRef(true);
  useEffect(() => {
    actif.current = true;
    return () => {
      actif.current = false;
    };
  }, []);

  const charger = useCallback(() => {
    setEnCours(true);
    recuperer()
      .then((d) => {
        if (!actif.current) return;
        setDonnees(d);
        setErreur('');
        setMajA(new Date());
      })
      .catch((err: any) => {
        if (!actif.current) return;
        setErreur(err?.response?.data?.message ?? messageErreur);
      })
      .finally(() => {
        if (actif.current) setEnCours(false);
      });
  }, [recuperer, messageErreur]);

  useEffect(() => {
    charger();
  }, [charger]);

  // Chiffres mis à jour dès qu'une commande, un paiement ou une livraison change
  useMaj(charger);

  return { donnees, erreur, enCours, majA, charger };
}