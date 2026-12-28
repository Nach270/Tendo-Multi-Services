import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  categories,
  images,
  mouvementsStock,
  pages,
  paliersPrix,
  produits,
  variantes,
  zonesLivraison,
} from './schema.ts';
import { normaliserTexte } from '../shared/format.ts';

const IMG_MUG = '/src/assets/images/product_mug_blanc_1798389610980.jpg';
const IMG_MUG_BICOLORE = '/src/assets/images/product_mug_bicolore_1798475922558.jpg';
const IMG_TOTE_BAG = '/src/assets/images/product_tote_bag_1798475923150.jpg';
const IMG_ENCRES = '/src/assets/images/product_encres_cmyk_1798389611752.jpg';
const IMG_PAPIER = '/src/assets/images/product_papier_transfert_1798389613742.jpg';
const IMG_RUBAN = '/src/assets/images/product_ruban_thermique_1798475924628.jpg';
const IMG_GOURDE = '/src/assets/images/product_gourde_metal_1798389612191.jpg';
const IMG_SOUS_VERRES = '/src/assets/images/product_sous_verres_alu_1798475923494.jpg';
const IMG_SUB_TUMBLER_HAITI = '/src/assets/images/sublimation_tumbler_haiti_1798476327365.jpg';
const IMG_SUB_MUG_HAITI = '/src/assets/images/sublimation_mug_personnalise_1798476327618.jpg';
const IMG_SUB_TSHIRT_HAITI = '/src/assets/images/sublimation_tshirt_personnalise_1798476328392.jpg';
const IMG_SUB_COLLECTION_HAITI = '/src/assets/images/sublimation_collection_haiti_1798476328882.jpg';

const SEED_CATEGORIES = [
  {
    slug: 'mugs-ceramique',
    nom: 'Mugs & céramique',
    description: 'Mugs vierges AAA, tasses à café et supports céramique traités polyester.',
    ordre: 1,
  },
  {
    slug: 'textiles-vierges',
    nom: 'Textiles vierges',
    description: 'T-shirts, polos et textiles techniques conçus pour le transfert par sublimation.',
    ordre: 2,
  },
  {
    slug: 'encres-sublimation',
    nom: 'Encres de sublimation',
    description: 'Encres haute densité CMJN compatibles imprimantes de sublimation.',
    ordre: 3,
  },
  {
    slug: 'papiers-rubans',
    nom: 'Papiers & rubans',
    description: 'Papiers transfert séchage rapide A4/A3 et rubans adhésifs thermiques.',
    ordre: 4,
  },
  {
    slug: 'gourdes-metal',
    nom: 'Gourdes & métal',
    description: 'Gourdes isothermes, mugs de voyage et plaques aluminium à sublimer.',
    ordre: 5,
  },
];

const SEED_ZONES = [
  {
    code: 'RETRAIT',
    nom: 'Retrait en boutique (Atelier Tendo)',
    delaiEstime: 'Prêt sous 2 h ouvrées',
    fraisCentimes: 0,
    gratuitDesCentimes: null,
    estRetrait: true,
    actif: true,
    ordre: 1,
  },
  {
    code: 'ZONE_CENTRE',
    nom: 'Zone locale (agglomération)',
    delaiEstime: '24 h ouvrées',
    fraisCentimes: 50000,
    gratuitDesCentimes: 1500000,
    estRetrait: false,
    actif: true,
    ordre: 2,
  },
  {
    code: 'ZONE_REGION',
    nom: 'Zone régionale',
    delaiEstime: '24–48 h ouvrées',
    fraisCentimes: 90000,
    gratuitDesCentimes: 2500000,
    estRetrait: false,
    actif: true,
    ordre: 3,
  },
  {
    code: 'ZONE_NATIONAL',
    nom: 'Livraison nationale (colis & palettes)',
    delaiEstime: '48–72 h ouvrées',
    fraisCentimes: 150000,
    gratuitDesCentimes: 3500000,
    estRetrait: false,
    actif: true,
    ordre: 4,
  },
];

const SEED_PAGES = [
  {
    slug: 'a-propos',
    titre: 'À propos de Tendo Multiservices',
    contenu: `Tendo Multiservices accompagne les ateliers de personnalisation, imprimeurs, associations et revendeurs avec une gamme sélectionnée de supports vierges et de consommables de sublimation.

Notre priorité est la régularité : chaque lot de mugs, de textiles polyester, d’encres CMJN et de papiers transfert est sélectionné pour sa blancheur, la netteté des couleurs après pressage et sa tenue au lavage.

Vente au détail et en gros
Nous servons aussi bien les commandes unitaires pour les tests et prototypes que les réassorts en cartons grâce à nos paliers dégressifs automatiques par variante.

Disponibilité réelle
Les stocks affichés sur la boutique correspondent au stock physique disponible déduction faite des réservations en cours. Lorsqu’une commande est validée, les articles sont réservés pendant 24 heures en attente de vérification du paiement.`,
  },
  {
    slug: 'contact',
    titre: 'Contact & assistance',
    contenu: `Notre équipe répond à vos questions sur la compatibilité des supports, les paramètres de presse et le suivi de vos commandes.

Horaires d’ouverture
Du lundi au samedi, de 9 h 00 à 18 h 00.

Assistance directe
Utilisez le lien WhatsApp présent sur chaque fiche produit et dans le suivi de commande pour obtenir un conseil rapide ou transmettre la référence de votre commande.

Demandes de devis gros volumes
Pour les quantités supérieures aux paliers affichés (palettes, conteneurs ou contrats annuels), contactez-nous directement en indiquant les références SKU souhaitées.

Note de mise en production : les coordonnées définitives (adresse physique, téléphone, email de contact) sont à valider par le propriétaire.`,
  },
  {
    slug: 'faq',
    titre: 'Questions fréquentes',
    contenu: `Comment fonctionnent les prix dégressifs ?
Les remises de gros s’appliquent automatiquement par variante dans le panier dès que le seuil de quantité est atteint (ex. 10, 36 ou 72 pièces). Le serveur recalcule toujours le prix exact lors de la validation.

Dois-je créer un compte pour commander ?
Non. La commande s’effectue sans compte client. Une référence unique et un code de vérification à 6 caractères vous permettent de suivre votre commande à tout moment.

Combien de temps mon stock est-il réservé ?
À la création de la commande, les articles sont réservés exclusivement pour vous pendant 24 heures. Passé ce délai sans paiement vérifié, la réservation est automatiquement libérée et remise en vente.

Comment payer ma commande ?
Aucun numéro de carte bancaire n’est saisi ni stocké sur le site. Les instructions de règlement (virement bancaire, Mobile Money ou espèces au retrait) s’affichent après validation. Aucune commande n’est marquée payée avant vérification manuelle par notre équipe.

Puis-je annuler une commande ?
Oui, tant qu’elle n’a pas encore été expédiée ou remise au point de retrait.`,
  },
  {
    slug: 'livraison',
    titre: 'Livraison & retrait',
    contenu: `Nous proposons la livraison par zone tarifaire ainsi que le retrait gratuit à notre atelier.

Zones et délais indicatifs
• Retrait en boutique : gratuit, commande prête sous 2 h ouvrées après confirmation.
• Zone locale : 500.00 HTG (offert dès 15,000.00 HTG), délai indicatif 24 h ouvrées.
• Zone régionale : 900.00 HTG (offert dès 25,000.00 HTG), délai indicatif 24–48 h ouvrées.
• Livraison nationale : 1,500.00 HTG (offert dès 35,000.00 HTG), délai indicatif 48–72 h ouvrées.

Emballage renforcé
Les mugs céramique et supports rigides sont expédiés avec calage individuel alvéolé pour limiter tout risque de casse durant le transport.

Suivi
Dès l’expédition ou la mise à disposition, le statut est mis à jour dans l’espace Suivi de commande.`,
  },
  {
    slug: 'retours',
    titre: 'Retours & réclamations',
    contenu: `Articles endommagés à la livraison
Si un colis présente une détérioration apparente ou de la casse (ex. céramique), contactez-nous sous 48 heures avec votre référence de commande et des photos nettes du carton et des pièces concernées.

Produits non utilisés
Les consommables et supports vierges dans leur emballage d’origine non ouvert peuvent faire l’objet d’une demande de retour sous 14 jours après réception.

Supports pressés
Les articles déjà pressés, imprimés ou ouverts (bouteilles d’encre descellées, ramettes entamées) ne sont ni repris ni échangés, sauf défaut de fabrication avéré.`,
  },
  {
    slug: 'confidentialite',
    titre: 'Confidentialité & données',
    contenu: `Collecte minimale
Tendo Multiservices collecte uniquement les informations strictement nécessaires au traitement et au suivi de votre commande : nom, adresse e-mail, téléphone et adresse de livraison si applicable.

Paiements
Aucun numéro de carte bancaire ni donnée bancaire sensible n’est demandé ni conservé par notre plateforme.

Accès restreint
L’accès aux commandes et coordonnées clients est réservé aux membres autorisés de l’équipe via une authentification sécurisée par rôle.

Conservation
Les données de commande sont conservées pour le suivi commercial et les obligations légales applicables. Vous pouvez demander la rectification ou la suppression de vos coordonnées via la page Contact.`,
  },
];

interface SeedProduct {
  slug: string;
  categorieSlug: string;
  nom: string;
  descriptionCourte: string;
  description: string;
  matiere: string;
  marque: string;
  conseilsPresse: string;
  vedette: boolean;
  images: Array<{ url: string; alt: string }>;
  variantes: Array<{
    sku: string;
    nom: string;
    taille: string;
    couleur: string;
    couleurHex: string;
    prixUnitaireCentimes: number;
    stockPhysique: number;
    seuilAlerte: number;
    paliers: Array<{ quantiteMin: number; prixUnitaireCentimes: number }>;
  }>;
}

const SEED_PRODUCTS: SeedProduct[] = [
  {
    slug: 'mug-ceramique-blanc-aaa-11oz',
    categorieSlug: 'mugs-ceramique',
    nom: 'Mug céramique blanc AAA',
    descriptionCourte: 'Revêtement polyester haute brillance, compatible lave-vaisselle et micro-ondes.',
    description:
      'Mug cylindrique blanc extra-brillant de qualité AAA pour une sublimation nette sans points noirs ni voile gris. Idéal pour la personnalisation en série, cadeaux d’entreprise et commandes événementielles.',
    matiere: 'Céramique revêtement polyester',
    marque: 'Tendo Pro',
    conseilsPresse: '190 °C · 180 s · pression moyenne',
    vedette: true,
    images: [
      { url: IMG_MUG, alt: 'Deux mugs céramique blancs vierges de sublimation sur pierre claire' },
      { url: IMG_SUB_MUG_HAITI, alt: 'Exemple de sublimation : mug céramique blanc personnalisé vagues bleu, rouge et or' },
    ],
    variantes: [
      {
        sku: 'MUG-AAA-11OZ-BLC',
        nom: '11 oz (330 ml) · Blanc',
        taille: '11 oz',
        couleur: 'Blanc',
        couleurHex: '#F7F7F5',
        prixUnitaireCentimes: 50000,
        stockPhysique: 240,
        seuilAlerte: 36,
        paliers: [
          { quantiteMin: 12, prixUnitaireCentimes: 42500 },
          { quantiteMin: 36, prixUnitaireCentimes: 37500 },
          { quantiteMin: 72, prixUnitaireCentimes: 34000 },
        ],
      },
      {
        sku: 'MUG-AAA-15OZ-BLC',
        nom: '15 oz (440 ml) · Blanc',
        taille: '15 oz',
        couleur: 'Blanc',
        couleurHex: '#F7F7F5',
        prixUnitaireCentimes: 50000,
        stockPhysique: 96,
        seuilAlerte: 24,
        paliers: [
          { quantiteMin: 12, prixUnitaireCentimes: 44000 },
          { quantiteMin: 36, prixUnitaireCentimes: 39000 },
        ],
      },
    ],
  },
  {
    slug: 't-shirt-polyester-sublimation-160g',
    categorieSlug: 'textiles-vierges',
    nom: 'T-shirt & polo à col sublimation 160 g',
    descriptionCourte: 'Modèles blanc, rouge, noir, jaune et polo à col blanc · 100 % polyester.',
    description:
      'T-shirt vierge et polo à col spécialement tissés pour la sublimation directe. Leur toucher souple proche du coton assure un grand confort au porter et des noirs profonds sans aspect plastifié après transfert.',
    matiere: '100 % polyester 160 g/m²',
    marque: 'Tendo Textile',
    conseilsPresse: '200 °C · 45 s · pression ferme',
    vedette: true,
    images: [
      { url: '/src/assets/images/tshirt_collection_couleurs_1798391518184.jpg', alt: 'Collection T-shirts blanc, rouge, noir, jaune et polo à col blanc' },
      { url: '/src/assets/images/tshirt_blanc_modele_1798391518762.jpg', alt: 'T-shirt col rond blanc vierge de sublimation' },
      { url: '/src/assets/images/tshirt_rouge_modele_1798391518117.jpg', alt: 'T-shirt col rond rouge vierge de sublimation' },
      { url: '/src/assets/images/tshirt_noir_modele_1798391518582.jpg', alt: 'T-shirt col rond noir vierge de sublimation' },
      { url: '/src/assets/images/tshirt_jaune_modele_1798391519177.jpg', alt: 'T-shirt col rond jaune vierge de sublimation' },
      { url: '/src/assets/images/tshirt_polo_col_1798391519235.jpg', alt: 'Polo à col blanc vierge de sublimation' },
      { url: IMG_SUB_TSHIRT_HAITI, alt: 'Exemple de sublimation : t-shirt blanc polyester avec drapeau d’Haïti' },
    ],
    variantes: [
      {
        sku: 'TSH-160-BLC-S',
        nom: 'Taille S · Blanc',
        taille: 'S',
        couleur: 'Blanc',
        couleurHex: '#F7F7F5',
        prixUnitaireCentimes: 100000,
        stockPhysique: 48,
        seuilAlerte: 10,
        paliers: [
          { quantiteMin: 10, prixUnitaireCentimes: 85000 },
          { quantiteMin: 50, prixUnitaireCentimes: 75000 },
        ],
      },
      {
        sku: 'TSH-160-BLC-M',
        nom: 'Taille M · Blanc',
        taille: 'M',
        couleur: 'Blanc',
        couleurHex: '#F7F7F5',
        prixUnitaireCentimes: 100000,
        stockPhysique: 82,
        seuilAlerte: 15,
        paliers: [
          { quantiteMin: 10, prixUnitaireCentimes: 85000 },
          { quantiteMin: 50, prixUnitaireCentimes: 75000 },
        ],
      },
      {
        sku: 'TSH-160-BLC-L',
        nom: 'Taille L · Blanc',
        taille: 'L',
        couleur: 'Blanc',
        couleurHex: '#F7F7F5',
        prixUnitaireCentimes: 100000,
        stockPhysique: 64,
        seuilAlerte: 15,
        paliers: [
          { quantiteMin: 10, prixUnitaireCentimes: 85000 },
          { quantiteMin: 50, prixUnitaireCentimes: 75000 },
        ],
      },
      {
        sku: 'TSH-160-ROU-M',
        nom: 'Taille M · Rouge',
        taille: 'M',
        couleur: 'Rouge',
        couleurHex: '#B91C1C',
        prixUnitaireCentimes: 100000,
        stockPhysique: 52,
        seuilAlerte: 10,
        paliers: [
          { quantiteMin: 10, prixUnitaireCentimes: 85000 },
          { quantiteMin: 50, prixUnitaireCentimes: 75000 },
        ],
      },
      {
        sku: 'TSH-160-NOI-M',
        nom: 'Taille M · Noir',
        taille: 'M',
        couleur: 'Noir',
        couleurHex: '#14181C',
        prixUnitaireCentimes: 100000,
        stockPhysique: 60,
        seuilAlerte: 10,
        paliers: [
          { quantiteMin: 10, prixUnitaireCentimes: 85000 },
          { quantiteMin: 50, prixUnitaireCentimes: 75000 },
        ],
      },
      {
        sku: 'TSH-160-JAU-M',
        nom: 'Taille M · Jaune',
        taille: 'M',
        couleur: 'Jaune',
        couleurHex: '#EAB308',
        prixUnitaireCentimes: 100000,
        stockPhysique: 46,
        seuilAlerte: 10,
        paliers: [
          { quantiteMin: 10, prixUnitaireCentimes: 85000 },
          { quantiteMin: 50, prixUnitaireCentimes: 75000 },
        ],
      },
      {
        sku: 'TSH-POLO-BLC-M',
        nom: 'Polo à col · Taille M · Blanc',
        taille: 'M',
        couleur: 'Blanc (col polo)',
        couleurHex: '#F7F7F5',
        prixUnitaireCentimes: 100000,
        stockPhysique: 40,
        seuilAlerte: 10,
        paliers: [
          { quantiteMin: 10, prixUnitaireCentimes: 85000 },
          { quantiteMin: 50, prixUnitaireCentimes: 75000 },
        ],
      },
      {
        sku: 'TSH-POLO-BLC-L',
        nom: 'Polo à col · Taille L · Blanc',
        taille: 'L',
        couleur: 'Blanc (col polo)',
        couleurHex: '#F7F7F5',
        prixUnitaireCentimes: 100000,
        stockPhysique: 38,
        seuilAlerte: 10,
        paliers: [
          { quantiteMin: 10, prixUnitaireCentimes: 85000 },
          { quantiteMin: 50, prixUnitaireCentimes: 75000 },
        ],
      },
    ],
  },
  {
    slug: 'pack-encres-sublimation-cmjn',
    categorieSlug: 'encres-sublimation',
    nom: 'Encres de sublimation haute densité CMJN',
    descriptionCourte: 'Flacons de recharge 4 couleurs filtrées anti-bouchage pour têtes piézo.',
    description:
      'Formulation stable à fort transfert pigmentaire offrant des dégradés propres sur textiles polyester, céramique et aluminium. Embouts de remplissage propres adaptés aux réservoirs EcoTank et équivalents.',
    matiere: 'Encre aqueuse dispersée',
    marque: 'ChromaTendo',
    conseilsPresse: 'Profil ICC recommandé · séchage rapide',
    vedette: true,
    images: [{ url: IMG_ENCRES, alt: 'Quatre flacons d’encre de sublimation cyan, magenta, jaune et noir' }],
    variantes: [
      {
        sku: 'ENC-CMJN-4X100',
        nom: 'Pack 4 × 100 ml · CMJN',
        taille: '100 ml',
        couleur: 'Multicolore CMJN',
        couleurHex: '#1D4ED8',
        prixUnitaireCentimes: 450000,
        stockPhysique: 42,
        seuilAlerte: 8,
        paliers: [
          { quantiteMin: 5, prixUnitaireCentimes: 400000 },
          { quantiteMin: 12, prixUnitaireCentimes: 360000 },
        ],
      },
      {
        sku: 'ENC-CMJN-4X500',
        nom: 'Pack atelier 4 × 500 ml · CMJN',
        taille: '500 ml',
        couleur: 'Multicolore CMJN',
        couleurHex: '#1D4ED8',
        prixUnitaireCentimes: 1650000,
        stockPhysique: 14,
        seuilAlerte: 4,
        paliers: [
          { quantiteMin: 3, prixUnitaireCentimes: 1450000 },
        ],
      },
      {
        sku: 'ENC-NOIR-100',
        nom: 'Flacon unitaire 100 ml · Noir intense',
        taille: '100 ml',
        couleur: 'Noir',
        couleurHex: '#1E2125',
        prixUnitaireCentimes: 130000,
        stockPhysique: 60,
        seuilAlerte: 10,
        paliers: [
          { quantiteMin: 6, prixUnitaireCentimes: 110000 },
        ],
      },
    ],
  },
  {
    slug: 'papier-transfert-sublimation-sechage-rapide',
    categorieSlug: 'papiers-rubans',
    nom: 'Papier transfert sublimation 120 g',
    descriptionCourte: 'Ramette de 100 feuilles à fort taux de restitution (> 95 %).',
    description:
      'Papier couché haute absorption conçu pour éviter le gondolage sous charge d’encre élevée. Libération régulière des couleurs sur supports rigides comme sur textiles.',
    matiere: 'Papier couché microporeux 120 g/m²',
    marque: 'Tendo Paper',
    conseilsPresse: 'Imprimer face blanche brillante · mode miroir',
    vedette: true,
    images: [{ url: IMG_PAPIER, alt: 'Ramette de papier transfert de sublimation et ruban thermique ambre' }],
    variantes: [
      {
        sku: 'PAP-120-A4-100',
        nom: 'Format A4 · 100 feuilles',
        taille: 'A4',
        couleur: 'Blanc',
        couleurHex: '#F7F7F5',
        prixUnitaireCentimes: 180000,
        stockPhysique: 110,
        seuilAlerte: 20,
        paliers: [
          { quantiteMin: 5, prixUnitaireCentimes: 155000 },
          { quantiteMin: 20, prixUnitaireCentimes: 135000 },
        ],
      },
      {
        sku: 'PAP-120-A3-100',
        nom: 'Format A3 · 100 feuilles',
        taille: 'A3',
        couleur: 'Blanc',
        couleurHex: '#F7F7F5',
        prixUnitaireCentimes: 330000,
        stockPhysique: 55,
        seuilAlerte: 10,
        paliers: [
          { quantiteMin: 5, prixUnitaireCentimes: 290000 },
          { quantiteMin: 20, prixUnitaireCentimes: 250000 },
        ],
      },
    ],
  },
  {
    slug: 'gourde-isotherme-inox-sublimation-600ml',
    categorieSlug: 'gourdes-metal',
    nom: 'Gourde & tumbler isotherme inox',
    descriptionCourte: 'Tumbler et gourde double paroi acier inoxydable, surface blanche prête à sublimer.',
    description:
      'Gourde de sport isotherme avec revêtement polymère mat ultra-lisse et bouchon inox étanche. Corps parfaitement cylindrique permettant un marquage panoramique en presse mug ou four.',
    matiere: 'Acier inoxydable 304',
    marque: 'Tendo Pro',
    conseilsPresse: '185 °C · 60 s (rotation) ou 5 min au four',
    vedette: true,
    images: [
      { url: IMG_GOURDE, alt: 'Gourde isotherme blanche mate et sous-verre aluminium vierge' },
      { url: IMG_SUB_TUMBLER_HAITI, alt: 'Exemple de sublimation : tumbler isotherme 20 oz personnalisé avec le drapeau d’Haïti' },
      { url: IMG_SUB_COLLECTION_HAITI, alt: 'Collection d’objets sublimés personnalisés Haïti : tumbler, mug, sous-verre et tote bag' },
    ],
    variantes: [
      {
        sku: 'GRD-INOX-500-BLC',
        nom: '500 ml · Blanc mat',
        taille: '500 ml',
        couleur: 'Blanc',
        couleurHex: '#F7F7F5',
        prixUnitaireCentimes: 135000,
        stockPhysique: 72,
        seuilAlerte: 15,
        paliers: [
          { quantiteMin: 10, prixUnitaireCentimes: 115000 },
          { quantiteMin: 30, prixUnitaireCentimes: 98000 },
        ],
      },
      {
        sku: 'GRD-INOX-750-BLC',
        nom: '750 ml · Blanc mat',
        taille: '750 ml',
        couleur: 'Blanc',
        couleurHex: '#F7F7F5',
        prixUnitaireCentimes: 165000,
        stockPhysique: 40,
        seuilAlerte: 10,
        paliers: [
          { quantiteMin: 10, prixUnitaireCentimes: 140000 },
          { quantiteMin: 30, prixUnitaireCentimes: 125000 },
        ],
      },
    ],
  },
  {
    slug: 'sous-verre-aluminium-brillant-sublimation',
    categorieSlug: 'gourdes-metal',
    nom: 'Sous-verres aluminium à sublimer',
    descriptionCourte: 'Disques fins en aluminium laqué blanc brillant avec dos antidérapant.',
    description:
      'Plaques rondes rigides en aluminium de 0,65 mm d’épaisseur pour des rendus photographiques contrastés, idéales pour la décoration, cafés et coffrets cadeaux.',
    matiere: 'Aluminium laqué polyester',
    marque: 'Tendo Pro',
    conseilsPresse: '190 °C · 60 s · retirer le film protecteur',
    vedette: true,
    images: [
      { url: IMG_SOUS_VERRES, alt: 'Sous-verres ronds en aluminium blanc brillant à sublimer avec dos antidérapant' },
      { url: IMG_SUB_COLLECTION_HAITI, alt: 'Collection d’objets sublimés personnalisés Haïti : sous-verre aluminium géométrique, tumbler, mug et tote bag' },
    ],
    variantes: [
      {
        sku: 'ALUM-SV-ROND-10',
        nom: 'Lot de 10 · Diam. 90 mm',
        taille: '90 mm',
        couleur: 'Blanc',
        couleurHex: '#F7F7F5',
        prixUnitaireCentimes: 150000,
        stockPhysique: 58,
        seuilAlerte: 12,
        paliers: [
          { quantiteMin: 5, prixUnitaireCentimes: 128000 },
          { quantiteMin: 20, prixUnitaireCentimes: 110000 },
        ],
      },
    ],
  },
  {
    slug: 'ruban-adhesif-thermique-haute-temperature',
    categorieSlug: 'papiers-rubans',
    nom: 'Ruban adhésif thermique polyimide',
    descriptionCourte: 'Résiste jusqu’à 250 °C sans laisser de résidu de colle après transfert.',
    description:
      'Ruban ambre indispensable pour maintenir fermement votre papier transfert sur les mugs, gourdes, ardoises et textiles durant le passage en presse.',
    matiere: 'Film polyimide haute température',
    marque: 'Tendo Accessoires',
    conseilsPresse: 'Tenue continue jusqu’à 250 °C',
    vedette: false,
    images: [{ url: IMG_RUBAN, alt: 'Deux rouleaux de ruban adhésif thermique polyimide ambre 10 mm et 20 mm' }],
    variantes: [
      {
        sku: 'RUB-TH-10MM-33M',
        nom: '10 mm × 33 m · Ambre',
        taille: '10 mm',
        couleur: 'Ambre',
        couleurHex: '#B45309',
        prixUnitaireCentimes: 55000,
        stockPhysique: 160,
        seuilAlerte: 25,
        paliers: [
          { quantiteMin: 10, prixUnitaireCentimes: 44000 },
          { quantiteMin: 30, prixUnitaireCentimes: 36000 },
        ],
      },
      {
        sku: 'RUB-TH-20MM-33M',
        nom: '20 mm × 33 m · Ambre',
        taille: '20 mm',
        couleur: 'Ambre',
        couleurHex: '#B45309',
        prixUnitaireCentimes: 80000,
        stockPhysique: 90,
        seuilAlerte: 15,
        paliers: [
          { quantiteMin: 10, prixUnitaireCentimes: 65000 },
        ],
      },
    ],
  },
  {
    slug: 'lot-mugs-ceramique-anse-coloree',
    categorieSlug: 'mugs-ceramique',
    nom: 'Mug céramique intérieur & anse couleur',
    descriptionCourte: 'Extérieur blanc à sublimer avec contraste intérieur et anse teintée.',
    description:
      'Offrez un rendu premium sur vos commandes de mugs personnalisés grâce à la finition bicolore intérieur/anse haute résistance au lavage.',
    matiere: 'Céramique bicolore polyester',
    marque: 'Tendo Pro',
    conseilsPresse: '190 °C · 180 s · pression moyenne',
    vedette: false,
    images: [{ url: IMG_MUG_BICOLORE, alt: 'Mugs céramique blancs bicolores avec intérieur et anse noir et bleu royal' }],
    variantes: [
      {
        sku: 'MUG-BIC-11-NOIR',
        nom: '11 oz · Intérieur noir',
        taille: '11 oz',
        couleur: 'Noir',
        couleurHex: '#1E2125',
        prixUnitaireCentimes: 50000,
        stockPhysique: 84,
        seuilAlerte: 18,
        paliers: [
          { quantiteMin: 12, prixUnitaireCentimes: 44000 },
          { quantiteMin: 36, prixUnitaireCentimes: 39000 },
        ],
      },
      {
        sku: 'MUG-BIC-11-BLEU',
        nom: '11 oz · Intérieur bleu cobalt',
        taille: '11 oz',
        couleur: 'Bleu',
        couleurHex: '#1D4ED8',
        prixUnitaireCentimes: 50000,
        stockPhysique: 5,
        seuilAlerte: 12,
        paliers: [
          { quantiteMin: 12, prixUnitaireCentimes: 44000 },
          { quantiteMin: 36, prixUnitaireCentimes: 39000 },
        ],
      },
    ],
  },
  {
    slug: 'tote-bag-polyester-canvas-300g',
    categorieSlug: 'textiles-vierges',
    nom: 'Sac tote bag canvas sublimation 300 g',
    descriptionCourte: 'Tissu épais blanc naturel avec anses longues renforcées.',
    description:
      'Sac réutilisable résistant format 38 × 42 cm prêt pour des impressions pleine face éclatantes. Convient aux salons, boutiques et événements.',
    matiere: 'Polyester canvas 300 g/m²',
    marque: 'Tendo Textile',
    conseilsPresse: '195 °C · 50 s · pression moyenne',
    vedette: false,
    images: [
      { url: IMG_TOTE_BAG, alt: 'Sac tote bag vierge en toile polyester canvas blanc 300 g à sublimer' },
      { url: IMG_SUB_COLLECTION_HAITI, alt: 'Collection d’objets sublimés personnalisés Haïti : sac tote bag motif tropical, tumbler, mug et sous-verre' },
    ],
    variantes: [
      {
        sku: 'TOT-CAN-3842-BLC',
        nom: '38 × 42 cm · Blanc',
        taille: 'Standard',
        couleur: 'Blanc',
        couleurHex: '#F7F7F5',
        prixUnitaireCentimes: 70000,
        stockPhysique: 120,
        seuilAlerte: 20,
        paliers: [
          { quantiteMin: 20, prixUnitaireCentimes: 56000 },
          { quantiteMin: 100, prixUnitaireCentimes: 45000 },
        ],
      },
    ],
  },
];

let seedExecuted = false;

export async function seedDatabaseIfEmpty(): Promise<void> {
  if (seedExecuted) return;

  const existingCats = await db.select({ id: categories.id }).from(categories).limit(1);
  if (existingCats.length > 0) {
    // Ensure info pages & zones exist even if partially seeded
    for (const p of SEED_PAGES) {
      await db.insert(pages).values(p).onConflictDoNothing({ target: pages.slug });
    }
    for (const z of SEED_ZONES) {
      await db
        .insert(zonesLivraison)
        .values(z)
        .onConflictDoNothing({ target: zonesLivraison.code });
    }
    seedExecuted = true;
    return;
  }

  // Insert categories
  const catMap = new Map<string, number>();
  for (const c of SEED_CATEGORIES) {
    const [row] = await db
      .insert(categories)
      .values(c)
      .onConflictDoNothing({ target: categories.slug })
      .returning();
    if (row) {
      catMap.set(c.slug, row.id);
    } else {
      const [found] = await db
        .select({ id: categories.id })
        .from(categories)
        .where(eq(categories.slug, c.slug))
        .limit(1);
      if (found) catMap.set(c.slug, found.id);
    }
  }

  // Insert zones
  for (const z of SEED_ZONES) {
    await db
      .insert(zonesLivraison)
      .values(z)
      .onConflictDoNothing({ target: zonesLivraison.code });
  }

  // Insert editable pages
  for (const p of SEED_PAGES) {
    await db.insert(pages).values(p).onConflictDoNothing({ target: pages.slug });
  }

  // Insert products, images, variants, tiers, and initial stock log
  for (const prod of SEED_PRODUCTS) {
    const catId = catMap.get(prod.categorieSlug);
    if (!catId) continue;

    const [insertedProd] = await db
      .insert(produits)
      .values({
        slug: prod.slug,
        categorieId: catId,
        nom: prod.nom,
        nomNormalise: normaliserTexte(`${prod.nom} ${prod.descriptionCourte} ${prod.matiere}`),
        descriptionCourte: prod.descriptionCourte,
        description: prod.description,
        matiere: prod.matiere,
        marque: prod.marque,
        conseilsPresse: prod.conseilsPresse,
        publie: true,
        vedette: prod.vedette,
      })
      .onConflictDoNothing({ target: produits.slug })
      .returning();

    if (!insertedProd) continue;

    for (let i = 0; i < prod.images.length; i++) {
      await db.insert(images).values({
        produitId: insertedProd.id,
        url: prod.images[i].url,
        alt: prod.images[i].alt,
        ordre: i,
      });
    }

    for (const v of prod.variantes) {
      const [insertedVar] = await db
        .insert(variantes)
        .values({
          produitId: insertedProd.id,
          sku: v.sku,
          nom: v.nom,
          taille: v.taille,
          couleur: v.couleur,
          couleurHex: v.couleurHex,
          prixUnitaireCentimes: v.prixUnitaireCentimes,
          stockPhysique: v.stockPhysique,
          stockReserve: 0,
          seuilAlerte: v.seuilAlerte,
          actif: true,
        })
        .onConflictDoNothing({ target: variantes.sku })
        .returning();

      if (!insertedVar) continue;

      for (const p of v.paliers) {
        await db
          .insert(paliersPrix)
          .values({
            varianteId: insertedVar.id,
            quantiteMin: p.quantiteMin,
            prixUnitaireCentimes: p.prixUnitaireCentimes,
          })
          .onConflictDoNothing();
      }

      await db.insert(mouvementsStock).values({
        varianteId: insertedVar.id,
        type: 'entree',
        quantite: v.stockPhysique,
        stockPhysiqueAvant: 0,
        stockPhysiqueApres: v.stockPhysique,
        stockReserveAvant: 0,
        stockReserveApres: 0,
        motif: 'Stock initial catalogue',
      });
    }
  }

  seedExecuted = true;
}
