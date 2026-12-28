export const LOGO_SRC = '/src/assets/images/logo_tendo_multiservices_1798472747829.jpg';

interface BrandLogoProps {
  variant?: 'header' | 'catalog' | 'footer';
  className?: string;
}

export function BrandLogo({ variant = 'header', className = '' }: BrandLogoProps) {
  if (variant === 'catalog') {
    return (
      <div className={`inline-flex items-center gap-3.5 ${className}`}>
        <div className="w-12 h-12 rounded-lg overflow-hidden bg-white border border-[var(--color-line)] shrink-0">
          <img
            src={LOGO_SRC}
            alt="Logo TENDO MULTI-SERVICES"
            referrerPolicy="no-referrer"
            className="w-full h-full object-contain p-0.5"
          />
        </div>
        <div className="leading-none">
          <span
            className="block text-xl sm:text-2xl font-bold tracking-tight text-[var(--color-ink)] whitespace-nowrap"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            TENDO{' '}
            <span className="text-[var(--color-accent)]">MULTI-SERVICES</span>
          </span>
        </div>
      </div>
    );
  }

  if (variant === 'footer') {
    return (
      <div className={`inline-flex items-center gap-3 ${className}`}>
        <div className="w-11 h-11 rounded-lg overflow-hidden bg-white shrink-0">
          <img
            src={LOGO_SRC}
            alt="Logo TENDO MULTI-SERVICES"
            referrerPolicy="no-referrer"
            className="w-full h-full object-contain p-0.5"
          />
        </div>
        <span
          className="text-lg font-bold tracking-tight text-white whitespace-nowrap"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          TENDO <span className="text-[var(--color-yellow)]">MULTI-SERVICES</span>
        </span>
      </div>
    );
  }

  // Header lockup (compact, single line, crisp emblem)
  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}>
      <span className="w-9 h-9 rounded-md overflow-hidden bg-white shrink-0 flex items-center justify-center">
        <img
          src={LOGO_SRC}
          alt="Logo TENDO MULTI-SERVICES"
          referrerPolicy="no-referrer"
          className="w-full h-full object-contain p-0.5"
        />
      </span>
      <span
        className="text-[15px] sm:text-base font-bold tracking-tight text-white whitespace-nowrap"
        style={{ fontFamily: 'var(--font-display)' }}
      >
        TENDO <span className="text-[var(--color-yellow)]">MULTI-SERVICES</span>
      </span>
    </span>
  );
}
