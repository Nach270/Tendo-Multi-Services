import type { ProduitDTO } from '../shared/types.ts';
import { formaterPrix } from '../shared/format.ts';
import { BrandLogo } from './BrandLogo.tsx';

interface WholesaleViewProps {
  produits: ProduitDTO[];
  onOpenProduct: (slug: string) => void;
}

export function WholesaleView({ produits, onOpenProduct }: WholesaleViewProps) {
  const rows = produits.flatMap((p) =>
    p.variantes
      .filter((v) => v.paliers.length > 0)
      .map((v) => ({ produit: p, variante: v })),
  );

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16 space-y-8">
      <div className="max-w-2xl space-y-3">
        <BrandLogo variant="catalog" />
        <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[var(--color-ink)]">
          Grille des tarifs de gros
        </h1>
        <p className="text-base text-[var(--color-ink-muted)] mt-3 leading-relaxed">
          Les remises dégressives s’appliquent automatiquement dans le panier par variante dès que
          le seuil de quantité est atteint. Cliquez sur un produit pour commander directement au
          palier souhaité.
        </p>
      </div>

      <div className="overflow-x-auto border border-[var(--color-line)] rounded-lg bg-[var(--color-surface)]">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[var(--color-line)] bg-[var(--color-canvas)] text-xs text-[var(--color-ink-muted)]">
              <th className="py-3 px-4 text-left font-medium">Produit & variante</th>
              <th className="py-3 px-4 text-left font-medium">SKU</th>
              <th className="py-3 px-4 text-right font-medium">Unitaire</th>
              <th className="py-3 px-4 text-left font-medium">Paliers dégressifs</th>
              <th className="py-3 px-4 text-right font-medium">Disponible</th>
              <th className="py-3 px-4 text-right font-medium">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--color-line)]">
            {rows.map(({ produit, variante }) => {
              const sorted = [...variante.paliers].sort((a, b) => a.quantiteMin - b.quantiteMin);
              return (
                <tr key={variante.id} className="hover:bg-[var(--color-canvas)] transition-colors">
                  <td className="py-3.5 px-4">
                    <p className="font-medium text-[var(--color-ink)]">{produit.nom}</p>
                    <p className="text-xs text-[var(--color-ink-muted)]">{variante.nom}</p>
                  </td>
                  <td className="py-3.5 px-4 font-mono text-xs text-[var(--color-ink-muted)] whitespace-nowrap">
                    {variante.sku}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                    {formaterPrix(variante.prixUnitaireCentimes)}
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-mono tabular-nums">
                      {sorted.map((t) => (
                        <span key={t.id} className="text-[var(--color-accent)] whitespace-nowrap">
                          {t.quantiteMin}+ : {formaterPrix(t.prixUnitaireCentimes)}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td
                    className={`py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap ${
                      variante.stockDisponible > variante.seuilAlerte
                        ? 'text-emerald-700'
                        : variante.stockDisponible > 0
                          ? 'text-amber-700'
                          : 'text-red-700'
                    }`}
                  >
                    {variante.stockDisponible}
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onOpenProduct(produit.slug)}
                      className="text-xs font-medium text-[var(--color-accent)] hover:underline"
                    >
                      Ouvrir la fiche
                    </button>
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="py-10 text-center text-[var(--color-ink-muted)]">
                  Aucun palier de gros configuré pour le moment.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
