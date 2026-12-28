import { useCallback, useEffect, useState } from 'react';
import { Menu, MessageCircle, ShoppingBag, X } from 'lucide-react';
import type {
  CartItem,
  CategorieDTO,
  PageInfoDTO,
  ProduitDTO,
  VarianteDTO,
  ZoneLivraisonDTO,
} from './shared/types.ts';
import { lienWhatsApp } from './shared/format.ts';
import { CatalogSection } from './components/CatalogSection.tsx';
import { ProductDetailView } from './components/ProductDetailView.tsx';
import { CartDrawer } from './components/CartDrawer.tsx';
import { CheckoutView } from './components/CheckoutView.tsx';
import { TrackingView } from './components/TrackingView.tsx';
import { InfoPagesView } from './components/InfoPagesView.tsx';
import { WholesaleView } from './components/WholesaleView.tsx';
import { AdminView } from './components/AdminView.tsx';
import { BrandLogo } from './components/BrandLogo.tsx';

type ViewMode =
  | 'accueil'
  | 'produit'
  | 'tarifs'
  | 'commande'
  | 'suivi'
  | 'infos'
  | 'admin';

const HERO_IMAGE = '/src/assets/images/hero_tendo_pro_studio_1798392080924.jpg';
const CART_STORAGE_KEY = 'tendo_panier_v2_htg';

const SHOWCASE_EXAMPLES = [
  {
    id: 'tumbler-haiti',
    titre: 'Tumbler isotherme — Drapeau d’Haïti',
    sousTitre: 'Rendu panoramique sur inox 20 oz avec paille',
    image: '/src/assets/images/sublimation_tumbler_haiti_1798476327365.jpg',
    alt: 'Tumbler isotherme inox personnalisé par sublimation avec le drapeau d’Haïti',
    slug: 'gourde-isotherme-inox-sublimation-600ml',
  },
  {
    id: 'mug-haiti',
    titre: 'Mug céramique — Vagues bleu, rouge & or',
    sousTitre: 'Impression brillante haute définition sur 11 oz',
    image: '/src/assets/images/sublimation_mug_personnalise_1798476327618.jpg',
    alt: 'Mug céramique blanc personnalisé par sublimation motif vagues Haïti bleu, rouge et or',
    slug: 'mug-ceramique-blanc-aaa-11oz',
  },
  {
    id: 'tshirt-haiti',
    titre: 'T-shirt polyester — Drapeau d’Haïti',
    sousTitre: 'Transfert net et durable sur textile 160 g',
    image: '/src/assets/images/sublimation_tshirt_personnalise_1798476328392.jpg',
    alt: 'T-shirt polyester blanc personnalisé avec le drapeau d’Haïti',
    slug: 't-shirt-polyester-sublimation-160g',
  },
  {
    id: 'collection-haiti',
    titre: 'Coffret complet personnalisé Haïti',
    sousTitre: 'Tumbler, mug, sous-verre alu & tote bag assortis',
    image: '/src/assets/images/sublimation_collection_haiti_1798476328882.jpg',
    alt: 'Collection d’objets sublimés personnalisés Haïti : tumbler, mug, sous-verre et sac tote bag',
    slug: 'tote-bag-polyester-canvas-300g',
  },
];

function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `tendo-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export default function App() {
  const [view, setView] = useState<ViewMode>('accueil');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Public catalog data
  const [categories, setCategories] = useState<CategorieDTO[]>([]);
  const [produits, setProduits] = useState<ProduitDTO[]>([]);
  const [allProduitsWholesale, setAllProduitsWholesale] = useState<ProduitDTO[]>([]);
  const [facets, setFacets] = useState<{ tailles: string[]; couleurs: string[] }>({
    tailles: [],
    couleurs: [],
  });
  const [pagination, setPagination] = useState({ page: 1, limit: 24, total: 0, totalPages: 1 });
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [zones, setZones] = useState<ZoneLivraisonDTO[]>([]);
  const [pages, setPages] = useState<PageInfoDTO[]>([]);
  const [infoSlug, setInfoSlug] = useState('a-propos');

  // Filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategorie, setSelectedCategorie] = useState('');
  const [selectedTaille, setSelectedTaille] = useState('');
  const [selectedCouleur, setSelectedCouleur] = useState('');
  const [prixMaxEuros, setPrixMaxEuros] = useState('');
  const [disponibleOnly, setDisponibleOnly] = useState(false);
  const [sortBy, setSortBy] = useState('vedette');
  const [pageNum, setPageNum] = useState(1);

  // Product detail
  const [activeProduct, setActiveProduct] = useState<ProduitDTO | null>(null);

  // Cart (persisted on device for flaky connections — §6)
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutKey, setCheckoutKey] = useState<string>(() => createIdempotencyKey());

  // Tracking handoff
  const [trackingPrefill, setTrackingPrefill] = useState<{ ref: string; code: string }>({
    ref: '',
    code: '',
  });

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage quota errors
    }
  }, [cart]);

  const loadReferenceData = useCallback(async (attempt = 0) => {
    try {
      const [catRes, zoneRes, pageRes, allRes] = await Promise.all([
        fetch('/api/categories'),
        fetch('/api/zones-livraison'),
        fetch('/api/pages'),
        fetch('/api/produits?limit=48'),
      ]);
      const anyFailed = !catRes.ok || !zoneRes.ok || !pageRes.ok || !allRes.ok;
      if (catRes.ok && (catRes.headers.get('content-type') || '').includes('application/json')) {
        const d = await catRes.json();
        setCategories(d.categories || []);
      }
      if (zoneRes.ok && (zoneRes.headers.get('content-type') || '').includes('application/json')) {
        const d = await zoneRes.json();
        setZones(d.zones || []);
      }
      if (pageRes.ok && (pageRes.headers.get('content-type') || '').includes('application/json')) {
        const d = await pageRes.json();
        setPages(d.pages || []);
      }
      if (allRes.ok && (allRes.headers.get('content-type') || '').includes('application/json')) {
        const d = await allRes.json();
        setAllProduitsWholesale(d.produits || []);
      }
      if (anyFailed && attempt < 2) {
        setTimeout(() => loadReferenceData(attempt + 1), 900 * (attempt + 1));
      }
    } catch (err) {
      if (attempt < 2) {
        setTimeout(() => loadReferenceData(attempt + 1), 900 * (attempt + 1));
      } else {
        console.error('Failed to load reference data:', err);
      }
    }
  }, []);

  const loadProduits = useCallback(async (attempt = 0) => {
    setLoadingCatalog(true);
    setCatalogError(null);
    try {
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      if (selectedCategorie) params.set('categorie', selectedCategorie);
      if (selectedTaille) params.set('taille', selectedTaille);
      if (selectedCouleur) params.set('couleur', selectedCouleur);
      if (prixMaxEuros && Number(prixMaxEuros) > 0) {
        params.set('prixMax', String(Math.round(Number(prixMaxEuros) * 100)));
      }
      if (disponibleOnly) params.set('disponible', 'true');
      params.set('sort', sortBy);
      params.set('page', String(pageNum));
      params.set('limit', '24');

      const res = await fetch(`/api/produits?${params.toString()}`);
      const isJson = (res.headers.get('content-type') || '').includes('application/json');
      if (!isJson) {
        throw new Error('Réponse serveur invalide');
      }
      const data = await res.json();
      if (!res.ok) {
        if (res.status >= 500 && attempt < 2) {
          setTimeout(() => loadProduits(attempt + 1), 900 * (attempt + 1));
          return;
        }
        setCatalogError(data?.error || 'Impossible de charger le catalogue.');
        setLoadingCatalog(false);
        return;
      }
      setProduits(data.produits || []);
      setPagination(data.pagination || { page: 1, limit: 24, total: 0, totalPages: 1 });
      if (data.facets) setFacets(data.facets);
      setLoadingCatalog(false);
    } catch {
      if (attempt < 2) {
        setTimeout(() => loadProduits(attempt + 1), 900 * (attempt + 1));
        return;
      }
      setCatalogError('Impossible de joindre le serveur. Vérifiez votre connexion.');
      setLoadingCatalog(false);
    }
  }, [
    searchQuery,
    selectedCategorie,
    selectedTaille,
    selectedCouleur,
    prixMaxEuros,
    disponibleOnly,
    sortBy,
    pageNum,
  ]);

  useEffect(() => {
    loadReferenceData();
  }, [loadReferenceData]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadProduits();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadProduits]);

  const navigate = (next: ViewMode) => {
    setView(next);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openProduct = async (slug: string) => {
    const local = [...produits, ...allProduitsWholesale].find((p) => p.slug === slug);
    if (local) {
      setActiveProduct(local);
      navigate('produit');
    }
    try {
      const res = await fetch(`/api/produits/${encodeURIComponent(slug)}`);
      if (res.ok) {
        const d = await res.json();
        setActiveProduct(d.produit);
        navigate('produit');
      }
    } catch {
      // fallback to local item already opened
    }
  };

  const addToCart = (produit: ProduitDTO, variante: VarianteDTO, quantite: number) => {
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.varianteId === variante.id);
      if (idx >= 0) {
        const copy = [...prev];
        const nextQty = Math.min(variante.stockDisponible, copy[idx].quantite + quantite);
        copy[idx] = {
          ...copy[idx],
          quantite: Math.max(1, nextQty),
          stockDisponible: variante.stockDisponible,
          prixUnitaireCentimes: variante.prixUnitaireCentimes,
          paliers: variante.paliers.map((t) => ({
            quantiteMin: t.quantiteMin,
            prixUnitaireCentimes: t.prixUnitaireCentimes,
          })),
        };
        return copy;
      }
      return [
        ...prev,
        {
          varianteId: variante.id,
          produitId: produit.id,
          produitSlug: produit.slug,
          produitNom: produit.nom,
          varianteNom: variante.nom,
          sku: variante.sku,
          couleur: variante.couleur,
          taille: variante.taille,
          imageUrl: produit.images[0]?.url || '',
          quantite: Math.min(Math.max(1, quantite), Math.max(1, variante.stockDisponible)),
          prixUnitaireCentimes: variante.prixUnitaireCentimes,
          paliers: variante.paliers.map((t) => ({
            quantiteMin: t.quantiteMin,
            prixUnitaireCentimes: t.prixUnitaireCentimes,
          })),
          stockDisponible: variante.stockDisponible,
        },
      ];
    });
    setCartOpen(true);
  };

  const updateCartQty = (varianteId: number, quantite: number) => {
    setCart((prev) =>
      prev.map((i) =>
        i.varianteId === varianteId
          ? { ...i, quantite: Math.max(1, Math.min(quantite, Math.max(1, i.stockDisponible))) }
          : i,
      ),
    );
  };

  const removeFromCart = (varianteId: number) => {
    setCart((prev) => prev.filter((i) => i.varianteId !== varianteId));
  };

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedCategorie('');
    setSelectedTaille('');
    setSelectedCouleur('');
    setPrixMaxEuros('');
    setDisponibleOnly(false);
    setSortBy('vedette');
    setPageNum(1);
  };

  const totalItems = cart.reduce((acc, i) => acc + i.quantite, 0);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--color-canvas)] text-[var(--color-ink)]">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-40 h-16 border-b border-white/10 bg-[var(--color-ink)] text-white">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          {/* Zone 1: Brand logo lockup */}
          <button
            type="button"
            onClick={() => navigate('accueil')}
            aria-label="Accueil TENDO MULTI-SERVICES"
            className="whitespace-nowrap shrink-0 focus-visible:outline-[var(--color-yellow)] rounded-md"
          >
            <BrandLogo variant="header" />
          </button>

          {/* Zone 2: 5 concise single-line links */}
          <nav aria-label="Navigation principale" className="hidden md:flex items-center gap-7 text-sm font-medium text-blue-100">
            <button
              type="button"
              onClick={() => {
                navigate('accueil');
                setTimeout(() => {
                  document.getElementById('catalogue')?.scrollIntoView({ behavior: 'smooth' });
                }, 60);
              }}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${
                view === 'accueil' || view === 'produit' ? 'text-white underline underline-offset-8 decoration-[var(--color-yellow)] decoration-2' : ''
              }`}
            >
              Catalogue
            </button>
            <button
              type="button"
              onClick={() => navigate('tarifs')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${
                view === 'tarifs' ? 'text-white underline underline-offset-8 decoration-[var(--color-yellow)] decoration-2' : ''
              }`}
            >
              Tarifs gros
            </button>
            <button
              type="button"
              onClick={() => navigate('suivi')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${
                view === 'suivi' ? 'text-white underline underline-offset-8 decoration-[var(--color-yellow)] decoration-2' : ''
              }`}
            >
              Suivi
            </button>
            <button
              type="button"
              onClick={() => {
                setInfoSlug('a-propos');
                navigate('infos');
              }}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${
                view === 'infos' ? 'text-white underline underline-offset-8 decoration-[var(--color-yellow)] decoration-2' : ''
              }`}
            >
              Informations
            </button>
            <button
              type="button"
              onClick={() => navigate('admin')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${
                view === 'admin' ? 'text-white underline underline-offset-8 decoration-[var(--color-yellow)] decoration-2' : ''
              }`}
            >
              Administration
            </button>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-md bg-[var(--color-yellow)] text-[var(--color-ink)] hover:bg-[var(--color-yellow-hover)] transition-colors whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-4 h-4" />
              <span className="tabular-nums">Panier ({totalItems})</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Ouvrir le menu"
              className="md:hidden w-10 h-10 flex items-center justify-center rounded-md border border-white/25 text-white"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile dropdown */}
        {mobileMenuOpen && (
          <nav
            aria-label="Navigation mobile"
            className="md:hidden border-b border-[var(--color-line)] bg-[var(--color-ink)] px-4 py-3 space-y-1 shadow-md"
          >
            {[
              { label: 'Catalogue', action: () => navigate('accueil') },
              { label: 'Tarifs gros', action: () => navigate('tarifs') },
              { label: 'Suivi de commande', action: () => navigate('suivi') },
              { label: 'Informations', action: () => navigate('infos') },
              { label: 'Administration', action: () => navigate('admin') },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={item.action}
                className="block w-full text-left px-3 py-2.5 text-sm font-medium text-white hover:bg-white/10 rounded-md"
              >
                {item.label}
              </button>
            ))}
          </nav>
        )}
      </header>

      <main className="flex-1">
        {view === 'accueil' && (
          <>
            {/* Section 1: Split Hero */}
            <section className="bg-[var(--color-surface)] border-b border-[var(--color-line)]">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-12 lg:pt-14 lg:pb-16">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
                  <div className="lg:col-span-5 flex flex-col justify-center space-y-6">
                    <p className="text-xs font-semibold text-[var(--color-accent)]">
                      Détail & gros · Supports vierges de sublimation
                    </p>
                    <h1 className="text-[clamp(2.2rem,4vw,3.4rem)] font-bold tracking-tight leading-[1.08] text-[var(--color-ink)]">
                      Fournitures prêtes à sublimer, au détail comme en carton.
                    </h1>
                    <p className="text-base text-[var(--color-ink-muted)] leading-relaxed max-w-[46ch]">
                      Mugs céramique AAA, textiles polyester, encres haute densité CMJN et papiers
                      transfert. Tarifs dégressifs calculés automatiquement par variante et stock
                      réservé 24 heures dès validation.
                    </p>
                    <div className="flex flex-wrap items-center gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() =>
                          document.getElementById('catalogue')?.scrollIntoView({ behavior: 'smooth' })
                        }
                        className="px-6 py-3 rounded-md bg-[var(--color-yellow)] text-[var(--color-ink)] text-sm font-semibold hover:bg-[var(--color-yellow-hover)] transition-colors whitespace-nowrap"
                      >
                        Parcourir le catalogue
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate('tarifs')}
                        className="px-6 py-3 rounded-md border border-[var(--color-ink)] bg-[var(--color-surface)] text-[var(--color-ink)] text-sm font-semibold hover:bg-[var(--color-accent-soft)] transition-colors whitespace-nowrap"
                      >
                        Voir les paliers gros
                      </button>
                    </div>
                  </div>

                  <div className="lg:col-span-7">
                    <div className="h-full min-h-[280px] lg:min-h-[430px] rounded-xl overflow-hidden border border-[var(--color-line)] bg-[var(--color-surface-muted)]">
                      <img
                        src={HERO_IMAGE}
                        alt="Showroom professionnel Tendo Multiservices : mugs céramique blancs, t-shirts bleu et jaune, polo à col blanc, gourde, papier transfert et encres CMJN"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-center"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Section 2: Full interactive catalogue */}
            <CatalogSection
              produits={produits}
              categories={categories}
              facets={facets}
              pagination={pagination}
              loading={loadingCatalog}
              error={catalogError}
              searchQuery={searchQuery}
              selectedCategorie={selectedCategorie}
              selectedTaille={selectedTaille}
              selectedCouleur={selectedCouleur}
              prixMaxEuros={prixMaxEuros}
              disponibleOnly={disponibleOnly}
              sortBy={sortBy}
              onSearchChange={(val) => {
                setSearchQuery(val);
                setPageNum(1);
              }}
              onCategorieChange={(slug) => {
                setSelectedCategorie(slug);
                setPageNum(1);
              }}
              onTailleChange={(val) => {
                setSelectedTaille(val);
                setPageNum(1);
              }}
              onCouleurChange={(val) => {
                setSelectedCouleur(val);
                setPageNum(1);
              }}
              onPrixMaxChange={(val) => {
                setPrixMaxEuros(val);
                setPageNum(1);
              }}
              onDisponibleChange={(val) => {
                setDisponibleOnly(val);
                setPageNum(1);
              }}
              onSortChange={setSortBy}
              onPageChange={setPageNum}
              onResetFilters={resetFilters}
              onRetry={() => {
                loadReferenceData();
                loadProduits();
              }}
              onOpenProduct={openProduct}
              onQuickAdd={(prod) => {
                if (prod.variantes[0]) addToCart(prod, prod.variantes[0], 1);
              }}
            />

            {/* Section 3: Personalized sublimation showcase (Haiti flag tumbler & objects) */}
            <section className="border-t border-[var(--color-line)] bg-[var(--color-surface)]">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-16">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-9">
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-[var(--color-accent)]">
                      Exemples de personnalisation
                    </p>
                    <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--color-ink)]">
                      Rendu sublimation · Collection Haïti
                    </h2>
                    <p className="text-sm text-[var(--color-ink-muted)] max-w-2xl">
                      Découvrez le résultat obtenu sur nos supports vierges : tumbler inox, mug
                      céramique, t-shirt polyester, sous-verre aluminium et tote bag.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                  {SHOWCASE_EXAMPLES.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => openProduct(item.slug)}
                      className="group text-left flex flex-col h-full rounded-lg overflow-hidden border border-[var(--color-line)] bg-[var(--color-canvas)] hover:border-[var(--color-accent)] transition-colors focus-visible:outline-2"
                    >
                      <div className="aspect-[4/3] w-full overflow-hidden bg-[var(--color-surface-muted)]">
                        <img
                          src={item.image}
                          alt={item.alt}
                          referrerPolicy="no-referrer"
                          loading="lazy"
                          className="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      </div>
                      <div className="p-4 flex flex-col flex-1">
                        <h3 className="text-sm font-semibold text-[var(--color-ink)] leading-snug group-hover:text-[var(--color-accent)] transition-colors">
                          {item.titre}
                        </h3>
                        <p className="text-xs text-[var(--color-ink-muted)] mt-1">
                          {item.sousTitre}
                        </p>
                        <span className="mt-auto pt-3 text-xs font-semibold text-[var(--color-accent)]">
                          Voir le support vierge →
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Section 4: Concise operational guarantees */}
            <section className="border-t border-[var(--color-line)] bg-[var(--color-surface-muted)]">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-16 grid grid-cols-1 md:grid-cols-3 gap-10">
                <div className="space-y-2">
                  <p className="text-xs font-mono font-semibold text-[var(--color-accent)]">01</p>
                  <h2 className="text-lg font-semibold text-[var(--color-ink)]">
                    Prix dégressifs automatiques
                  </h2>
                  <p className="text-sm text-[var(--color-ink-muted)] leading-relaxed">
                    Chaque variante dispose de ses propres paliers de gros. Le montant exact est
                    recalculé côté serveur avant validation de votre commande.
                  </p>
                </div>
                <div className="space-y-2">
                  <p className="text-xs font-mono font-semibold text-[var(--color-accent)]">02</p>
                  <h2 className="text-lg font-semibold text-[var(--color-ink)]">
                    Stock réservé 24 heures
                  </h2>
                  <p className="text-sm text-[var(--color-ink-muted)] leading-relaxed">
                    Une transaction atomique verrouille les quantités disponibles : deux clients ne
                    peuvent jamais commander le même dernier article.
                  </p>
                </div>
                <div className="space-y-2">
                  <p className="text-xs font-mono font-semibold text-[var(--color-accent)]">03</p>
                  <h2 className="text-lg font-semibold text-[var(--color-ink)]">
                    Paiement vérifié & suivi
                  </h2>
                  <p className="text-sm text-[var(--color-ink-muted)] leading-relaxed">
                    Aucune donnée de carte bancaire stockée. Réglez par virement, Mobile Money ou au
                    retrait et suivez chaque étape avec votre référence unique.
                  </p>
                </div>
              </div>
            </section>
          </>
        )}

        {view === 'produit' && activeProduct && (
          <ProductDetailView
            produit={activeProduct}
            onBack={() => navigate('accueil')}
            onAddToCart={addToCart}
          />
        )}

        {view === 'tarifs' && (
          <WholesaleView produits={allProduitsWholesale} onOpenProduct={openProduct} />
        )}

        {view === 'commande' && (
          <CheckoutView
            items={cart}
            zones={zones}
            idempotencyKey={checkoutKey}
            onBack={() => navigate('accueil')}
            onOrderSuccess={() => {
              setCart([]);
              setCheckoutKey(createIdempotencyKey());
              loadProduits();
              loadReferenceData();
            }}
            onGoToTracking={(ref, code) => {
              setTrackingPrefill({ ref, code });
              navigate('suivi');
            }}
          />
        )}

        {view === 'suivi' && (
          <TrackingView
            initialReference={trackingPrefill.ref}
            initialCode={trackingPrefill.code}
          />
        )}

        {view === 'infos' && (
          <InfoPagesView pages={pages} activeSlug={infoSlug} onSelectSlug={setInfoSlug} />
        )}

        {view === 'admin' && (
          <AdminView
            categories={categories}
            onPublicDataChanged={() => {
              loadReferenceData();
              loadProduits();
            }}
          />
        )}
      </main>

      {/* Clean Footer in Deep Brand Blue with Yellow Accent Links */}
      <footer className="bg-[var(--color-ink)] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 md:grid-cols-12 gap-8">
          <div className="md:col-span-5 space-y-3">
            <BrandLogo variant="footer" />
            <p className="text-sm text-blue-100 max-w-sm leading-relaxed">
              Boutique de supports vierges et consommables de sublimation pour ateliers, créateurs
              et revendeurs.
            </p>
            <a
              href={lienWhatsApp('Bonjour Tendo Multiservices, je souhaite un renseignement.')}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--color-yellow)] hover:underline pt-1"
            >
              <MessageCircle className="w-4 h-4" /> Assistance WhatsApp
            </a>
          </div>

          <div className="md:col-span-4 space-y-2.5">
            <p className="text-xs font-semibold text-[var(--color-yellow)]">Informations</p>
            <ul className="grid grid-cols-2 gap-y-2 gap-x-4 text-sm text-blue-100">
              {[
                { slug: 'a-propos', label: 'À propos' },
                { slug: 'contact', label: 'Contact' },
                { slug: 'faq', label: 'FAQ' },
                { slug: 'livraison', label: 'Livraison' },
                { slug: 'retours', label: 'Retours' },
                { slug: 'confidentialite', label: 'Confidentialité' },
              ].map((link) => (
                <li key={link.slug}>
                  <button
                    type="button"
                    onClick={() => {
                      setInfoSlug(link.slug);
                      navigate('infos');
                    }}
                    className="hover:text-white transition-colors"
                  >
                    {link.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-3 space-y-2.5">
            <p className="text-xs font-semibold text-[var(--color-yellow)]">Accès rapide</p>
            <ul className="space-y-2 text-sm text-blue-100">
              <li>
                <button
                  type="button"
                  onClick={() => navigate('tarifs')}
                  className="hover:text-white transition-colors"
                >
                  Grille des tarifs gros
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate('suivi')}
                  className="hover:text-white transition-colors"
                >
                  Suivre une commande
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate('admin')}
                  className="hover:text-white transition-colors"
                >
                  Espace équipe
                </button>
              </li>
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-2 text-xs text-blue-200">
            <span>© {new Date().getFullYear()} Tendo Multiservices. Tous droits réservés.</span>
            <span>Paiement vérifié manuellement · aucune carte bancaire stockée.</span>
          </div>
        </div>
      </footer>

      <CartDrawer
        open={cartOpen}
        items={cart}
        onClose={() => setCartOpen(false)}
        onUpdateQty={updateCartQty}
        onRemove={removeFromCart}
        onCheckout={() => {
          setCartOpen(false);
          navigate('commande');
        }}
      />
    </div>
  );
}
