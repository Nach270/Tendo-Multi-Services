export function normaliserTexte(texte: string): string {
  return texte
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function formaterPrix(centimes: number, devise = 'HTG'): string {
  const montant = (Number.isFinite(centimes) ? centimes : 0) / 100;
  if (devise === 'HTG') {
    const formatted = new Intl.NumberFormat('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(montant);
    return `${formatted} HTG`;
  }
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: devise,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(montant);
}

export function calculerPrixUnitaireAvecPalier(
  prixBaseCentimes: number,
  paliers: Array<{ quantiteMin: number; prixUnitaireCentimes: number }>,
  quantite: number,
): { prixUnitaireCentimes: number; palierAppliqueMin: number | null } {
  const sorted = [...paliers]
    .filter((p) => quantite >= p.quantiteMin)
    .sort((a, b) => b.quantiteMin - a.quantiteMin);
  if (sorted.length > 0) {
    return {
      prixUnitaireCentimes: sorted[0].prixUnitaireCentimes,
      palierAppliqueMin: sorted[0].quantiteMin,
    };
  }
  return {
    prixUnitaireCentimes: prixBaseCentimes,
    palierAppliqueMin: null,
  };
}

export function formaterDateHeure(dateInput: string | Date): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export const STATUTS_LIVRAISON = [
  'recue',
  'confirmee',
  'en_preparation',
  'expediee',
  'livree',
] as const;

export const STATUTS_RETRAIT = [
  'recue',
  'confirmee',
  'en_preparation',
  'prete',
  'remise',
] as const;

export const LIBELLES_STATUT: Record<string, string> = {
  recue: 'Reçue',
  confirmee: 'Confirmée',
  en_preparation: 'En préparation',
  expediee: 'Expédiée',
  livree: 'Livrée',
  prete: 'Prête au retrait',
  remise: 'Remise',
  annulee: 'Annulée',
};

export const LIBELLES_PAIEMENT: Record<string, string> = {
  en_attente: 'En attente de vérification',
  verifie: 'Paiement vérifié',
  rembourse: 'Remboursé',
};

export const LIBELLES_METHODE: Record<string, string> = {
  virement: 'Virement bancaire',
  mobile_money: 'Mobile Money',
  especes_retrait: 'Espèces au retrait',
};

export const LIBELLES_ROLE: Record<string, string> = {
  proprietaire: 'Propriétaire',
  administrateur: 'Administrateur',
  equipe: 'Équipe commandes',
  lecteur: 'En attente de rôle',
};

export const LIBELLES_MOUVEMENT: Record<string, string> = {
  entree: 'Entrée stock',
  sortie: 'Sortie stock',
  correction: 'Correction manuelle',
  reservation: 'Réservation commande',
  liberation: 'Libération stock',
  expedition: 'Expédition / remise',
};

export const NUMERO_WHATSAPP = '33600000000'; // À valider avec le propriétaire (section 8 du cahier des charges)

export function lienWhatsApp(message: string): string {
  return `https://wa.me/${NUMERO_WHATSAPP}?text=${encodeURIComponent(message)}`;
}

export function estUrlSure(url: string): boolean {
  const trimmed = url.trim();
  if (trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
