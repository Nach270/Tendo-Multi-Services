import type { PageInfoDTO } from '../shared/types.ts';
import { formaterDateHeure } from '../shared/format.ts';

interface InfoPagesViewProps {
  pages: PageInfoDTO[];
  activeSlug: string;
  onSelectSlug: (slug: string) => void;
}

export function InfoPagesView({ pages, activeSlug, onSelectSlug }: InfoPagesViewProps) {
  const current = pages.find((p) => p.slug === activeSlug) || pages[0];

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-10 items-start">
        <nav aria-label="Pages d’information" className="md:col-span-3 space-y-1">
          <p className="text-xs font-medium text-[var(--color-ink-muted)] pb-2 mb-2 border-b border-[var(--color-line)]">
            Informations
          </p>
          {pages.map((p) => {
            const active = p.slug === current?.slug;
            return (
              <button
                key={p.slug}
                type="button"
                onClick={() => onSelectSlug(p.slug)}
                className={`w-full text-left px-3 py-2 text-sm rounded-md transition-colors ${
                  active
                    ? 'bg-[var(--color-surface)] border border-[var(--color-line)] font-semibold text-[var(--color-ink)]'
                    : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] hover:bg-[var(--color-surface-muted)]'
                }`}
              >
                {p.titre.replace(' de Tendo Multiservices', '').replace(' & assistance', '').replace(' & retrait', '').replace(' & réclamations', '').replace(' & données', '')}
              </button>
            );
          })}
        </nav>

        <article className="md:col-span-9 border border-[var(--color-line)] rounded-lg bg-[var(--color-surface)] p-6 sm:p-10">
          {current ? (
            <>
              <h1 className="text-3xl font-semibold tracking-tight text-[var(--color-ink)]">
                {current.titre}
              </h1>
              <p className="text-xs text-[var(--color-ink-muted)] mt-2 pb-6 border-b border-[var(--color-line)]">
                Dernière mise à jour : {formaterDateHeure(current.updatedAt)}
              </p>
              <div className="mt-6 space-y-4 text-[15px] text-[var(--color-ink-muted)] leading-relaxed max-w-[68ch] whitespace-pre-line">
                {current.contenu}
              </div>
            </>
          ) : (
            <p className="text-sm text-[var(--color-ink-muted)]">Aucune page disponible.</p>
          )}
        </article>
      </div>
    </section>
  );
}
