import {
  boolean,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// 1. Utilisateurs (équipe d'administration & rôles)
export const utilisateurs = pgTable('utilisateurs', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().unique(),
  nom: text('nom').notNull().default(''),
  role: text('role').notNull().default('equipe'), // proprietaire | administrateur | equipe | lecteur
  actif: boolean('actif').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 2. Clients (commandes sans compte)
export const clients = pgTable('clients', {
  id: serial('id').primaryKey(),
  nom: text('nom').notNull(),
  email: text('email').notNull(),
  telephone: text('telephone').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 3. Zones de livraison & retrait
export const zonesLivraison = pgTable('zones_livraison', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  nom: text('nom').notNull(),
  delaiEstime: text('delai_estime').notNull().default('24–48 h'),
  fraisCentimes: integer('frais_centimes').notNull().default(0),
  gratuitDesCentimes: integer('gratuit_des_centimes'),
  estRetrait: boolean('est_retrait').notNull().default(false),
  actif: boolean('actif').notNull().default(true),
  ordre: integer('ordre').notNull().default(0),
});

// 4. Adresses
export const adresses = pgTable('adresses', {
  id: serial('id').primaryKey(),
  clientId: integer('client_id')
    .references(() => clients.id, { onDelete: 'cascade' })
    .notNull(),
  zoneId: integer('zone_id').references(() => zonesLivraison.id, { onDelete: 'set null' }),
  ligne1: text('ligne1').notNull(),
  ligne2: text('ligne2').notNull().default(''),
  ville: text('ville').notNull(),
  codePostal: text('code_postal').notNull().default(''),
  pays: text('pays').notNull().default('France'),
});

// 5. Catégories
export const categories = pgTable('categories', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  nom: text('nom').notNull(),
  description: text('description').notNull().default(''),
  ordre: integer('ordre').notNull().default(0),
  actif: boolean('actif').notNull().default(true),
});

// 6. Produits
export const produits = pgTable(
  'produits',
  {
    id: serial('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    categorieId: integer('categorie_id')
      .references(() => categories.id, { onDelete: 'restrict' })
      .notNull(),
    nom: text('nom').notNull(),
    nomNormalise: text('nom_normalise').notNull(),
    descriptionCourte: text('description_courte').notNull().default(''),
    description: text('description').notNull().default(''),
    matiere: text('matiere').notNull().default(''),
    marque: text('marque').notNull().default('Tendo'),
    conseilsPresse: text('conseils_presse').notNull().default(''),
    publie: boolean('publie').notNull().default(true),
    vedette: boolean('vedette').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('produits_cat_idx').on(table.categorieId),
    index('produits_publie_idx').on(table.publie),
  ],
);

// 7. Variantes (stock physique - stock réservé >= 0)
export const variantes = pgTable(
  'variantes',
  {
    id: serial('id').primaryKey(),
    produitId: integer('produit_id')
      .references(() => produits.id, { onDelete: 'cascade' })
      .notNull(),
    sku: text('sku').notNull().unique(),
    nom: text('nom').notNull(),
    taille: text('taille').notNull().default('Standard'),
    couleur: text('couleur').notNull().default('Blanc'),
    couleurHex: text('couleur_hex').notNull().default('#F4F4F2'),
    prixUnitaireCentimes: integer('prix_unitaire_centimes').notNull(),
    stockPhysique: integer('stock_physique').notNull().default(0),
    stockReserve: integer('stock_reserve').notNull().default(0),
    seuilAlerte: integer('seuil_alerte').notNull().default(10),
    actif: boolean('actif').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('variantes_produit_idx').on(table.produitId)],
);

// 8. Paliers de prix de gros par variante
export const paliersPrix = pgTable(
  'paliers_prix',
  {
    id: serial('id').primaryKey(),
    varianteId: integer('variante_id')
      .references(() => variantes.id, { onDelete: 'cascade' })
      .notNull(),
    quantiteMin: integer('quantite_min').notNull(),
    prixUnitaireCentimes: integer('prix_unitaire_centimes').notNull(),
  },
  (table) => [
    uniqueIndex('paliers_variante_qty_idx').on(table.varianteId, table.quantiteMin),
  ],
);

// 9. Images produits
export const images = pgTable('images', {
  id: serial('id').primaryKey(),
  produitId: integer('produit_id')
    .references(() => produits.id, { onDelete: 'cascade' })
    .notNull(),
  url: text('url').notNull(),
  alt: text('alt').notNull().default(''),
  ordre: integer('ordre').notNull().default(0),
});

// 10. Commandes
export const commandes = pgTable(
  'commandes',
  {
    id: serial('id').primaryKey(),
    reference: text('reference').notNull().unique(),
    codeVerification: text('code_verification').notNull(),
    idempotencyKey: text('idempotency_key').notNull().unique(),
    clientId: integer('client_id')
      .references(() => clients.id, { onDelete: 'restrict' })
      .notNull(),
    adresseId: integer('adresse_id').references(() => adresses.id, { onDelete: 'set null' }),
    zoneId: integer('zone_id')
      .references(() => zonesLivraison.id, { onDelete: 'restrict' })
      .notNull(),
    modeReception: text('mode_reception').notNull().default('livraison'), // livraison | retrait
    statutCommande: text('statut_commande').notNull().default('recue'),
    // livraison: recue | confirmee | en_preparation | expediee | livree | annulee
    // retrait:   recue | confirmee | en_preparation | prete | remise | annulee
    statutPaiement: text('statut_paiement').notNull().default('en_attente'), // en_attente | verifie | rembourse
    methodePaiement: text('methode_paiement').notNull().default('virement'), // virement | mobile_money | especes_retrait
    sousTotalCentimes: integer('sous_total_centimes').notNull(),
    fraisLivraisonCentimes: integer('frais_livraison_centimes').notNull().default(0),
    totalCentimes: integer('total_centimes').notNull(),
    devise: text('devise').notNull().default('HTG'),
    notesClient: text('notes_client').notNull().default(''),
    expireReservationAt: timestamp('expire_reservation_at').notNull(),
    reservationLiberee: boolean('reservation_liberee').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('commandes_statut_idx').on(table.statutCommande),
    index('commandes_expire_idx').on(table.expireReservationAt),
  ],
);

// 11. Lignes de commande (prix figés à la commande)
export const lignesCommande = pgTable('lignes_commande', {
  id: serial('id').primaryKey(),
  commandeId: integer('commande_id')
    .references(() => commandes.id, { onDelete: 'cascade' })
    .notNull(),
  varianteId: integer('variante_id')
    .references(() => variantes.id, { onDelete: 'restrict' })
    .notNull(),
  produitNom: text('produit_nom').notNull(),
  varianteNom: text('variante_nom').notNull(),
  sku: text('sku').notNull(),
  quantite: integer('quantite').notNull(),
  prixUnitaireCentimes: integer('prix_unitaire_centimes').notNull(),
  palierAppliqueMin: integer('palier_applique_min'),
  totalLigneCentimes: integer('total_ligne_centimes').notNull(),
});

// 12. Paiements (vérification manuelle — aucune carte stockée)
export const paiements = pgTable('paiements', {
  id: serial('id').primaryKey(),
  commandeId: integer('commande_id')
    .references(() => commandes.id, { onDelete: 'cascade' })
    .notNull(),
  methode: text('methode').notNull(), // virement | mobile_money | especes_retrait
  referenceExterne: text('reference_externe').notNull().default(''),
  montantCentimes: integer('montant_centimes').notNull(),
  statut: text('statut').notNull().default('en_attente'), // en_attente | verifie | rembourse
  note: text('note').notNull().default(''),
  verifieParId: integer('verifie_par_id').references(() => utilisateurs.id, {
    onDelete: 'set null',
  }),
  verifieAt: timestamp('verifie_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 13. Journal des mouvements de stock (F11)
export const mouvementsStock = pgTable(
  'mouvements_stock',
  {
    id: serial('id').primaryKey(),
    varianteId: integer('variante_id')
      .references(() => variantes.id, { onDelete: 'cascade' })
      .notNull(),
    utilisateurId: integer('utilisateur_id').references(() => utilisateurs.id, {
      onDelete: 'set null',
    }),
    commandeId: integer('commande_id').references(() => commandes.id, {
      onDelete: 'set null',
    }),
    type: text('type').notNull(), // entree | sortie | correction | reservation | liberation | expedition
    quantite: integer('quantite').notNull(),
    stockPhysiqueAvant: integer('stock_physique_avant').notNull(),
    stockPhysiqueApres: integer('stock_physique_apres').notNull(),
    stockReserveAvant: integer('stock_reserve_avant').notNull(),
    stockReserveApres: integer('stock_reserve_apres').notNull(),
    motif: text('motif').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('mouvements_variante_idx').on(table.varianteId)],
);

// 14. Historique des statuts de commande
export const historiqueStatuts = pgTable('historique_statuts', {
  id: serial('id').primaryKey(),
  commandeId: integer('commande_id')
    .references(() => commandes.id, { onDelete: 'cascade' })
    .notNull(),
  utilisateurId: integer('utilisateur_id').references(() => utilisateurs.id, {
    onDelete: 'set null',
  }),
  ancienStatut: text('ancien_statut').notNull().default(''),
  nouveauStatut: text('nouveau_statut').notNull(),
  commentaire: text('commentaire').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 15. Pages d'information modifiables (F14)
export const pages = pgTable('pages', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  titre: text('titre').notNull(),
  contenu: text('contenu').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  updatedById: integer('updated_by_id').references(() => utilisateurs.id, {
    onDelete: 'set null',
  }),
});
