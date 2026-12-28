import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response, type NextFunction } from 'express';
import { and, asc, desc, eq, inArray, lte, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from './src/db/index.ts';
import {
  adresses,
  categories,
  clients,
  commandes,
  historiqueStatuts,
  images,
  lignesCommande,
  mouvementsStock,
  pages,
  paiements,
  paliersPrix,
  produits,
  utilisateurs,
  variantes,
  zonesLivraison,
} from './src/db/schema.ts';
import { seedDatabaseIfEmpty } from './src/db/seed.ts';
import { requireAuth, requireRole, type AuthRequest, type Role } from './src/middleware/auth.ts';
import {
  calculerPrixUnitaireAvecPalier,
  estUrlSure,
  formaterPrix,
  normaliserTexte,
  STATUTS_LIVRAISON,
  STATUTS_RETRAIT,
} from './src/shared/format.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env['PORT'] || 3000);
const isProduction = process.env['NODE_ENV'] === 'production';

// ---------- Helper: Seed guard (lazy on first request, no eager startup probe) ----------
let seedPromise: Promise<void> | null = null;
async function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = seedDatabaseIfEmpty().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  await seedPromise;
}

// ---------- Helper: Simple in-memory rate limiter ----------
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = rateBuckets.get(key);
  if (!entry || entry.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxRequests) return false;
  entry.count += 1;
  return true;
}

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function genererReferenceCommande(): string {
  const year = new Date().getFullYear();
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars[crypto.randomInt(chars.length)];
  }
  return `TM-${year}-${suffix}`;
}

function genererCodeVerification(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[crypto.randomInt(chars.length)];
  }
  return code;
}

function buildInstructionsPaiement(methode: string, reference: string, totalCentimes: number) {
  const montant = formaterPrix(totalCentimes);
  if (methode === 'mobile_money') {
    return {
      titre: 'Paiement par Mobile Money',
      referenceACommuniquer: reference,
      details: [
        `Envoyez exactement ${montant} sur le compte marchand Tendo Multiservices (numéro communiqué après validation finale du propriétaire).`,
        `Indiquez impérativement la référence ${reference} en motif du transfert.`,
        'Votre commande sera confirmée dès vérification manuelle par notre équipe. Les articles sont réservés pendant 24 h.',
      ],
    };
  }
  if (methode === 'especes_retrait') {
    return {
      titre: 'Règlement au retrait en boutique',
      referenceACommuniquer: reference,
      details: [
        `Préparez le montant exact de ${montant} lors du passage à l’atelier Tendo Multiservices.`,
        `Présentez la référence ${reference} au comptoir. Les articles sont réservés pendant 24 h ouvrées.`,
        'Aucun paiement n’est prélevé en ligne.',
      ],
    };
  }
  return {
    titre: 'Paiement par virement bancaire',
    referenceACommuniquer: reference,
    details: [
      `Effectuez un virement de ${montant} vers le compte bancaire Tendo Multiservices (IBAN / RIB à valider par le propriétaire).`,
      `Indiquez la référence ${reference} dans le libellé du virement.`,
      'Aucune commande n’est marquée payée avant vérification manuelle. Votre stock reste réservé pendant 24 h.',
    ],
  };
}

// ---------- Helper: Release expired unpaid reservations (>24h) ----------
async function libererReservationsExpirees(): Promise<number> {
  const now = new Date();
  let releasedCount = 0;

  await db.transaction(async (tx) => {
    const expired = await tx
      .select()
      .from(commandes)
      .where(
        and(
          eq(commandes.statutPaiement, 'en_attente'),
          eq(commandes.reservationLiberee, false),
          lte(commandes.expireReservationAt, now),
          inArray(commandes.statutCommande, ['recue', 'confirmee']),
        ),
      )
      .for('update');

    for (const cmd of expired) {
      const lignes = await tx
        .select()
        .from(lignesCommande)
        .where(eq(lignesCommande.commandeId, cmd.id));

      for (const ligne of lignes) {
        const [v] = await tx
          .select()
          .from(variantes)
          .where(eq(variantes.id, ligne.varianteId))
          .for('update');

        if (!v) continue;
        const nouvelleReserve = Math.max(0, v.stockReserve - ligne.quantite);
        await tx
          .update(variantes)
          .set({ stockReserve: nouvelleReserve })
          .where(eq(variantes.id, v.id));

        await tx.insert(mouvementsStock).values({
          varianteId: v.id,
          commandeId: cmd.id,
          type: 'liberation',
          quantite: ligne.quantite,
          stockPhysiqueAvant: v.stockPhysique,
          stockPhysiqueApres: v.stockPhysique,
          stockReserveAvant: v.stockReserve,
          stockReserveApres: nouvelleReserve,
          motif: `Expiration réservation 24 h (${cmd.reference})`,
        });
      }

      await tx
        .update(commandes)
        .set({
          statutCommande: 'annulee',
          reservationLiberee: true,
          updatedAt: now,
        })
        .where(eq(commandes.id, cmd.id));

      await tx.insert(historiqueStatuts).values({
        commandeId: cmd.id,
        ancienStatut: cmd.statutCommande,
        nouveauStatut: 'annulee',
        commentaire: 'Annulation automatique : délai de réservation de 24 h dépassé sans vérification du paiement.',
      });

      releasedCount += 1;
    }
  });

  return releasedCount;
}

// ---------- Helper: Hydrate full product DTOs ----------
async function hydrateProduits(onlyPublished: boolean) {
  const allCats = await db.select().from(categories).orderBy(asc(categories.ordre));
  const catById = new Map(allCats.map((c) => [c.id, c]));

  const prodRows = onlyPublished
    ? await db
        .select()
        .from(produits)
        .where(eq(produits.publie, true))
        .orderBy(desc(produits.vedette), asc(produits.nom))
    : await db.select().from(produits).orderBy(desc(produits.updatedAt));

  if (prodRows.length === 0) return [];
  const prodIds = prodRows.map((p) => p.id);

  const imgRows = await db
    .select()
    .from(images)
    .where(inArray(images.produitId, prodIds))
    .orderBy(asc(images.ordre), asc(images.id));

  const varRows = await db
    .select()
    .from(variantes)
    .where(inArray(variantes.produitId, prodIds))
    .orderBy(asc(variantes.id));

  const varIds = varRows.map((v) => v.id);
  const tierRows =
    varIds.length > 0
      ? await db
          .select()
          .from(paliersPrix)
          .where(inArray(paliersPrix.varianteId, varIds))
          .orderBy(asc(paliersPrix.quantiteMin))
      : [];

  const tiersByVar = new Map<number, typeof tierRows>();
  for (const t of tierRows) {
    const arr = tiersByVar.get(t.varianteId) || [];
    arr.push(t);
    tiersByVar.set(t.varianteId, arr);
  }

  const imgsByProd = new Map<number, typeof imgRows>();
  for (const im of imgRows) {
    const arr = imgsByProd.get(im.produitId) || [];
    arr.push(im);
    imgsByProd.set(im.produitId, arr);
  }

  const varsByProd = new Map<number, typeof varRows>();
  for (const v of varRows) {
    if (onlyPublished && !v.actif) continue;
    const arr = varsByProd.get(v.produitId) || [];
    arr.push(v);
    varsByProd.set(v.produitId, arr);
  }

  return prodRows.map((p) => {
    const cat = catById.get(p.categorieId);
    const pVars = (varsByProd.get(p.id) || []).map((v) => {
      const paliers = (tiersByVar.get(v.id) || []).map((t) => ({
        id: t.id,
        varianteId: t.varianteId,
        quantiteMin: t.quantiteMin,
        prixUnitaireCentimes: t.prixUnitaireCentimes,
      }));
      const stockDisponible = Math.max(0, v.stockPhysique - v.stockReserve);
      return {
        id: v.id,
        produitId: v.produitId,
        sku: v.sku,
        nom: v.nom,
        taille: v.taille,
        couleur: v.couleur,
        couleurHex: v.couleurHex,
        prixUnitaireCentimes: v.prixUnitaireCentimes,
        stockPhysique: v.stockPhysique,
        stockReserve: v.stockReserve,
        stockDisponible,
        seuilAlerte: v.seuilAlerte,
        actif: v.actif,
        paliers,
      };
    });

    const basePrices = pVars.map((v) => v.prixUnitaireCentimes);
    const allPrices = pVars.flatMap((v) => [
      v.prixUnitaireCentimes,
      ...v.paliers.map((t) => t.prixUnitaireCentimes),
    ]);
    const stockDisponibleTotal = pVars.reduce((acc, v) => acc + v.stockDisponible, 0);

    return {
      id: p.id,
      slug: p.slug,
      categorieId: p.categorieId,
      categorieNom: cat?.nom || 'Divers',
      categorieSlug: cat?.slug || 'divers',
      nom: p.nom,
      nomNormalise: p.nomNormalise,
      descriptionCourte: p.descriptionCourte,
      description: p.description,
      matiere: p.matiere,
      marque: p.marque,
      conseilsPresse: p.conseilsPresse,
      publie: p.publie,
      vedette: p.vedette,
      images: imgsByProd.get(p.id) || [],
      variantes: pVars,
      prixMinCentimes: basePrices.length ? Math.min(...basePrices) : 0,
      prixGrosMinCentimes: allPrices.length ? Math.min(...allPrices) : 0,
      stockDisponibleTotal,
      enStock: stockDisponibleTotal > 0,
    };
  });
}

// ---------- Validation schemas ----------
const CommandePayloadSchema = z.object({
  idempotencyKey: z.string().trim().min(8).max(120),
  client: z.object({
    nom: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(160),
    telephone: z.string().trim().min(6).max(40),
  }),
  modeReception: z.enum(['livraison', 'retrait']),
  zoneId: z.number().int().positive(),
  methodePaiement: z.enum(['virement', 'mobile_money', 'especes_retrait']),
  adresse: z
    .object({
      ligne1: z.string().trim().max(200),
      ligne2: z.string().trim().max(200).optional().default(''),
      ville: z.string().trim().max(120),
      codePostal: z.string().trim().max(30).optional().default(''),
      pays: z.string().trim().max(80).optional().default('France'),
    })
    .optional(),
  notesClient: z.string().trim().max(500).optional().default(''),
  items: z
    .array(
      z.object({
        varianteId: z.number().int().positive(),
        quantite: z.number().int().min(1).max(10000),
      }),
    )
    .min(1)
    .max(50),
});

const SuiviSchema = z.object({
  reference: z.string().trim().min(4).max(40),
  codeVerification: z.string().trim().min(4).max(20),
});

const MouvementSchema = z.object({
  varianteId: z.number().int().positive(),
  type: z.enum(['entree', 'sortie', 'correction']),
  quantite: z.number().int().min(0).max(100000),
  motif: z.string().trim().min(3).max(240),
});

const ProduitCreateSchema = z.object({
  nom: z.string().trim().min(2).max(160),
  slug: z.string().trim().min(2).max(180).optional(),
  categorieId: z.number().int().positive(),
  descriptionCourte: z.string().trim().max(260).optional().default(''),
  description: z.string().trim().max(4000).optional().default(''),
  matiere: z.string().trim().max(160).optional().default(''),
  marque: z.string().trim().max(100).optional().default('Tendo'),
  conseilsPresse: z.string().trim().max(240).optional().default(''),
  publie: z.boolean().optional().default(true),
  vedette: z.boolean().optional().default(false),
  imageUrl: z.string().trim().max(500).optional().default(''),
  imageAlt: z.string().trim().max(200).optional().default(''),
  varianteInitiale: z
    .object({
      sku: z.string().trim().min(2).max(60),
      nom: z.string().trim().min(2).max(120),
      taille: z.string().trim().max(60).optional().default('Standard'),
      couleur: z.string().trim().max(60).optional().default('Blanc'),
      couleurHex: z.string().trim().max(20).optional().default('#F7F7F5'),
      prixUnitaireCentimes: z.number().int().min(1).max(100000000),
      stockPhysique: z.number().int().min(0).max(1000000),
      seuilAlerte: z.number().int().min(0).max(100000).optional().default(10),
    })
    .optional(),
});

const ProduitUpdateSchema = z.object({
  nom: z.string().trim().min(2).max(160).optional(),
  categorieId: z.number().int().positive().optional(),
  descriptionCourte: z.string().trim().max(260).optional(),
  description: z.string().trim().max(4000).optional(),
  matiere: z.string().trim().max(160).optional(),
  marque: z.string().trim().max(100).optional(),
  conseilsPresse: z.string().trim().max(240).optional(),
  publie: z.boolean().optional(),
  vedette: z.boolean().optional(),
  imageUrl: z.string().trim().max(500).optional(),
  imageAlt: z.string().trim().max(200).optional(),
});

const VarianteCreateSchema = z.object({
  produitId: z.number().int().positive(),
  sku: z.string().trim().min(2).max(60),
  nom: z.string().trim().min(2).max(120),
  taille: z.string().trim().max(60).optional().default('Standard'),
  couleur: z.string().trim().max(60).optional().default('Blanc'),
  couleurHex: z.string().trim().max(20).optional().default('#F7F7F5'),
  prixUnitaireCentimes: z.number().int().min(1).max(100000000),
  stockPhysique: z.number().int().min(0).max(1000000),
  seuilAlerte: z.number().int().min(0).max(100000).optional().default(10),
  actif: z.boolean().optional().default(true),
});

const VarianteUpdateSchema = z.object({
  nom: z.string().trim().min(2).max(120).optional(),
  taille: z.string().trim().max(60).optional(),
  couleur: z.string().trim().max(60).optional(),
  couleurHex: z.string().trim().max(20).optional(),
  prixUnitaireCentimes: z.number().int().min(1).max(100000000).optional(),
  seuilAlerte: z.number().int().min(0).max(100000).optional(),
  actif: z.boolean().optional(),
});

const PalierCreateSchema = z.object({
  varianteId: z.number().int().positive(),
  quantiteMin: z.number().int().min(2).max(100000),
  prixUnitaireCentimes: z.number().int().min(1).max(100000000),
});

const ZoneUpdateSchema = z.object({
  nom: z.string().trim().min(2).max(160).optional(),
  delaiEstime: z.string().trim().min(1).max(80).optional(),
  fraisCentimes: z.number().int().min(0).max(10000000).optional(),
  gratuitDesCentimes: z.number().int().min(0).max(100000000).nullable().optional(),
  estRetrait: z.boolean().optional(),
  actif: z.boolean().optional(),
});

const ZoneCreateSchema = z.object({
  code: z.string().trim().min(2).max(40),
  nom: z.string().trim().min(2).max(160),
  delaiEstime: z.string().trim().min(1).max(80),
  fraisCentimes: z.number().int().min(0).max(10000000),
  gratuitDesCentimes: z.number().int().min(0).max(100000000).nullable().optional(),
  estRetrait: z.boolean().optional().default(false),
  actif: z.boolean().optional().default(true),
});

// ---------- Express App Setup ----------
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

// Ensure baseline catalog/pages exist lazily for API routes
app.use('/api', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    await ensureSeeded();
    next();
  } catch (err) {
    console.error('Database initialization error:', err);
    res.status(503).json({ error: 'Service momentanément indisponible. Réessayez dans un instant.' });
  }
});

// ======================== PUBLIC ROUTES ========================

app.get('/api/categories', async (_req: Request, res: Response) => {
  try {
    const rows = await db
      .select()
      .from(categories)
      .where(eq(categories.actif, true))
      .orderBy(asc(categories.ordre), asc(categories.nom));
    res.json({ categories: rows });
  } catch (err) {
    console.error('GET /api/categories failed:', err);
    res.status(500).json({ error: 'Impossible de charger les catégories.' });
  }
});

app.get('/api/produits', async (req: Request, res: Response) => {
  try {
    const qRaw = typeof req.query['q'] === 'string' ? req.query['q'] : '';
    const qNorm = normaliserTexte(qRaw);
    const catSlug = typeof req.query['categorie'] === 'string' ? req.query['categorie'].trim() : '';
    const taille = typeof req.query['taille'] === 'string' ? req.query['taille'].trim() : '';
    const couleur = typeof req.query['couleur'] === 'string' ? req.query['couleur'].trim() : '';
    const disponibleOnly = req.query['disponible'] === 'true' || req.query['disponible'] === '1';
    const prixMin = req.query['prixMin'] ? Number(req.query['prixMin']) : null;
    const prixMax = req.query['prixMax'] ? Number(req.query['prixMax']) : null;
    const sort = typeof req.query['sort'] === 'string' ? req.query['sort'] : 'vedette';
    const page = Math.max(1, Number(req.query['page']) || 1);
    const limit = Math.min(48, Math.max(1, Number(req.query['limit']) || 24));

    const all = await hydrateProduits(true);

    // Collect global filter facets from published products
    const taillesSet = new Set<string>();
    const couleursSet = new Set<string>();
    for (const p of all) {
      for (const v of p.variantes) {
        if (v.taille) taillesSet.add(v.taille);
        if (v.couleur) couleursSet.add(v.couleur);
      }
    }

    let filtered = all.filter((p) => {
      if (catSlug && p.categorieSlug !== catSlug) return false;
      if (qNorm) {
        const hay = normaliserTexte(
          `${p.nom} ${p.descriptionCourte} ${p.description} ${p.matiere} ${p.categorieNom} ${p.marque} ${p.variantes.map((v) => `${v.sku} ${v.nom} ${v.couleur} ${v.taille}`).join(' ')}`,
        );
        if (!hay.includes(qNorm)) return false;
      }
      if (taille) {
        if (!p.variantes.some((v) => normaliserTexte(v.taille) === normaliserTexte(taille))) {
          return false;
        }
      }
      if (couleur) {
        if (!p.variantes.some((v) => normaliserTexte(v.couleur) === normaliserTexte(couleur))) {
          return false;
        }
      }
      if (disponibleOnly && !p.enStock) return false;
      if (prixMin !== null && Number.isFinite(prixMin) && prixMin > 0) {
        if (p.prixMinCentimes < prixMin) return false;
      }
      if (prixMax !== null && Number.isFinite(prixMax) && prixMax > 0) {
        if (p.prixMinCentimes > prixMax) return false;
      }
      return true;
    });

    if (sort === 'prix_asc') {
      filtered = [...filtered].sort((a, b) => a.prixMinCentimes - b.prixMinCentimes);
    } else if (sort === 'prix_desc') {
      filtered = [...filtered].sort((a, b) => b.prixMinCentimes - a.prixMinCentimes);
    } else if (sort === 'nom') {
      filtered = [...filtered].sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
    }

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(page, totalPages);
    const offset = (safePage - 1) * limit;
    const slice = filtered.slice(offset, offset + limit).map(({ nomNormalise: _n, ...rest }) => rest);

    res.json({
      produits: slice,
      pagination: { page: safePage, limit, total, totalPages },
      facets: {
        tailles: Array.from(taillesSet).sort((a, b) => a.localeCompare(b, 'fr')),
        couleurs: Array.from(couleursSet).sort((a, b) => a.localeCompare(b, 'fr')),
      },
    });
  } catch (err) {
    console.error('GET /api/produits failed:', err);
    res.status(500).json({ error: 'Impossible de charger le catalogue.' });
  }
});

app.get('/api/produits/:slug', async (req: Request, res: Response) => {
  try {
    const slug = String(req.params['slug'] || '').trim();
    if (!slug) {
      res.status(400).json({ error: 'Produit invalide.' });
      return;
    }
    const all = await hydrateProduits(true);
    const found = all.find((p) => p.slug === slug);
    if (!found) {
      res.status(404).json({ error: 'Produit introuvable.' });
      return;
    }
    const { nomNormalise: _n, ...clean } = found;
    res.json({ produit: clean });
  } catch (err) {
    console.error('GET /api/produits/:slug failed:', err);
    res.status(500).json({ error: 'Impossible de charger la fiche produit.' });
  }
});

app.get('/api/zones-livraison', async (_req: Request, res: Response) => {
  try {
    const rows = await db
      .select()
      .from(zonesLivraison)
      .where(eq(zonesLivraison.actif, true))
      .orderBy(asc(zonesLivraison.ordre), asc(zonesLivraison.id));
    res.json({ zones: rows });
  } catch (err) {
    console.error('GET /api/zones-livraison failed:', err);
    res.status(500).json({ error: 'Impossible de charger les zones de livraison.' });
  }
});

app.get('/api/pages', async (_req: Request, res: Response) => {
  try {
    const rows = await db
      .select({
        id: pages.id,
        slug: pages.slug,
        titre: pages.titre,
        contenu: pages.contenu,
        updatedAt: pages.updatedAt,
      })
      .from(pages)
      .orderBy(asc(pages.id));
    res.json({ pages: rows });
  } catch (err) {
    console.error('GET /api/pages failed:', err);
    res.status(500).json({ error: 'Impossible de charger les pages d’information.' });
  }
});

app.get('/api/pages/:slug', async (req: Request, res: Response) => {
  try {
    const slug = String(req.params['slug'] || '').trim();
    const [row] = await db
      .select({
        id: pages.id,
        slug: pages.slug,
        titre: pages.titre,
        contenu: pages.contenu,
        updatedAt: pages.updatedAt,
      })
      .from(pages)
      .where(eq(pages.slug, slug))
      .limit(1);
    if (!row) {
      res.status(404).json({ error: 'Page introuvable.' });
      return;
    }
    res.json({ page: row });
  } catch (err) {
    console.error('GET /api/pages/:slug failed:', err);
    res.status(500).json({ error: 'Impossible de charger la page.' });
  }
});

// Create order: atomic transaction, FOR UPDATE locking, server-side pricing, idempotency (F06, F07, F08, F10)
app.post('/api/commandes', async (req: Request, res: Response) => {
  const ip = getClientIp(req);
  if (!checkRateLimit(`cmd:${ip}`, 12, 60_000)) {
    res.status(429).json({
      error: 'Trop de tentatives. Veuillez patienter une minute avant de réessayer.',
    });
    return;
  }

  const parsed = CommandePayloadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Veuillez vérifier les informations saisies dans le formulaire de commande.',
    });
    return;
  }
  const input = parsed.data;

  // Validate delivery address when mode is livraison
  if (input.modeReception === 'livraison') {
    if (!input.adresse || input.adresse.ligne1.length < 3 || input.adresse.ville.length < 2) {
      res.status(400).json({
        error: 'L’adresse complète et la ville sont obligatoires pour une livraison.',
      });
      return;
    }
  } else if (input.methodePaiement === 'especes_retrait' && input.modeReception !== 'retrait') {
    res.status(400).json({ error: 'Mode de paiement incompatible avec le mode de réception.' });
    return;
  }

  // Merge duplicate varianteId lines cleanly
  const qtyByVariante = new Map<number, number>();
  for (const item of input.items) {
    qtyByVariante.set(item.varianteId, (qtyByVariante.get(item.varianteId) || 0) + item.quantite);
  }

  try {
    // Opportunistically release expired reservations before checking stock
    await libererReservationsExpirees().catch((err) => {
      console.error('Background expiration check failed:', err);
    });

    const outcome = await db.transaction(async (tx) => {
      // Idempotency check (anti-double clic / retry safe)
      const existingOrders = await tx
        .select()
        .from(commandes)
        .where(eq(commandes.idempotencyKey, input.idempotencyKey))
        .limit(1);

      if (existingOrders.length > 0) {
        const existing = existingOrders[0];
        const [zoneRow] = await tx
          .select()
          .from(zonesLivraison)
          .where(eq(zonesLivraison.id, existing.zoneId))
          .limit(1);
        return {
          alreadyExists: true,
          commande: existing,
          zone: zoneRow,
        };
      }

      // Check delivery / pickup zone
      const [zone] = await tx
        .select()
        .from(zonesLivraison)
        .where(and(eq(zonesLivraison.id, input.zoneId), eq(zonesLivraison.actif, true)))
        .limit(1);

      if (!zone) {
        throw Object.assign(new Error('Zone de livraison ou de retrait invalide.'), { status: 400 });
      }
      if (input.modeReception === 'retrait' && !zone.estRetrait) {
        throw Object.assign(new Error('Cette zone n’autorise pas le retrait en boutique.'), {
          status: 400,
        });
      }
      if (input.modeReception === 'livraison' && zone.estRetrait) {
        throw Object.assign(new Error('Veuillez sélectionner une zone de livraison.'), {
          status: 400,
        });
      }

      // Lock variants in deterministic ascending ID order to prevent deadlocks
      const varIds = Array.from(qtyByVariante.keys()).sort((a, b) => a - b);
      const lockedVariants = await tx
        .select()
        .from(variantes)
        .where(inArray(variantes.id, varIds))
        .orderBy(asc(variantes.id))
        .for('update');

      if (lockedVariants.length !== varIds.length) {
        throw Object.assign(new Error('Un ou plusieurs articles ne sont plus disponibles.'), {
          status: 400,
        });
      }

      const prodIds = Array.from(new Set(lockedVariants.map((v) => v.produitId)));
      const prodRows = await tx
        .select()
        .from(produits)
        .where(and(inArray(produits.id, prodIds), eq(produits.publie, true)));
      const prodMap = new Map(prodRows.map((p) => [p.id, p]));

      const tierRows = await tx
        .select()
        .from(paliersPrix)
        .where(inArray(paliersPrix.varianteId, varIds))
        .orderBy(asc(paliersPrix.quantiteMin));

      const tiersByVar = new Map<number, typeof tierRows>();
      for (const t of tierRows) {
        const arr = tiersByVar.get(t.varianteId) || [];
        arr.push(t);
        tiersByVar.set(t.varianteId, arr);
      }

      let sousTotalCentimes = 0;
      const linesToInsert: Array<{
        varianteId: number;
        produitNom: string;
        varianteNom: string;
        sku: string;
        quantite: number;
        prixUnitaireCentimes: number;
        palierAppliqueMin: number | null;
        totalLigneCentimes: number;
        stockPhysiqueAvant: number;
        stockReserveAvant: number;
      }> = [];

      for (const v of lockedVariants) {
        const qty = qtyByVariante.get(v.id) || 0;
        const prod = prodMap.get(v.produitId);
        if (!v.actif || !prod) {
          throw Object.assign(
            new Error(`L’article ${v.sku} n’est plus disponible à la vente.`),
            { status: 409 },
          );
        }

        const disponible = v.stockPhysique - v.stockReserve;
        if (disponible < qty) {
          throw Object.assign(
            new Error(
              `Stock insuffisant pour ${prod.nom} (${v.nom}) : ${Math.max(0, disponible)} disponible(s), ${qty} demandé(s).`,
            ),
            { status: 409 },
          );
        }

        const tiers = tiersByVar.get(v.id) || [];
        const { prixUnitaireCentimes, palierAppliqueMin } = calculerPrixUnitaireAvecPalier(
          v.prixUnitaireCentimes,
          tiers,
          qty,
        );
        const totalLigneCentimes = prixUnitaireCentimes * qty;
        sousTotalCentimes += totalLigneCentimes;

        linesToInsert.push({
          varianteId: v.id,
          produitNom: prod.nom,
          varianteNom: v.nom,
          sku: v.sku,
          quantite: qty,
          prixUnitaireCentimes,
          palierAppliqueMin,
          totalLigneCentimes,
          stockPhysiqueAvant: v.stockPhysique,
          stockReserveAvant: v.stockReserve,
        });
      }

      // Compute shipping server-side
      let fraisLivraisonCentimes = 0;
      if (input.modeReception === 'livraison') {
        if (
          zone.gratuitDesCentimes !== null &&
          sousTotalCentimes >= zone.gratuitDesCentimes
        ) {
          fraisLivraisonCentimes = 0;
        } else {
          fraisLivraisonCentimes = zone.fraisCentimes;
        }
      }
      const totalCentimes = sousTotalCentimes + fraisLivraisonCentimes;

      // Insert client
      const [clientRow] = await tx
        .insert(clients)
        .values({
          nom: input.client.nom,
          email: input.client.email.toLowerCase(),
          telephone: input.client.telephone,
        })
        .returning();

      let adresseId: number | null = null;
      if (input.modeReception === 'livraison' && input.adresse) {
        const [addrRow] = await tx
          .insert(adresses)
          .values({
            clientId: clientRow.id,
            zoneId: zone.id,
            ligne1: input.adresse.ligne1,
            ligne2: input.adresse.ligne2 || '',
            ville: input.adresse.ville,
            codePostal: input.adresse.codePostal || '',
            pays: input.adresse.pays || 'France',
          })
          .returning();
        adresseId = addrRow.id;
      }

      // Generate unique order reference + 6-char verification code
      const reference = genererReferenceCommande();
      const codeVerification = genererCodeVerification();
      const expireReservationAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

      const [cmdRow] = await tx
        .insert(commandes)
        .values({
          reference,
          codeVerification,
          idempotencyKey: input.idempotencyKey,
          clientId: clientRow.id,
          adresseId,
          zoneId: zone.id,
          modeReception: input.modeReception,
          statutCommande: 'recue',
          statutPaiement: 'en_attente',
          methodePaiement: input.methodePaiement,
          sousTotalCentimes,
          fraisLivraisonCentimes,
          totalCentimes,
          devise: 'HTG',
          notesClient: input.notesClient || '',
          expireReservationAt,
          reservationLiberee: false,
        })
        .returning();

      // Insert order lines, reserve stock atomically, and log movements
      for (const l of linesToInsert) {
        await tx.insert(lignesCommande).values({
          commandeId: cmdRow.id,
          varianteId: l.varianteId,
          produitNom: l.produitNom,
          varianteNom: l.varianteNom,
          sku: l.sku,
          quantite: l.quantite,
          prixUnitaireCentimes: l.prixUnitaireCentimes,
          palierAppliqueMin: l.palierAppliqueMin,
          totalLigneCentimes: l.totalLigneCentimes,
        });

        const nouvelleReserve = l.stockReserveAvant + l.quantite;
        await tx
          .update(variantes)
          .set({ stockReserve: nouvelleReserve })
          .where(eq(variantes.id, l.varianteId));

        await tx.insert(mouvementsStock).values({
          varianteId: l.varianteId,
          commandeId: cmdRow.id,
          type: 'reservation',
          quantite: l.quantite,
          stockPhysiqueAvant: l.stockPhysiqueAvant,
          stockPhysiqueApres: l.stockPhysiqueAvant,
          stockReserveAvant: l.stockReserveAvant,
          stockReserveApres: nouvelleReserve,
          motif: `Réservation commande ${reference}`,
        });
      }

      // Create pending payment record (no card data ever stored)
      await tx.insert(paiements).values({
        commandeId: cmdRow.id,
        methode: input.methodePaiement,
        montantCentimes: totalCentimes,
        statut: 'en_attente',
        note: 'En attente de vérification manuelle par l’équipe.',
      });

      await tx.insert(historiqueStatuts).values({
        commandeId: cmdRow.id,
        ancienStatut: '',
        nouveauStatut: 'recue',
        commentaire: 'Commande enregistrée. Stock réservé pendant 24 h.',
      });

      return { alreadyExists: false, commande: cmdRow, zone };
    });

    const cmd = outcome.commande;
    res.status(outcome.alreadyExists ? 200 : 201).json({
      commande: {
        reference: cmd.reference,
        codeVerification: cmd.codeVerification,
        modeReception: cmd.modeReception,
        statutCommande: cmd.statutCommande,
        statutPaiement: cmd.statutPaiement,
        methodePaiement: cmd.methodePaiement,
        sousTotalCentimes: cmd.sousTotalCentimes,
        fraisLivraisonCentimes: cmd.fraisLivraisonCentimes,
        totalCentimes: cmd.totalCentimes,
        devise: cmd.devise,
        zoneNom: outcome.zone?.nom || '',
        expireReservationAt: cmd.expireReservationAt,
        instructionsPaiement: buildInstructionsPaiement(
          cmd.methodePaiement,
          cmd.reference,
          cmd.totalCentimes,
        ),
      },
      dupliqueEvite: outcome.alreadyExists,
    });
  } catch (err: unknown) {
    const status =
      typeof err === 'object' && err !== null && 'status' in err && typeof err.status === 'number'
        ? err.status
        : 500;
    const message =
      status < 500 && err instanceof Error
        ? err.message
        : 'Impossible d’enregistrer la commande. Veuillez réessayer.';
    if (status >= 500) console.error('POST /api/commandes failed:', err);
    res.status(status).json({ error: message });
  }
});

// Order tracking (F09): reference + verification code required
app.post('/api/suivi', async (req: Request, res: Response) => {
  const ip = getClientIp(req);
  if (!checkRateLimit(`suivi:${ip}`, 25, 60_000)) {
    res.status(429).json({
      error: 'Trop de recherches de suivi. Patientez une minute avant de réessayer.',
    });
    return;
  }

  const parsed = SuiviSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'La référence et le code de vérification sont obligatoires.',
    });
    return;
  }

  const reference = parsed.data.reference.toUpperCase();
  const code = parsed.data.codeVerification.toUpperCase();

  try {
    const [cmd] = await db
      .select()
      .from(commandes)
      .where(eq(commandes.reference, reference))
      .limit(1);

    if (!cmd || !safeEqualStrings(cmd.codeVerification.toUpperCase(), code)) {
      res.status(404).json({
        error: 'Aucune commande trouvée avec cette référence et ce code de vérification.',
      });
      return;
    }

    const [client] = await db
      .select({ nom: clients.nom })
      .from(clients)
      .where(eq(clients.id, cmd.clientId))
      .limit(1);

    const [zone] = await db
      .select()
      .from(zonesLivraison)
      .where(eq(zonesLivraison.id, cmd.zoneId))
      .limit(1);

    let adresse = null;
    if (cmd.adresseId) {
      const [a] = await db
        .select({
          ligne1: adresses.ligne1,
          ligne2: adresses.ligne2,
          ville: adresses.ville,
          codePostal: adresses.codePostal,
          pays: adresses.pays,
        })
        .from(adresses)
        .where(eq(adresses.id, cmd.adresseId))
        .limit(1);
      adresse = a || null;
    }

    const lignes = await db
      .select()
      .from(lignesCommande)
      .where(eq(lignesCommande.commandeId, cmd.id))
      .orderBy(asc(lignesCommande.id));

    const historique = await db
      .select({
        id: historiqueStatuts.id,
        ancienStatut: historiqueStatuts.ancienStatut,
        nouveauStatut: historiqueStatuts.nouveauStatut,
        commentaire: historiqueStatuts.commentaire,
        createdAt: historiqueStatuts.createdAt,
      })
      .from(historiqueStatuts)
      .where(eq(historiqueStatuts.commandeId, cmd.id))
      .orderBy(desc(historiqueStatuts.createdAt));

    res.json({
      commande: {
        reference: cmd.reference,
        modeReception: cmd.modeReception,
        statutCommande: cmd.statutCommande,
        statutPaiement: cmd.statutPaiement,
        methodePaiement: cmd.methodePaiement,
        sousTotalCentimes: cmd.sousTotalCentimes,
        fraisLivraisonCentimes: cmd.fraisLivraisonCentimes,
        totalCentimes: cmd.totalCentimes,
        devise: cmd.devise,
        zoneNom: zone?.nom || '',
        zoneDelai: zone?.delaiEstime || '',
        expireReservationAt: cmd.expireReservationAt,
        reservationLiberee: cmd.reservationLiberee,
        createdAt: cmd.createdAt,
        updatedAt: cmd.updatedAt,
        clientNom: client?.nom || '',
        adresse,
        lignes,
        historique,
        instructionsPaiement: buildInstructionsPaiement(
          cmd.methodePaiement,
          cmd.reference,
          cmd.totalCentimes,
        ),
      },
    });
  } catch (err) {
    console.error('POST /api/suivi failed:', err);
    res.status(500).json({ error: 'Impossible de consulter cette commande pour le moment.' });
  }
});

// Customer cancellation before shipped / handed over (releases reserved stock atomically)
app.post('/api/suivi/annuler', async (req: Request, res: Response) => {
  const parsed = SuiviSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Référence et code de vérification obligatoires.' });
    return;
  }

  const reference = parsed.data.reference.toUpperCase();
  const code = parsed.data.codeVerification.toUpperCase();

  try {
    await db.transaction(async (tx) => {
      const [cmd] = await tx
        .select()
        .from(commandes)
        .where(eq(commandes.reference, reference))
        .for('update');

      if (!cmd || !safeEqualStrings(cmd.codeVerification.toUpperCase(), code)) {
        throw Object.assign(new Error('Référence ou code invalide.'), { status: 404 });
      }

      if (['expediee', 'livree', 'remise', 'annulee'].includes(cmd.statutCommande)) {
        throw Object.assign(
          new Error('Cette commande ne peut plus être annulée à ce stade.'),
          { status: 409 },
        );
      }

      if (!cmd.reservationLiberee) {
        const lignes = await tx
          .select()
          .from(lignesCommande)
          .where(eq(lignesCommande.commandeId, cmd.id));

        for (const ligne of lignes) {
          const [v] = await tx
            .select()
            .from(variantes)
            .where(eq(variantes.id, ligne.varianteId))
            .for('update');
          if (!v) continue;
          const nouvelleReserve = Math.max(0, v.stockReserve - ligne.quantite);
          await tx
            .update(variantes)
            .set({ stockReserve: nouvelleReserve })
            .where(eq(variantes.id, v.id));

          await tx.insert(mouvementsStock).values({
            varianteId: v.id,
            commandeId: cmd.id,
            type: 'liberation',
            quantite: ligne.quantite,
            stockPhysiqueAvant: v.stockPhysique,
            stockPhysiqueApres: v.stockPhysique,
            stockReserveAvant: v.stockReserve,
            stockReserveApres: nouvelleReserve,
            motif: `Annulation client (${cmd.reference})`,
          });
        }
      }

      await tx
        .update(commandes)
        .set({
          statutCommande: 'annulee',
          reservationLiberee: true,
          updatedAt: new Date(),
        })
        .where(eq(commandes.id, cmd.id));

      await tx.insert(historiqueStatuts).values({
        commandeId: cmd.id,
        ancienStatut: cmd.statutCommande,
        nouveauStatut: 'annulee',
        commentaire: 'Commande annulée par le client avant expédition / remise.',
      });
    });

    res.json({ ok: true });
  } catch (err: unknown) {
    const status =
      typeof err === 'object' && err !== null && 'status' in err && typeof err.status === 'number'
        ? err.status
        : 500;
    const message =
      status < 500 && err instanceof Error
        ? err.message
        : 'Impossible d’annuler cette commande.';
    if (status >= 500) console.error('POST /api/suivi/annuler failed:', err);
    res.status(status).json({ error: message });
  }
});

// ======================== AUTH ROUTE ========================

app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res: Response) => {
  res.json({ user: req.appUser });
});

// ======================== ADMIN ROUTES ========================

app.get(
  '/api/admin/stats',
  requireAuth,
  requireRole('proprietaire', 'administrateur', 'equipe'),
  async (_req: AuthRequest, res: Response) => {
    try {
      const allCmds = await db.select().from(commandes);
      const allVars = await db.select().from(variantes);

      const enAttentePaiement = allCmds.filter(
        (c) => c.statutPaiement === 'en_attente' && c.statutCommande !== 'annulee',
      ).length;
      const aPreparer = allCmds.filter((c) =>
        ['recue', 'confirmee', 'en_preparation'].includes(c.statutCommande),
      ).length;
      const caVerifieCentimes = allCmds
        .filter((c) => c.statutPaiement === 'verifie' && c.statutCommande !== 'annulee')
        .reduce((acc, c) => acc + c.totalCentimes, 0);
      const alertesStock = allVars.filter(
        (v) => v.actif && Math.max(0, v.stockPhysique - v.stockReserve) <= v.seuilAlerte,
      ).length;
      const totalReferences = allVars.filter((v) => v.actif).length;

      res.json({
        stats: {
          commandesTotal: allCmds.length,
          enAttentePaiement,
          aPreparer,
          caVerifieCentimes,
          alertesStock,
          totalReferences,
        },
      });
    } catch (err) {
      console.error('GET /api/admin/stats failed:', err);
      res.status(500).json({ error: 'Impossible de charger les indicateurs.' });
    }
  },
);

// Admin products (proprietaire, administrateur)
app.get(
  '/api/admin/produits',
  requireAuth,
  requireRole('proprietaire', 'administrateur', 'equipe'),
  async (_req: AuthRequest, res: Response) => {
    try {
      const all = await hydrateProduits(false);
      res.json({
        produits: all.map(({ nomNormalise: _n, ...rest }) => rest),
      });
    } catch (err) {
      console.error('GET /api/admin/produits failed:', err);
      res.status(500).json({ error: 'Impossible de charger les produits.' });
    }
  },
);

app.post(
  '/api/admin/produits',
  requireAuth,
  requireRole('proprietaire', 'administrateur'),
  async (req: AuthRequest, res: Response) => {
    const parsed = ProduitCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Champs produit invalides.' });
      return;
    }
    const input = parsed.data;
    if (input.imageUrl && !estUrlSure(input.imageUrl)) {
      res.status(400).json({ error: 'URL d’image non autorisée.' });
      return;
    }

    const baseSlug = (input.slug || normaliserTexte(input.nom))
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const slug = `${baseSlug}-${crypto.randomBytes(2).toString('hex')}`;

    try {
      const created = await db.transaction(async (tx) => {
        const [prod] = await tx
          .insert(produits)
          .values({
            slug,
            categorieId: input.categorieId,
            nom: input.nom,
            nomNormalise: normaliserTexte(`${input.nom} ${input.descriptionCourte} ${input.matiere}`),
            descriptionCourte: input.descriptionCourte,
            description: input.description,
            matiere: input.matiere,
            marque: input.marque,
            conseilsPresse: input.conseilsPresse,
            publie: input.publie,
            vedette: input.vedette,
          })
          .returning();

        if (input.imageUrl) {
          await tx.insert(images).values({
            produitId: prod.id,
            url: input.imageUrl,
            alt: input.imageAlt || input.nom,
            ordre: 0,
          });
        }

        if (input.varianteInitiale) {
          const vi = input.varianteInitiale;
          const [vRow] = await tx
            .insert(variantes)
            .values({
              produitId: prod.id,
              sku: vi.sku.toUpperCase(),
              nom: vi.nom,
              taille: vi.taille,
              couleur: vi.couleur,
              couleurHex: vi.couleurHex,
              prixUnitaireCentimes: vi.prixUnitaireCentimes,
              stockPhysique: vi.stockPhysique,
              stockReserve: 0,
              seuilAlerte: vi.seuilAlerte,
              actif: true,
            })
            .returning();

          if (vi.stockPhysique > 0) {
            await tx.insert(mouvementsStock).values({
              varianteId: vRow.id,
              utilisateurId: req.appUser!.id,
              type: 'entree',
              quantite: vi.stockPhysique,
              stockPhysiqueAvant: 0,
              stockPhysiqueApres: vi.stockPhysique,
              stockReserveAvant: 0,
              stockReserveApres: 0,
              motif: 'Création produit — stock initial',
            });
          }
        }
        return prod;
      });

      res.status(201).json({ produit: created });
    } catch (err) {
      console.error('POST /api/admin/produits failed:', err);
      res.status(400).json({ error: 'Impossible de créer le produit (SKU ou slug déjà utilisé ?).' });
    }
  },
);

app.patch(
  '/api/admin/produits/:id',
  requireAuth,
  requireRole('proprietaire', 'administrateur'),
  async (req: AuthRequest, res: Response) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Identifiant produit invalide.' });
      return;
    }
    const parsed = ProduitUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Données produit invalides.' });
      return;
    }
    const input = parsed.data;
    if (input.imageUrl && !estUrlSure(input.imageUrl)) {
      res.status(400).json({ error: 'URL d’image non autorisée.' });
      return;
    }

    try {
      const [existing] = await db.select().from(produits).where(eq(produits.id, id)).limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Produit introuvable.' });
        return;
      }

      const nom = input.nom ?? existing.nom;
      const descCourte = input.descriptionCourte ?? existing.descriptionCourte;
      const matiere = input.matiere ?? existing.matiere;

      const [updated] = await db
        .update(produits)
        .set({
          nom,
          nomNormalise: normaliserTexte(`${nom} ${descCourte} ${matiere}`),
          categorieId: input.categorieId ?? existing.categorieId,
          descriptionCourte: descCourte,
          description: input.description ?? existing.description,
          matiere,
          marque: input.marque ?? existing.marque,
          conseilsPresse: input.conseilsPresse ?? existing.conseilsPresse,
          publie: input.publie ?? existing.publie,
          vedette: input.vedette ?? existing.vedette,
          updatedAt: new Date(),
        })
        .where(eq(produits.id, id))
        .returning();

      if (input.imageUrl) {
        const imgs = await db.select().from(images).where(eq(images.produitId, id)).limit(1);
        if (imgs.length > 0) {
          await db
            .update(images)
            .set({ url: input.imageUrl, alt: input.imageAlt || nom })
            .where(eq(images.id, imgs[0].id));
        } else {
          await db.insert(images).values({
            produitId: id,
            url: input.imageUrl,
            alt: input.imageAlt || nom,
            ordre: 0,
          });
        }
      }

      res.json({ produit: updated });
    } catch (err) {
      console.error('PATCH /api/admin/produits/:id failed:', err);
      res.status(500).json({ error: 'Impossible de mettre à jour ce produit.' });
    }
  },
);

app.post(
  '/api/admin/variantes',
  requireAuth,
  requireRole('proprietaire', 'administrateur'),
  async (req: AuthRequest, res: Response) => {
    const parsed = VarianteCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Données de variante invalides.' });
      return;
    }
    const v = parsed.data;
    try {
      const created = await db.transaction(async (tx) => {
        const [row] = await tx
          .insert(variantes)
          .values({
            produitId: v.produitId,
            sku: v.sku.toUpperCase(),
            nom: v.nom,
            taille: v.taille,
            couleur: v.couleur,
            couleurHex: v.couleurHex,
            prixUnitaireCentimes: v.prixUnitaireCentimes,
            stockPhysique: v.stockPhysique,
            stockReserve: 0,
            seuilAlerte: v.seuilAlerte,
            actif: v.actif,
          })
          .returning();

        if (v.stockPhysique > 0) {
          await tx.insert(mouvementsStock).values({
            varianteId: row.id,
            utilisateurId: req.appUser!.id,
            type: 'entree',
            quantite: v.stockPhysique,
            stockPhysiqueAvant: 0,
            stockPhysiqueApres: v.stockPhysique,
            stockReserveAvant: 0,
            stockReserveApres: 0,
            motif: 'Création variante — stock initial',
          });
        }
        return row;
      });
      res.status(201).json({ variante: created });
    } catch (err) {
      console.error('POST /api/admin/variantes failed:', err);
      res.status(400).json({ error: 'Impossible de créer cette variante (SKU déjà existant ?).' });
    }
  },
);

app.patch(
  '/api/admin/variantes/:id',
  requireAuth,
  requireRole('proprietaire', 'administrateur'),
  async (req: AuthRequest, res: Response) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Identifiant variante invalide.' });
      return;
    }
    const parsed = VarianteUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Données de variante invalides.' });
      return;
    }
    try {
      const [updated] = await db
        .update(variantes)
        .set(parsed.data)
        .where(eq(variantes.id, id))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Variante introuvable.' });
        return;
      }
      res.json({ variante: updated });
    } catch (err) {
      console.error('PATCH /api/admin/variantes/:id failed:', err);
      res.status(500).json({ error: 'Impossible de modifier la variante.' });
    }
  },
);

app.post(
  '/api/admin/paliers',
  requireAuth,
  requireRole('proprietaire', 'administrateur'),
  async (req: AuthRequest, res: Response) => {
    const parsed = PalierCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Palier invalide.' });
      return;
    }
    const p = parsed.data;
    try {
      const [row] = await db
        .insert(paliersPrix)
        .values({
          varianteId: p.varianteId,
          quantiteMin: p.quantiteMin,
          prixUnitaireCentimes: p.prixUnitaireCentimes,
        })
        .onConflictDoUpdate({
          target: [paliersPrix.varianteId, paliersPrix.quantiteMin],
          set: { prixUnitaireCentimes: p.prixUnitaireCentimes },
        })
        .returning();
      res.status(201).json({ palier: row });
    } catch (err) {
      console.error('POST /api/admin/paliers failed:', err);
      res.status(500).json({ error: 'Impossible d’enregistrer le palier de gros.' });
    }
  },
);

app.delete(
  '/api/admin/paliers/:id',
  requireAuth,
  requireRole('proprietaire', 'administrateur'),
  async (req: AuthRequest, res: Response) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Identifiant palier invalide.' });
      return;
    }
    try {
      await db.delete(paliersPrix).where(eq(paliersPrix.id, id));
      res.json({ ok: true });
    } catch (err) {
      console.error('DELETE /api/admin/paliers/:id failed:', err);
      res.status(500).json({ error: 'Impossible de supprimer le palier.' });
    }
  },
);

// Admin stocks & journal (F11)
app.get(
  '/api/admin/stocks',
  requireAuth,
  requireRole('proprietaire', 'administrateur', 'equipe'),
  async (_req: AuthRequest, res: Response) => {
    try {
      const varRows = await db
        .select({
          id: variantes.id,
          produitId: variantes.produitId,
          produitNom: produits.nom,
          sku: variantes.sku,
          nom: variantes.nom,
          taille: variantes.taille,
          couleur: variantes.couleur,
          stockPhysique: variantes.stockPhysique,
          stockReserve: variantes.stockReserve,
          seuilAlerte: variantes.seuilAlerte,
          actif: variantes.actif,
        })
        .from(variantes)
        .innerJoin(produits, eq(variantes.produitId, produits.id))
        .orderBy(asc(produits.nom), asc(variantes.sku));

      const mvRows = await db
        .select({
          id: mouvementsStock.id,
          varianteId: mouvementsStock.varianteId,
          sku: variantes.sku,
          produitNom: produits.nom,
          varianteNom: variantes.nom,
          utilisateurEmail: utilisateurs.email,
          commandeReference: commandes.reference,
          type: mouvementsStock.type,
          quantite: mouvementsStock.quantite,
          stockPhysiqueAvant: mouvementsStock.stockPhysiqueAvant,
          stockPhysiqueApres: mouvementsStock.stockPhysiqueApres,
          stockReserveAvant: mouvementsStock.stockReserveAvant,
          stockReserveApres: mouvementsStock.stockReserveApres,
          motif: mouvementsStock.motif,
          createdAt: mouvementsStock.createdAt,
        })
        .from(mouvementsStock)
        .innerJoin(variantes, eq(mouvementsStock.varianteId, variantes.id))
        .innerJoin(produits, eq(variantes.produitId, produits.id))
        .leftJoin(utilisateurs, eq(mouvementsStock.utilisateurId, utilisateurs.id))
        .leftJoin(commandes, eq(mouvementsStock.commandeId, commandes.id))
        .orderBy(desc(mouvementsStock.createdAt))
        .limit(120);

      res.json({
        stocks: varRows.map((v) => ({
          ...v,
          stockDisponible: Math.max(0, v.stockPhysique - v.stockReserve),
        })),
        mouvements: mvRows,
      });
    } catch (err) {
      console.error('GET /api/admin/stocks failed:', err);
      res.status(500).json({ error: 'Impossible de charger les stocks.' });
    }
  },
);

app.post(
  '/api/admin/stocks/mouvement',
  requireAuth,
  requireRole('proprietaire', 'administrateur'),
  async (req: AuthRequest, res: Response) => {
    const parsed = MouvementSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Mouvement invalide (type, quantité et motif requis).' });
      return;
    }
    const input = parsed.data;

    try {
      const updatedVar = await db.transaction(async (tx) => {
        const [v] = await tx
          .select()
          .from(variantes)
          .where(eq(variantes.id, input.varianteId))
          .for('update');

        if (!v) {
          throw Object.assign(new Error('Variante introuvable.'), { status: 404 });
        }

        let nouveauPhysique = v.stockPhysique;
        if (input.type === 'entree') {
          if (input.quantite <= 0) {
            throw Object.assign(new Error('La quantité d’entrée doit être positive.'), {
              status: 400,
            });
          }
          nouveauPhysique = v.stockPhysique + input.quantite;
        } else if (input.type === 'sortie') {
          if (input.quantite <= 0) {
            throw Object.assign(new Error('La quantité de sortie doit être positive.'), {
              status: 400,
            });
          }
          nouveauPhysique = v.stockPhysique - input.quantite;
        } else {
          nouveauPhysique = input.quantite;
        }

        if (nouveauPhysique < v.stockReserve) {
          throw Object.assign(
            new Error(
              `Impossible : le stock physique (${nouveauPhysique}) ne peut pas être inférieur au stock déjà réservé (${v.stockReserve}).`,
            ),
            { status: 409 },
          );
        }
        if (nouveauPhysique < 0) {
          throw Object.assign(new Error('Le stock ne peut pas devenir négatif.'), { status: 409 });
        }

        const [saved] = await tx
          .update(variantes)
          .set({ stockPhysique: nouveauPhysique })
          .where(eq(variantes.id, v.id))
          .returning();

        await tx.insert(mouvementsStock).values({
          varianteId: v.id,
          utilisateurId: req.appUser!.id,
          type: input.type,
          quantite:
            input.type === 'correction'
              ? nouveauPhysique - v.stockPhysique
              : input.quantite,
          stockPhysiqueAvant: v.stockPhysique,
          stockPhysiqueApres: nouveauPhysique,
          stockReserveAvant: v.stockReserve,
          stockReserveApres: v.stockReserve,
          motif: input.motif,
        });

        return saved;
      });

      res.json({ variante: updatedVar });
    } catch (err: unknown) {
      const status =
        typeof err === 'object' && err !== null && 'status' in err && typeof err.status === 'number'
          ? err.status
          : 500;
      const message =
        status < 500 && err instanceof Error
          ? err.message
          : 'Impossible d’enregistrer le mouvement de stock.';
      if (status >= 500) console.error('POST /api/admin/stocks/mouvement failed:', err);
      res.status(status).json({ error: message });
    }
  },
);

// Admin orders
app.get(
  '/api/admin/commandes',
  requireAuth,
  requireRole('proprietaire', 'administrateur', 'equipe'),
  async (_req: AuthRequest, res: Response) => {
    try {
      const cmdRows = await db
        .select()
        .from(commandes)
        .orderBy(desc(commandes.createdAt))
        .limit(150);

      if (cmdRows.length === 0) {
        res.json({ commandes: [] });
        return;
      }

      const cmdIds = cmdRows.map((c) => c.id);
      const clientRows = await db.select().from(clients);
      const clientMap = new Map(clientRows.map((c) => [c.id, c]));
      const zoneRows = await db.select().from(zonesLivraison);
      const zoneMap = new Map(zoneRows.map((z) => [z.id, z]));
      const addrRows = await db.select().from(adresses);
      const addrMap = new Map(addrRows.map((a) => [a.id, a]));

      const lignesRows = await db
        .select()
        .from(lignesCommande)
        .where(inArray(lignesCommande.commandeId, cmdIds));
      const paimentsRows = await db
        .select()
        .from(paiements)
        .where(inArray(paiements.commandeId, cmdIds))
        .orderBy(desc(paiements.createdAt));
      const histRows = await db
        .select()
        .from(historiqueStatuts)
        .where(inArray(historiqueStatuts.commandeId, cmdIds))
        .orderBy(desc(historiqueStatuts.createdAt));

      const result = cmdRows.map((c) => {
        const cl = clientMap.get(c.clientId);
        const z = zoneMap.get(c.zoneId);
        const a = c.adresseId ? addrMap.get(c.adresseId) : null;
        return {
          id: c.id,
          reference: c.reference,
          modeReception: c.modeReception,
          statutCommande: c.statutCommande,
          statutPaiement: c.statutPaiement,
          methodePaiement: c.methodePaiement,
          sousTotalCentimes: c.sousTotalCentimes,
          fraisLivraisonCentimes: c.fraisLivraisonCentimes,
          totalCentimes: c.totalCentimes,
          devise: c.devise,
          notesClient: c.notesClient,
          expireReservationAt: c.expireReservationAt,
          reservationLiberee: c.reservationLiberee,
          createdAt: c.createdAt,
          updatedAt: c.updatedAt,
          client: cl
            ? { nom: cl.nom, email: cl.email, telephone: cl.telephone }
            : { nom: '—', email: '—', telephone: '—' },
          zone: z ? { id: z.id, nom: z.nom, code: z.code } : { id: c.zoneId, nom: '—', code: '—' },
          adresse: a
            ? {
                ligne1: a.ligne1,
                ligne2: a.ligne2,
                ville: a.ville,
                codePostal: a.codePostal,
                pays: a.pays,
              }
            : null,
          lignes: lignesRows.filter((l) => l.commandeId === c.id),
          paiements: paimentsRows.filter((p) => p.commandeId === c.id),
          historique: histRows.filter((h) => h.commandeId === c.id),
        };
      });

      res.json({ commandes: result });
    } catch (err) {
      console.error('GET /api/admin/commandes failed:', err);
      res.status(500).json({ error: 'Impossible de charger les commandes.' });
    }
  },
);

app.post(
  '/api/admin/commandes/liberer-expirees',
  requireAuth,
  requireRole('proprietaire', 'administrateur', 'equipe'),
  async (_req: AuthRequest, res: Response) => {
    try {
      const count = await libererReservationsExpirees();
      res.json({ liberees: count });
    } catch (err) {
      console.error('POST /api/admin/commandes/liberer-expirees failed:', err);
      res.status(500).json({ error: 'Impossible de libérer les réservations expirées.' });
    }
  },
);

app.patch(
  '/api/admin/commandes/:id/statut',
  requireAuth,
  requireRole('proprietaire', 'administrateur', 'equipe'),
  async (req: AuthRequest, res: Response) => {
    const id = Number(req.params['id']);
    const schema = z.object({
      nouveauStatut: z.string().trim().min(2).max(40),
      commentaire: z.string().trim().max(300).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
      res.status(400).json({ error: 'Statut ou identifiant invalide.' });
      return;
    }

    try {
      await db.transaction(async (tx) => {
        const [cmd] = await tx
          .select()
          .from(commandes)
          .where(eq(commandes.id, id))
          .for('update');

        if (!cmd) {
          throw Object.assign(new Error('Commande introuvable.'), { status: 404 });
        }

        const allowed =
          cmd.modeReception === 'retrait'
            ? [...STATUTS_RETRAIT, 'annulee']
            : [...STATUTS_LIVRAISON, 'annulee'];

        const target = parsed.data.nouveauStatut;
        if (!allowed.includes(target as never)) {
          throw Object.assign(
            new Error(`Statut non autorisé pour une commande en mode ${cmd.modeReception}.`),
            { status: 400 },
          );
        }

        if (cmd.statutCommande === 'annulee') {
          throw Object.assign(new Error('Une commande annulée ne peut plus changer de statut.'), {
            status: 409,
          });
        }

        // Prevent shipping / handover without verified payment (F10)
        if (['expediee', 'livree', 'remise'].includes(target) && cmd.statutPaiement !== 'verifie') {
          throw Object.assign(
            new Error(
              'Le paiement doit être vérifié manuellement avant d’expédier ou de remettre la commande.',
            ),
            { status: 409 },
          );
        }

        // If moving to expediee or remise, deduct both stockPhysique and stockReserve once
        if (
          ['expediee', 'remise'].includes(target) &&
          !cmd.reservationLiberee &&
          !['expediee', 'livree', 'remise'].includes(cmd.statutCommande)
        ) {
          const lignes = await tx
            .select()
            .from(lignesCommande)
            .where(eq(lignesCommande.commandeId, cmd.id));

          for (const ligne of lignes) {
            const [v] = await tx
              .select()
              .from(variantes)
              .where(eq(variantes.id, ligne.varianteId))
              .for('update');
            if (!v) continue;
            const nouveauPhysique = Math.max(0, v.stockPhysique - ligne.quantite);
            const nouvelleReserve = Math.max(0, v.stockReserve - ligne.quantite);
            await tx
              .update(variantes)
              .set({
                stockPhysique: nouveauPhysique,
                stockReserve: nouvelleReserve,
              })
              .where(eq(variantes.id, v.id));

            await tx.insert(mouvementsStock).values({
              varianteId: v.id,
              utilisateurId: req.appUser!.id,
              commandeId: cmd.id,
              type: 'expedition',
              quantite: ligne.quantite,
              stockPhysiqueAvant: v.stockPhysique,
              stockPhysiqueApres: nouveauPhysique,
              stockReserveAvant: v.stockReserve,
              stockReserveApres: nouvelleReserve,
              motif: `Sortie expédition/remise (${cmd.reference})`,
            });
          }
          await tx
            .update(commandes)
            .set({ reservationLiberee: true })
            .where(eq(commandes.id, cmd.id));
        }

        // If cancelling via status route, release reserved stock
        if (target === 'annulee') {
          if (['expediee', 'livree', 'remise'].includes(cmd.statutCommande)) {
            throw Object.assign(
              new Error('Impossible d’annuler une commande déjà expédiée ou remise.'),
              { status: 409 },
            );
          }
          if (!cmd.reservationLiberee) {
            const lignes = await tx
              .select()
              .from(lignesCommande)
              .where(eq(lignesCommande.commandeId, cmd.id));
            for (const ligne of lignes) {
              const [v] = await tx
                .select()
                .from(variantes)
                .where(eq(variantes.id, ligne.varianteId))
                .for('update');
              if (!v) continue;
              const nouvelleReserve = Math.max(0, v.stockReserve - ligne.quantite);
              await tx
                .update(variantes)
                .set({ stockReserve: nouvelleReserve })
                .where(eq(variantes.id, v.id));
              await tx.insert(mouvementsStock).values({
                varianteId: v.id,
                utilisateurId: req.appUser!.id,
                commandeId: cmd.id,
                type: 'liberation',
                quantite: ligne.quantite,
                stockPhysiqueAvant: v.stockPhysique,
                stockPhysiqueApres: v.stockPhysique,
                stockReserveAvant: v.stockReserve,
                stockReserveApres: nouvelleReserve,
                motif: `Annulation admin (${cmd.reference})`,
              });
            }
          }
        }

        await tx
          .update(commandes)
          .set({
            statutCommande: target,
            reservationLiberee: target === 'annulee' ? true : cmd.reservationLiberee,
            updatedAt: new Date(),
          })
          .where(eq(commandes.id, cmd.id));

        await tx.insert(historiqueStatuts).values({
          commandeId: cmd.id,
          utilisateurId: req.appUser!.id,
          ancienStatut: cmd.statutCommande,
          nouveauStatut: target,
          commentaire: parsed.data.commentaire || `Statut mis à jour par ${req.appUser!.email}.`,
        });
      });

      res.json({ ok: true });
    } catch (err: unknown) {
      const status =
        typeof err === 'object' && err !== null && 'status' in err && typeof err.status === 'number'
          ? err.status
          : 500;
      const message =
        status < 500 && err instanceof Error
          ? err.message
          : 'Impossible de mettre à jour le statut.';
      if (status >= 500) console.error('PATCH /api/admin/commandes/:id/statut failed:', err);
      res.status(status).json({ error: message });
    }
  },
);

app.post(
  '/api/admin/commandes/:id/paiement',
  requireAuth,
  requireRole('proprietaire', 'administrateur', 'equipe'),
  async (req: AuthRequest, res: Response) => {
    const id = Number(req.params['id']);
    const schema = z.object({
      statut: z.enum(['verifie', 'rembourse']),
      referenceExterne: z.string().trim().max(120).optional().default(''),
      note: z.string().trim().max(300).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
      res.status(400).json({ error: 'Paramètres de paiement invalides.' });
      return;
    }

    try {
      await db.transaction(async (tx) => {
        const [cmd] = await tx
          .select()
          .from(commandes)
          .where(eq(commandes.id, id))
          .for('update');
        if (!cmd) {
          throw Object.assign(new Error('Commande introuvable.'), { status: 404 });
        }

        await tx
          .update(commandes)
          .set({
            statutPaiement: parsed.data.statut,
            statutCommande:
              parsed.data.statut === 'verifie' && cmd.statutCommande === 'recue'
                ? 'confirmee'
                : cmd.statutCommande,
            updatedAt: new Date(),
          })
          .where(eq(commandes.id, cmd.id));

        const existingPayments = await tx
          .select()
          .from(paiements)
          .where(eq(paiements.commandeId, cmd.id))
          .orderBy(desc(paiements.createdAt))
          .limit(1);

        if (existingPayments.length > 0) {
          await tx
            .update(paiements)
            .set({
              statut: parsed.data.statut,
              referenceExterne: parsed.data.referenceExterne || existingPayments[0].referenceExterne,
              note: parsed.data.note || existingPayments[0].note,
              verifieParId: req.appUser!.id,
              verifieAt: new Date(),
            })
            .where(eq(paiements.id, existingPayments[0].id));
        } else {
          await tx.insert(paiements).values({
            commandeId: cmd.id,
            methode: cmd.methodePaiement,
            referenceExterne: parsed.data.referenceExterne,
            montantCentimes: cmd.totalCentimes,
            statut: parsed.data.statut,
            note: parsed.data.note,
            verifieParId: req.appUser!.id,
            verifieAt: new Date(),
          });
        }

        await tx.insert(historiqueStatuts).values({
          commandeId: cmd.id,
          utilisateurId: req.appUser!.id,
          ancienStatut: cmd.statutCommande,
          nouveauStatut:
            parsed.data.statut === 'verifie' && cmd.statutCommande === 'recue'
              ? 'confirmee'
              : cmd.statutCommande,
          commentaire:
            parsed.data.statut === 'verifie'
              ? `Paiement vérifié manuellement (${parsed.data.referenceExterne || 'sans réf. externe'}).`
              : `Paiement marqué remboursé (${parsed.data.note || 'sans note'}).`,
        });
      });

      res.json({ ok: true });
    } catch (err: unknown) {
      const status =
        typeof err === 'object' && err !== null && 'status' in err && typeof err.status === 'number'
          ? err.status
          : 500;
      const message =
        status < 500 && err instanceof Error
          ? err.message
          : 'Impossible d’enregistrer le paiement.';
      if (status >= 500) console.error('POST /api/admin/commandes/:id/paiement failed:', err);
      res.status(status).json({ error: message });
    }
  },
);

// Admin zones de livraison
app.get(
  '/api/admin/zones',
  requireAuth,
  requireRole('proprietaire', 'administrateur', 'equipe'),
  async (_req: AuthRequest, res: Response) => {
    try {
      const rows = await db
        .select()
        .from(zonesLivraison)
        .orderBy(asc(zonesLivraison.ordre), asc(zonesLivraison.id));
      res.json({ zones: rows });
    } catch (err) {
      console.error('GET /api/admin/zones failed:', err);
      res.status(500).json({ error: 'Impossible de charger les zones.' });
    }
  },
);

app.post(
  '/api/admin/zones',
  requireAuth,
  requireRole('proprietaire', 'administrateur'),
  async (req: AuthRequest, res: Response) => {
    const parsed = ZoneCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Zone invalide.' });
      return;
    }
    try {
      const [row] = await db
        .insert(zonesLivraison)
        .values({
          code: parsed.data.code.toUpperCase().replace(/[^A-Z0-9_]/g, '_'),
          nom: parsed.data.nom,
          delaiEstime: parsed.data.delaiEstime,
          fraisCentimes: parsed.data.fraisCentimes,
          gratuitDesCentimes: parsed.data.gratuitDesCentimes ?? null,
          estRetrait: parsed.data.estRetrait,
          actif: parsed.data.actif,
          ordre: 10,
        })
        .returning();
      res.status(201).json({ zone: row });
    } catch (err) {
      console.error('POST /api/admin/zones failed:', err);
      res.status(400).json({ error: 'Impossible de créer cette zone (code déjà utilisé ?).' });
    }
  },
);

app.patch(
  '/api/admin/zones/:id',
  requireAuth,
  requireRole('proprietaire', 'administrateur'),
  async (req: AuthRequest, res: Response) => {
    const id = Number(req.params['id']);
    const parsed = ZoneUpdateSchema.safeParse(req.body);
    if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
      res.status(400).json({ error: 'Données de zone invalides.' });
      return;
    }
    try {
      const [row] = await db
        .update(zonesLivraison)
        .set(parsed.data)
        .where(eq(zonesLivraison.id, id))
        .returning();
      if (!row) {
        res.status(404).json({ error: 'Zone introuvable.' });
        return;
      }
      res.json({ zone: row });
    } catch (err) {
      console.error('PATCH /api/admin/zones/:id failed:', err);
      res.status(500).json({ error: 'Impossible de modifier la zone.' });
    }
  },
);

// Admin editable info pages (F14)
app.patch(
  '/api/admin/pages/:slug',
  requireAuth,
  requireRole('proprietaire', 'administrateur'),
  async (req: AuthRequest, res: Response) => {
    const slug = String(req.params['slug'] || '').trim();
    const schema = z.object({
      titre: z.string().trim().min(2).max(160),
      contenu: z.string().trim().min(5).max(15000),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Titre et contenu valides requis.' });
      return;
    }
    try {
      const [updated] = await db
        .update(pages)
        .set({
          titre: parsed.data.titre,
          contenu: parsed.data.contenu,
          updatedAt: new Date(),
          updatedById: req.appUser!.id,
        })
        .where(eq(pages.slug, slug))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Page introuvable.' });
        return;
      }
      res.json({ page: updated });
    } catch (err) {
      console.error('PATCH /api/admin/pages/:slug failed:', err);
      res.status(500).json({ error: 'Impossible d’enregistrer cette page.' });
    }
  },
);

// Admin team & roles (F13 — proprietaire only)
app.get(
  '/api/admin/equipe',
  requireAuth,
  requireRole('proprietaire'),
  async (_req: AuthRequest, res: Response) => {
    try {
      const rows = await db
        .select({
          id: utilisateurs.id,
          uid: utilisateurs.uid,
          email: utilisateurs.email,
          nom: utilisateurs.nom,
          role: utilisateurs.role,
          actif: utilisateurs.actif,
          createdAt: utilisateurs.createdAt,
        })
        .from(utilisateurs)
        .orderBy(asc(utilisateurs.createdAt));
      res.json({ membres: rows });
    } catch (err) {
      console.error('GET /api/admin/equipe failed:', err);
      res.status(500).json({ error: 'Impossible de charger l’équipe.' });
    }
  },
);

app.patch(
  '/api/admin/equipe/:id',
  requireAuth,
  requireRole('proprietaire'),
  async (req: AuthRequest, res: Response) => {
    const id = Number(req.params['id']);
    const schema = z.object({
      role: z.enum(['proprietaire', 'administrateur', 'equipe', 'lecteur']).optional(),
      actif: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
      res.status(400).json({ error: 'Paramètres membre invalides.' });
      return;
    }
    if (id === req.appUser!.id && parsed.data.role && (parsed.data.role as Role) !== 'proprietaire') {
      res.status(400).json({ error: 'Vous ne pouvez pas retirer votre propre rôle propriétaire.' });
      return;
    }
    try {
      const [updated] = await db
        .update(utilisateurs)
        .set(parsed.data)
        .where(eq(utilisateurs.id, id))
        .returning({
          id: utilisateurs.id,
          uid: utilisateurs.uid,
          email: utilisateurs.email,
          nom: utilisateurs.nom,
          role: utilisateurs.role,
          actif: utilisateurs.actif,
          createdAt: utilisateurs.createdAt,
        });
      if (!updated) {
        res.status(404).json({ error: 'Membre introuvable.' });
        return;
      }
      res.json({ membre: updated });
    } catch (err) {
      console.error('PATCH /api/admin/equipe/:id failed:', err);
      res.status(500).json({ error: 'Impossible de modifier ce membre.' });
    }
  },
);

// Scheduled expiry check every 15 minutes (safe, non-blocking, no startup probe)
const expiryTimer = setInterval(() => {
  libererReservationsExpirees().catch((err) => {
    console.error('Scheduled reservation expiry failed:', err);
  });
}, 15 * 60 * 1000);
expiryTimer.unref();

// ======================== VITE / STATIC FRONTEND ========================
async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req: Request, res: Response, next: NextFunction) => {
      if (req.path.startsWith('/api')) {
        next();
        return;
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // Fallback JSON 404 for unknown API routes
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Ressource API introuvable.' });
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Tendo Multiservices server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
