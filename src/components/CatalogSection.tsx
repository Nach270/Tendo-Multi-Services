import { useState } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import type { CategorieDTO, ProduitDTO } from '../shared/types.ts';
import { formaterPrix } from '../shared/format.ts';
import { ProductImage } from './ProductImage.tsx';
import { BrandLogo } from './BrandLogo.tsx';

interface CatalogSectionProps {
  produits: ProduitDTO[];
  categories: CategorieDTO[];
  facets: { tailles: string[]; couleurs: string[] };
  pagination: { page: number; limit: number; total: number; totalPages: number };
  loading: boolean;
  error: string | null;
  searchQuery: string;
  selectedCategorie: string;
  selectedTaille: string;
  selectedCouleur: string;
  prixMaxEuros: string;
  disponibleOnly: boolean;
  sortBy: string;
  onSearchChange: (val: string) => void;
  onCategorieChange: (slug: string) => void;
  onTailleChange: (val: string) => void;
  onCouleurChange: (val: string) => void;
  onPrixMaxChange: (val: string) => void;
  onDisponibleChange: (val: boolean) => void;
  onSortChange: (val: string) => void;
  onPageChange: (page: number) => void;
  onResetFilters: () => void;
  onRetry: () => void;
  onOpenProduct: (slug: string) => void;
  onQuickAdd: (produit: ProduitDTO) => void;
}

export function CatalogSection({
  produits,
  categories,
  facets,
  pagination,
  loading,
  error,
  searchQuery,
  selectedCategorie,
  selectedTaille,
  selectedCouleur,
  prixMaxEuros,
  disponibleOnly,
  sortBy,
  onSearchChange,
  onCategorieChange,
  onTailleChange,
  onCouleurChange,
  onPrixMaxChange,
  onDisponibleChange,
  onSortChange,
  onPageChange,
  onResetFilters,
  onRetry,
  onOpenProduct,
  onQuickAdd,
}: CatalogSectionProps) {
  const [filtersOpen, setFiltersOpen] = useState(false);

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    selectedCategorie !== '' ||
    selectedTaille !== '' ||
    selectedCouleur !== '' ||
    prixMaxEuros !== '' ||
    disponibleOnly;

  return (
    <section id="catalogue" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-18">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[var(--color-line)]">
        <div className="space-y-3">
          <BrandLogo variant="catalog" />
          <div>
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--color-ink)]">
              Catalogue supports & consommables
            </h2>
            <p className="text-sm text-[var(--color-ink-muted)] mt-1 tabular-nums">
              {pagination.total} référence(s) publiée(s) · tarifs unitaires et dégressifs automatiques
            </p>
          </div>
        </div>

        {/* Search input */}
        <div className="flex items-center gap-2.5 w-full md:w-auto">
          <div className="relative flex-1 md:w-80">
            <Search
              className="w-4 h-4 text-[var(--color-ink-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Rechercher (ex. ceramique, mug, A4)…"
              aria-label="Rechercher un produit"
              className="w-full h-11 pl-10 pr-3.5 rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] text-sm text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)] focus:border-[var(--color-accent)] focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => setFiltersOpen((o) => !o)}
            className={`h-11 px-4 rounded-md border text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
              filtersOpen || hasActiveFilters
                ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                : 'border-[var(--color-line)] bg-[var(--color-surface)] text-[var(--color-ink)] hover:border-[var(--color-ink-muted)]'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            Filtres
          </button>
        </div>
      </div>

      {/* Category segmented filter buttons */}
      <div className="flex items-center gap-2 overflow-x-auto py-5 no-scrollbar">
        <button
          type="button"
          onClick={() => onCategorieChange('')}
          className={`px-3.5 py-2 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
            selectedCategorie === ''
              ? 'bg-[var(--color-ink)] text-white'
              : 'bg-[var(--color-surface-muted)] text-[var(--color-ink)] hover:bg-[var(--color-line)]'
          }`}
        >
          Toutes les catégories
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => onCategorieChange(cat.slug)}
            className={`px-3.5 py-2 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
              selectedCategorie === cat.slug
                ? 'bg-[var(--color-ink)] text-white'
                : 'bg-[var(--color-surface-muted)] text-[var(--color-ink)] hover:bg-[var(--color-line)]'
            }`}
          >
            {cat.nom}
          </button>
        ))}
      </div>

      {/* Expanded filter toolbar */}
      {filtersOpen && (
        <div className="mb-8 p-5 border border-[var(--color-line)] rounded-lg bg-[var(--color-surface)] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
          <div>
            <label htmlFor="filtre-taille" className="block text-xs font-medium text-[var(--color-ink-muted)] mb-1.5">
              Taille / format
            </label>
            <select
              id="filtre-taille"
              value={selectedTaille}
              onChange={(e) => onTailleChange(e.target.value)}
              className="w-full h-10 px-3 rounded-md border border-[var(--color-line)] bg-[var(--color-canvas)] text-sm text-[var(--color-ink)]"
            >
              <option value="">Toutes</option>
              {facets.tailles.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="filtre-couleur" className="block text-xs font-medium text-[var(--color-ink-muted)] mb-1.5">
              Couleur
            </label>
            <select
              id="filtre-couleur"
              value={selectedCouleur}
              onChange={(e) => onCouleurChange(e.target.value)}
              className="w-full h-10 px-3 rounded-md border border-[var(--color-line)] bg-[var(--color-canvas)] text-sm text-[var(--color-ink)]"
            >
              <option value="">Toutes</option>
              {facets.couleurs.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="filtre-prix" className="block text-xs font-medium text-[var(--color-ink-muted)] mb-1.5">
              Prix unitaire max (HTG)
            </label>
            <input
              id="filtre-prix"
              type="number"
              min={1}
              step={50}
              placeholder="Ex. 1500"
              value={prixMaxEuros}
              onChange={(e) => onPrixMaxChange(e.target.value)}
              className="w-full h-10 px-3 rounded-md border border-[var(--color-line)] bg-[var(--color-canvas)] text-sm font-mono tabular-nums text-[var(--color-ink)]"
            />
          </div>

          <div>
            <label htmlFor="filtre-tri" className="block text-xs font-medium text-[var(--color-ink-muted)] mb-1.5">
              Trier par
            </label>
            <select
              id="filtre-tri"
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value)}
              className="w-full h-10 px-3 rounded-md border border-[var(--color-line)] bg-[var(--color-canvas)] text-sm text-[var(--color-ink)]"
            >
              <option value="vedette">Sélection atelier</option>
              <option value="prix_asc">Prix croissant</option>
              <option value="prix_desc">Prix décroissant</option>
              <option value="nom">Nom A–Z</option>
            </select>
          </div>

          <div className="flex items-center justify-between gap-3 h-10">
            <label className="inline-flex items-center gap-2 text-sm text-[var(--color-ink)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={disponibleOnly}
                onChange={(e) => onDisponibleChange(e.target.checked)}
                className="w-4 h-4 accent-[var(--color-accent)] rounded"
              />
              En stock
            </label>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] whitespace-nowrap"
              >
                <X className="w-3.5 h-3.5" /> Effacer
              </button>
            )}
          </div>
        </div>
      )}

      {/* States */}
      {error && (
        <div
          role="alert"
          className="p-4 border border-red-200 bg-red-50 text-red-800 rounded-md text-sm mb-8 flex flex-wrap items-center justify-between gap-3"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={onRetry}
            className="px-4 py-1.5 text-xs font-semibold rounded-md bg-[var(--color-ink)] text-white hover:bg-[var(--color-accent-hover)] transition-colors whitespace-nowrap"
          >
            Réessayer
          </button>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="space-y-3 animate-pulse">
              <div className="aspect-[4/3] w-full bg-[var(--color-surface-muted)] rounded-lg" />
              <div className="h-3 w-24 bg-[var(--color-surface-muted)] rounded" />
              <div className="h-5 w-3/4 bg-[var(--color-surface-muted)] rounded" />
              <div className="h-4 w-32 bg-[var(--color-surface-muted)] rounded" />
            </div>
          ))}
        </div>
      ) : error && produits.length === 0 ? (
        <div className="py-16 text-center border border-[var(--color-line)] rounded-lg bg-[var(--color-surface)]">
          <p className="text-base font-medium text-[var(--color-ink)]">
            Le catalogue n’a pas pu être chargé.
          </p>
          <p className="text-sm text-[var(--color-ink-muted)] mt-1">
            Cliquez sur le bouton ci-dessous pour relancer la connexion au serveur.
          </p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-5 px-5 py-2.5 text-sm font-medium bg-[var(--color-ink)] text-white rounded-md hover:bg-[var(--color-accent-hover)] transition-colors"
          >
            Recharger le catalogue
          </button>
        </div>
      ) : produits.length === 0 ? (
        <div className="py-16 text-center border border-[var(--color-line)] rounded-lg bg-[var(--color-surface)]">
          <p className="text-base font-medium text-[var(--color-ink)]">
            Aucun produit ne correspond à votre recherche.
          </p>
          <p className="text-sm text-[var(--color-ink-muted)] mt-1">
            Essayez d’élargir vos filtres ou de retirer un mot-clé.
          </p>
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-5 px-5 py-2.5 text-sm font-medium bg-[var(--color-ink)] text-white rounded-md hover:bg-[var(--color-accent-hover)] transition-colors"
          >
            Réinitialiser les filtres
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-7 gap-y-10">
          {produits.map((prod) => {
            const firstImg = prod.images[0];
            const hasWholesale = prod.prixGrosMinCentimes < prod.prixMinCentimes;
            return (
              <article
                key={prod.id}
                className="group flex flex-col h-full"
              >
                <button
                  type="button"
                  onClick={() => onOpenProduct(prod.slug)}
                  className="text-left block w-full rounded-lg overflow-hidden border border-[var(--color-line)] bg-[var(--color-surface)] focus-visible:outline-2"
                >
                  <ProductImage
                    src={firstImg?.url}
                    alt={firstImg?.alt || prod.nom}
                    aspectClass="aspect-[4/3]"
                    className="group-hover:[&_img]:scale-[1.03]"
                  />
                </button>

                <div className="pt-4 flex flex-col flex-1">
                  <p className="text-xs text-[var(--color-ink-muted)]">
                    {prod.categorieNom} · {prod.variantes.length} variante(s) ·{' '}
                    <span className={prod.enStock ? 'text-emerald-700' : 'text-red-700'}>
                      {prod.enStock ? 'En stock' : 'Rupture'}
                    </span>
                  </p>

                  <h3 className="text-base font-semibold text-[var(--color-ink)] mt-1 leading-snug">
                    <button
                      type="button"
                      onClick={() => onOpenProduct(prod.slug)}
                      className="text-left hover:text-[var(--color-accent)] transition-colors"
                    >
                      {prod.nom}
                    </button>
                  </h3>

                  <p className="text-sm text-[var(--color-ink-muted)] mt-1.5 line-clamp-2">
                    {prod.descriptionCourte}
                  </p>

                  <div className="mt-auto pt-4 flex items-end justify-between gap-3">
                    <div>
                      <p className="text-[15px] font-semibold font-mono tabular-nums text-[var(--color-ink)]">
                        {formaterPrix(prod.prixMinCentimes)}
                      </p>
                      {hasWholesale && (
                        <p className="text-xs font-mono tabular-nums text-[var(--color-accent)]">
                          Gros dès {formaterPrix(prod.prixGrosMinCentimes)}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={!prod.enStock}
                      onClick={() =>
                        prod.variantes.length === 1
                          ? onQuickAdd(prod)
                          : onOpenProduct(prod.slug)
                      }
                      className="px-3.5 py-2 text-xs font-semibold rounded-md border border-[var(--color-ink)] bg-[var(--color-surface)] text-[var(--color-ink)] hover:bg-[var(--color-yellow)] hover:border-[var(--color-yellow-hover)] disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0"
                    >
                      {prod.variantes.length === 1 ? 'Ajouter' : 'Choisir'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Pagination (24 produits par page) */}
      {pagination.totalPages > 1 && (
        <nav
          aria-label="Pagination du catalogue"
          className="mt-12 pt-6 border-t border-[var(--color-line)] flex items-center justify-between"
        >
          <button
            type="button"
            disabled={pagination.page <= 1}
            onClick={() => onPageChange(pagination.page - 1)}
            className="px-4 py-2 text-sm font-medium border border-[var(--color-line)] rounded-md bg-[var(--color-surface)] disabled:opacity-40"
          >
            Précédent
          </button>
          <span className="text-xs font-mono tabular-nums text-[var(--color-ink-muted)]">
            Page {pagination.page} / {pagination.totalPages}
          </span>
          <button
            type="button"
            disabled={pagination.page >= pagination.totalPages}
            onClick={() => onPageChange(pagination.page + 1)}
            className="px-4 py-2 text-sm font-medium border border-[var(--color-line)] rounded-md bg-[var(--color-surface)] disabled:opacity-40"
          >
            Suivant
          </button>
        </nav>
      )}
    </section>
  );
}
