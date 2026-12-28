export interface CategorieDTO {
  id: number;
  slug: string;
  nom: string;
  description: string;
  ordre: number;
  actif: boolean;
}

export interface PalierPrixDTO {
  id: number;
  varianteId: number;
  quantiteMin: number;
  prixUnitaireCentimes: number;
}

export interface VarianteDTO {
  id: number;
  produitId: number;
  sku: string;
  nom: string;
  taille: string;
  couleur: string;
  couleurHex: string;
  prixUnitaireCentimes: number;
  stockPhysique: number;
  stockReserve: number;
  stockDisponible: number;
  seuilAlerte: number;
  actif: boolean;
  paliers: PalierPrixDTO[];
}

export interface ImageDTO {
  id: number;
  produitId: number;
  url: string;
  alt: string;
  ordre: number;
}

export interface ProduitDTO {
  id: number;
  slug: string;
  categorieId: number;
  categorieNom: string;
  categorieSlug: string;
  nom: string;
  descriptionCourte: string;
  description: string;
  matiere: string;
  marque: string;
  conseilsPresse: string;
  publie: boolean;
  vedette: boolean;
  images: ImageDTO[];
  variantes: VarianteDTO[];
  prixMinCentimes: number;
  prixGrosMinCentimes: number;
  stockDisponibleTotal: number;
  enStock: boolean;
}

export interface ZoneLivraisonDTO {
  id: number;
  code: string;
  nom: string;
  delaiEstime: string;
  fraisCentimes: number;
  gratuitDesCentimes: number | null;
  estRetrait: boolean;
  actif: boolean;
  ordre: number;
}

export interface PageInfoDTO {
  id: number;
  slug: string;
  titre: string;
  contenu: string;
  updatedAt: string;
}

export interface CartItem {
  varianteId: number;
  produitId: number;
  produitSlug: string;
  produitNom: string;
  varianteNom: string;
  sku: string;
  couleur: string;
  taille: string;
  imageUrl: string;
  quantite: number;
  prixUnitaireCentimes: number;
  paliers: Array<{ quantiteMin: number; prixUnitaireCentimes: number }>;
  stockDisponible: number;
}

export interface CommandeSuiviDTO {
  reference: string;
  modeReception: 'livraison' | 'retrait';
  statutCommande: string;
  statutPaiement: string;
  methodePaiement: string;
  sousTotalCentimes: number;
  fraisLivraisonCentimes: number;
  totalCentimes: number;
  devise: string;
  zoneNom: string;
  zoneDelai: string;
  expireReservationAt: string;
  reservationLiberee: boolean;
  createdAt: string;
  updatedAt: string;
  clientNom: string;
  adresse?: {
    ligne1: string;
    ligne2: string;
    ville: string;
    codePostal: string;
    pays: string;
  } | null;
  lignes: Array<{
    id: number;
    produitNom: string;
    varianteNom: string;
    sku: string;
    quantite: number;
    prixUnitaireCentimes: number;
    palierAppliqueMin: number | null;
    totalLigneCentimes: number;
  }>;
  historique: Array<{
    id: number;
    ancienStatut: string;
    nouveauStatut: string;
    commentaire: string;
    createdAt: string;
  }>;
  instructionsPaiement: {
    titre: string;
    details: string[];
    referenceACommuniquer: string;
  };
}

export interface AppUserDTO {
  id: number;
  uid: string;
  email: string;
  nom: string;
  role: 'proprietaire' | 'administrateur' | 'equipe' | 'lecteur';
  actif: boolean;
  createdAt?: string;
}

export interface AdminCommandeDTO {
  id: number;
  reference: string;
  modeReception: 'livraison' | 'retrait';
  statutCommande: string;
  statutPaiement: string;
  methodePaiement: string;
  sousTotalCentimes: number;
  fraisLivraisonCentimes: number;
  totalCentimes: number;
  devise: string;
  notesClient: string;
  expireReservationAt: string;
  reservationLiberee: boolean;
  createdAt: string;
  updatedAt: string;
  client: {
    nom: string;
    email: string;
    telephone: string;
  };
  zone: {
    id: number;
    nom: string;
    code: string;
  };
  adresse?: {
    ligne1: string;
    ligne2: string;
    ville: string;
    codePostal: string;
    pays: string;
  } | null;
  lignes: Array<{
    id: number;
    varianteId: number;
    produitNom: string;
    varianteNom: string;
    sku: string;
    quantite: number;
    prixUnitaireCentimes: number;
    palierAppliqueMin: number | null;
    totalLigneCentimes: number;
  }>;
  paiements: Array<{
    id: number;
    methode: string;
    referenceExterne: string;
    montantCentimes: number;
    statut: string;
    note: string;
    verifieAt: string | null;
    createdAt: string;
  }>;
  historique: Array<{
    id: number;
    ancienStatut: string;
    nouveauStatut: string;
    commentaire: string;
    createdAt: string;
  }>;
}

export interface MouvementStockDTO {
  id: number;
  varianteId: number;
  sku: string;
  produitNom: string;
  varianteNom: string;
  utilisateurEmail: string | null;
  commandeReference: string | null;
  type: string;
  quantite: number;
  stockPhysiqueAvant: number;
  stockPhysiqueApres: number;
  stockReserveAvant: number;
  stockReserveApres: number;
  motif: string;
  createdAt: string;
}
