import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import type { CartItem } from '../shared/types.ts';
import { calculerPrixUnitaireAvecPalier, formaterPrix } from '../shared/format.ts';
import { ProductImage } from './ProductImage.tsx';

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  onClose: () => void;
  onUpdateQty: (varianteId: number, quantite: number) => void;
  onRemove: (varianteId: number) => void;
  onCheckout: () => void;
}

export function CartDrawer({
  open,
  items,
  onClose,
  onUpdateQty,
  onRemove,
  onCheckout,
}: CartDrawerProps) {
  if (!open) return null;

  let sousTotal = 0;
  let totalSansRemise = 0;
  const computed = items.map((item) => {
    const { prixUnitaireCentimes, palierAppliqueMin } = calculerPrixUnitaireAvecPalier(
      item.prixUnitaireCentimes,
      item.paliers,
      item.quantite,
    );
    const totalLigne = prixUnitaireCentimes * item.quantite;
    sousTotal += totalLigne;
    totalSansRemise += item.prixUnitaireCentimes * item.quantite;
    return { item, prixUnitaireCentimes, palierAppliqueMin, totalLigne };
  });
  const economieGros = Math.max(0, totalSansRemise - sousTotal);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Panier d’achat"
    >
      <div
        className="absolute inset-0 bg-black/35 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="relative z-10 w-full max-w-md bg-[var(--color-surface)] h-full flex flex-col border-l border-[var(--color-line)] shadow-xl">
        <div className="flex items-center justify-between px-6 py-5 border-b border-[var(--color-line)]">
          <div>
            <h2 className="text-lg font-semibold text-[var(--color-ink)]">Panier</h2>
            <p className="text-xs text-[var(--color-ink-muted)] mt-0.5 tabular-nums">
              {items.reduce((acc, i) => acc + i.quantite, 0)} article(s) · prix recalculés par le serveur
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le panier"
            className="w-10 h-10 flex items-center justify-center rounded-md text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] hover:bg-[var(--color-surface-muted)] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {computed.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12 gap-3">
              <ShoppingBag className="w-9 h-9 text-[var(--color-ink-muted)] opacity-40" strokeWidth={1.5} />
              <p className="text-base font-medium text-[var(--color-ink)]">Votre panier est vide</p>
              <p className="text-sm text-[var(--color-ink-muted)] max-w-[260px]">
                Ajoutez des supports vierges ou consommables pour voir vos remises de gros s’appliquer automatiquement.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-2 px-5 py-2.5 text-sm font-medium bg-[var(--color-ink)] text-white rounded-md hover:bg-[var(--color-accent-hover)] transition-colors"
              >
                Parcourir le catalogue
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--color-line)]">
              {computed.map(({ item, prixUnitaireCentimes, palierAppliqueMin, totalLigne }) => (
                <li key={item.varianteId} className="py-5 first:pt-0 flex gap-4">
                  <div className="w-20 shrink-0 rounded-md overflow-hidden border border-[var(--color-line)]">
                    <ProductImage src={item.imageUrl} alt={item.produitNom} aspectClass="aspect-square" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-[var(--color-ink)] truncate">
                          {item.produitNom}
                        </h3>
                        <p className="text-xs text-[var(--color-ink-muted)] mt-0.5 truncate">
                          {item.varianteNom} · <span className="font-mono">{item.sku}</span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemove(item.varianteId)}
                        aria-label={`Retirer ${item.produitNom}`}
                        className="p-1.5 text-[var(--color-ink-muted)] hover:text-red-700 transition-colors shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-3">
                      <div className="inline-flex items-center border border-[var(--color-line)] rounded-md bg-[var(--color-canvas)]">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.varianteId, Math.max(1, item.quantite - 1))}
                          aria-label="Diminuer la quantité"
                          className="w-8 h-8 flex items-center justify-center text-[var(--color-ink)] hover:bg-[var(--color-surface-muted)] transition-colors"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <input
                          type="number"
                          min={1}
                          max={Math.max(1, item.stockDisponible)}
                          value={item.quantite}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            if (Number.isFinite(val) && val >= 1) {
                              onUpdateQty(item.varianteId, Math.min(val, Math.max(1, item.stockDisponible)));
                            }
                          }}
                          aria-label={`Quantité pour ${item.produitNom}`}
                          className="w-12 text-center text-sm font-mono tabular-nums bg-transparent focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateQty(
                              item.varianteId,
                              Math.min(Math.max(1, item.stockDisponible), item.quantite + 1),
                            )
                          }
                          aria-label="Augmenter la quantité"
                          className="w-8 h-8 flex items-center justify-center text-[var(--color-ink)] hover:bg-[var(--color-surface-muted)] transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="text-right">
                        <p className="text-sm font-semibold font-mono tabular-nums text-[var(--color-ink)]">
                          {formaterPrix(totalLigne)}
                        </p>
                        <p className="text-[11px] font-mono tabular-nums text-[var(--color-ink-muted)]">
                          {formaterPrix(prixUnitaireCentimes)} / u
                          {palierAppliqueMin ? ` · palier ${palierAppliqueMin}+` : ''}
                        </p>
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {computed.length > 0 && (
          <div className="px-6 py-5 border-t border-[var(--color-line)] bg-[var(--color-canvas)] space-y-3">
            {economieGros > 0 && (
              <div className="flex items-center justify-between text-xs text-[var(--color-accent)] font-medium">
                <span>Remise de gros appliquée</span>
                <span className="font-mono tabular-nums">− {formaterPrix(economieGros)}</span>
              </div>
            )}
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-medium text-[var(--color-ink-muted)]">
                Sous-total estimé
              </span>
              <span className="text-lg font-semibold font-mono tabular-nums text-[var(--color-ink)]">
                {formaterPrix(sousTotal)}
              </span>
            </div>
            <p className="text-xs text-[var(--color-ink-muted)]">
              Livraison par zone ou retrait gratuit calculés à l’étape suivante. Stock réservé 24 h dès validation.
            </p>
            <button
              type="button"
              onClick={onCheckout}
              className="w-full py-3 px-5 text-sm font-semibold bg-[var(--color-yellow)] text-[var(--color-ink)] rounded-md hover:bg-[var(--color-yellow-hover)] transition-colors whitespace-nowrap"
            >
              Passer la commande
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
