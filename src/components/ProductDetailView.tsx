import { useState } from 'react';
import { ArrowLeft, Check, MessageCircle, Minus, Plus } from 'lucide-react';
import type { ProduitDTO, VarianteDTO } from '../shared/types.ts';
import {
  calculerPrixUnitaireAvecPalier,
  formaterPrix,
  lienWhatsApp,
} from '../shared/format.ts';
import { ProductImage } from './ProductImage.tsx';

interface ProductDetailViewProps {
  produit: ProduitDTO;
  onBack: () => void;
  onAddToCart: (produit: ProduitDTO, variante: VarianteDTO, quantite: number) => void;
}

export function ProductDetailView({
  produit,
  onBack,
  onAddToCart,
}: ProductDetailViewProps) {
  const [selectedVarId, setSelectedVarId] = useState<number>(produit.variantes[0]?.id ?? 0);
  const [activeImageIdx, setActiveImageIdx] = useState<number>(0);
  const [qty, setQty] = useState<number>(1);
  const [addedFeedback, setAddedFeedback] = useState(false);

  const variante = produit.variantes.find((v) => v.id === selectedVarId) || produit.variantes[0];
  if (!variante) {
    return (
      <div className="max-w-6xl mx-auto px-6 py-12">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
        >
          <ArrowLeft className="w-4 h-4" /> Retour au catalogue
        </button>
        <p className="mt-8 text-[var(--color-ink-muted)]">Aucune variante active pour ce produit.</p>
      </div>
    );
  }

  const maxStock = variante.stockDisponible;
  const { prixUnitaireCentimes, palierAppliqueMin } = calculerPrixUnitaireAvecPalier(
    variante.prixUnitaireCentimes,
    variante.paliers,
    qty,
  );
  const totalLigne = prixUnitaireCentimes * qty;
  const sortedTiers = [...variante.paliers].sort((a, b) => a.quantiteMin - b.quantiteMin);
  const primaryImage = produit.images[activeImageIdx] || produit.images[0];

  const selectVariantAndPhoto = (v: VarianteDTO) => {
    setSelectedVarId(v.id);
    setQty(1);
    if (produit.images.length > 1) {
      const target = `${v.nom} ${v.couleur}`.toLowerCase();
      const idx = produit.images.findIndex((im, i) => {
        if (i === 0) return false; // skip group overview image when matching a single variant
        const alt = im.alt.toLowerCase();
        if (target.includes('polo') || target.includes('col')) return alt.includes('polo');
        if (target.includes('rouge')) return alt.includes('rouge');
        if (target.includes('noir')) return alt.includes('noir');
        if (target.includes('jaune')) return alt.includes('jaune');
        if (target.includes('blanc')) return alt.includes('blanc') && !alt.includes('polo');
        return false;
      });
      if (idx >= 0) setActiveImageIdx(idx);
    }
  };

  const handleAdd = () => {
    if (maxStock <= 0) return;
    onAddToCart(produit, variante, Math.min(qty, maxStock));
    setAddedFeedback(true);
    setTimeout(() => setAddedFeedback(false), 1800);
  };

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] transition-colors mb-8"
      >
        <ArrowLeft className="w-4 h-4" />
        Retour au catalogue
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
        {/* Gallery left */}
        <div className="lg:col-span-6 lg:sticky lg:top-24 space-y-4">
          <div className="border border-[var(--color-line)] rounded-lg overflow-hidden bg-[var(--color-surface)]">
            <ProductImage
              src={primaryImage?.url}
              alt={primaryImage?.alt || produit.nom}
              aspectClass="aspect-[4/3]"
              priority
            />
          </div>

          {produit.images.length > 1 && (
            <div
              className="grid grid-cols-4 sm:grid-cols-7 gap-2"
              role="tablist"
              aria-label="Vues du produit"
            >
              {produit.images.map((im, idx) => {
                const selected = idx === activeImageIdx;
                return (
                  <button
                    key={im.id || im.url}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    aria-label={im.alt}
                    onClick={() => setActiveImageIdx(idx)}
                    className={`rounded-md overflow-hidden border transition-colors ${
                      selected
                        ? 'border-[var(--color-accent)] ring-1 ring-[var(--color-accent)]'
                        : 'border-[var(--color-line)] hover:border-[var(--color-ink-muted)]'
                    }`}
                  >
                    <ProductImage src={im.url} alt={im.alt} aspectClass="aspect-square" />
                  </button>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-2 gap-4 pt-2 border-t border-[var(--color-line)] text-xs text-[var(--color-ink-muted)]">
            <div>
              <p className="text-[var(--color-ink)] font-medium mb-1">Matière</p>
              <p>{produit.matiere || 'Standard sublimation'}</p>
            </div>
            <div>
              <p className="text-[var(--color-ink)] font-medium mb-1">Réglages indicatifs</p>
              <p>{produit.conseilsPresse || 'Selon presse et profil ICC'}</p>
            </div>
          </div>
        </div>

        {/* Contiguous purchase module right */}
        <div className="lg:col-span-6 space-y-7">
          <div>
            <p className="text-xs font-medium text-[var(--color-ink-muted)]">
              {produit.categorieNom} · {produit.marque} · <span className="font-mono">{variante.sku}</span>
            </p>
            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[var(--color-ink)] mt-2">
              {produit.nom}
            </h1>
            <p className="text-base text-[var(--color-ink-muted)] mt-3 leading-relaxed">
              {produit.descriptionCourte}
            </p>
          </div>

          {/* Price + live stock */}
          <div className="flex flex-wrap items-baseline justify-between gap-4 pb-6 border-b border-[var(--color-line)]">
            <div>
              <div className="flex items-baseline gap-2.5">
                <span className="text-3xl font-semibold font-mono tabular-nums text-[var(--color-ink)]">
                  {formaterPrix(prixUnitaireCentimes)}
                </span>
                <span className="text-sm text-[var(--color-ink-muted)]">/ unité</span>
              </div>
              {palierAppliqueMin && (
                <p className="text-xs font-medium text-[var(--color-accent)] mt-1">
                  Tarif de gros appliqué dès {palierAppliqueMin} unités (prix base{' '}
                  <span className="line-through font-mono">
                    {formaterPrix(variante.prixUnitaireCentimes)}
                  </span>
                  )
                </p>
              )}
            </div>

            <div className="text-right">
              <p
                className={`text-sm font-medium ${
                  maxStock > variante.seuilAlerte
                    ? 'text-emerald-700'
                    : maxStock > 0
                      ? 'text-amber-700'
                      : 'text-red-700'
                }`}
              >
                {maxStock > variante.seuilAlerte
                  ? `En stock (${maxStock} disponibles)`
                  : maxStock > 0
                    ? `Stock limité (${maxStock} restants)`
                    : 'Rupture temporaire'}
              </p>
              {variante.stockReserve > 0 && (
                <p className="text-xs text-[var(--color-ink-muted)] tabular-nums mt-0.5">
                  {variante.stockReserve} réservé(s) sur commandes en attente
                </p>
              )}
            </div>
          </div>

          {/* Variant selector */}
          <div className="space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium text-[var(--color-ink)]">Variante</span>
              <span className="text-[var(--color-ink-muted)]">
                {variante.taille} · {variante.couleur}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {produit.variantes.map((v) => {
                const active = v.id === variante.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => selectVariantAndPhoto(v)}
                    className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-md border text-left transition-colors ${
                      active
                        ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-ink)]'
                        : 'border-[var(--color-line)] bg-[var(--color-surface)] text-[var(--color-ink)] hover:border-[var(--color-ink-muted)]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-3.5 h-3.5 rounded-sm border border-black/15 shrink-0"
                        style={{ backgroundColor: v.couleurHex }}
                        aria-hidden="true"
                      />
                      <span className="text-sm font-medium truncate">{v.nom}</span>
                    </div>
                    <span className="text-xs font-mono tabular-nums text-[var(--color-ink-muted)] shrink-0">
                      {formaterPrix(v.prixUnitaireCentimes)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Wholesale price tiers table */}
          {sortedTiers.length > 0 && (
            <div className="space-y-2.5">
              <h2 className="text-sm font-medium text-[var(--color-ink)]">
                Prix dégressifs par quantité (cette variante)
              </h2>
              <div className="overflow-hidden border border-[var(--color-line)] rounded-md bg-[var(--color-surface)]">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[var(--color-line)] bg-[var(--color-canvas)] text-xs text-[var(--color-ink-muted)]">
                      <th className="py-2.5 px-4 text-left font-medium">Quantité</th>
                      <th className="py-2.5 px-4 text-right font-medium">Prix unitaire</th>
                      <th className="py-2.5 px-4 text-right font-medium">Remise</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-line)]">
                    <tr
                      className={
                        !palierAppliqueMin ? 'bg-[var(--color-accent-soft)] font-medium' : ''
                      }
                    >
                      <td className="py-2.5 px-4 font-mono tabular-nums">
                        1 – {sortedTiers[0].quantiteMin - 1}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {formaterPrix(variante.prixUnitaireCentimes)}
                      </td>
                      <td className="py-2.5 px-4 text-right text-xs text-[var(--color-ink-muted)]">
                        Tarif unitaire
                      </td>
                    </tr>
                    {sortedTiers.map((t, idx) => {
                      const next = sortedTiers[idx + 1];
                      const active = palierAppliqueMin === t.quantiteMin;
                      const discountPct = Math.round(
                        (1 - t.prixUnitaireCentimes / variante.prixUnitaireCentimes) * 100,
                      );
                      return (
                        <tr
                          key={t.id}
                          className={`cursor-pointer transition-colors ${
                            active
                              ? 'bg-[var(--color-accent-soft)] font-semibold text-[var(--color-accent)]'
                              : 'hover:bg-[var(--color-canvas)]'
                          }`}
                          onClick={() => setQty(Math.min(Math.max(1, maxStock), t.quantiteMin))}
                        >
                          <td className="py-2.5 px-4 font-mono tabular-nums">
                            {next ? `${t.quantiteMin} – ${next.quantiteMin - 1}` : `${t.quantiteMin}+`}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                            {formaterPrix(t.prixUnitaireCentimes)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs">
                            − {discountPct} %
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-[var(--color-ink-muted)]">
                Cliquez sur une ligne pour appliquer directement la quantité minimale du palier.
              </p>
            </div>
          )}

          {/* Quantity & primary action */}
          <div className="pt-2 space-y-4">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="inline-flex items-center border border-[var(--color-line)] rounded-md bg-[var(--color-surface)] h-12 shrink-0">
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  disabled={maxStock <= 0}
                  aria-label="Diminuer la quantité"
                  className="w-11 h-full flex items-center justify-center hover:bg-[var(--color-surface-muted)] disabled:opacity-40"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, maxStock)}
                  value={qty}
                  disabled={maxStock <= 0}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v >= 1) {
                      setQty(Math.min(v, Math.max(1, maxStock)));
                    }
                  }}
                  aria-label="Quantité à ajouter"
                  className="w-16 text-center text-sm font-mono tabular-nums bg-transparent focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.min(Math.max(1, maxStock), q + 1))}
                  disabled={maxStock <= 0}
                  aria-label="Augmenter la quantité"
                  className="w-11 h-full flex items-center justify-center hover:bg-[var(--color-surface-muted)] disabled:opacity-40"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleAdd}
                disabled={maxStock <= 0}
                className="flex-1 h-12 px-6 rounded-md bg-[var(--color-accent)] text-white text-sm font-semibold hover:bg-[var(--color-accent-hover)] disabled:bg-[var(--color-line)] disabled:text-[var(--color-ink-muted)] transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
              >
                {addedFeedback ? (
                  <>
                    <Check className="w-4 h-4" /> Ajouté au panier
                  </>
                ) : maxStock > 0 ? (
                  <>
                    Ajouter au panier · <span className="font-mono tabular-nums">{formaterPrix(totalLigne)}</span>
                  </>
                ) : (
                  'Indisponible'
                )}
              </button>
            </div>

            <a
              href={lienWhatsApp(
                `Bonjour Tendo Multiservices, j’ai une question sur ${produit.nom} (${variante.sku}).`,
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-sm font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              Poser une question sur WhatsApp
            </a>
          </div>

          <div className="pt-6 border-t border-[var(--color-line)]">
            <h2 className="text-sm font-semibold text-[var(--color-ink)] mb-2">
              Description détaillée
            </h2>
            <p className="text-sm text-[var(--color-ink-muted)] leading-relaxed">
              {produit.description}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
