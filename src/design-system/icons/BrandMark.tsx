/**
 * WaveHunter Swiss International Typographic Brand Mark.
 *
 * Architectural square emblem combining three precision geometric wave crests
 * with a Swiss Signal Red (#E6392E) crest beacon — 100% inline SVG, zero
 * external network assets, theme-aware across Swiss Light and Swiss Dark.
 */

export interface BrandMarkProps {
  readonly size?: number;
  readonly className?: string;
}

export function BrandMark({ size = 40, className }: BrandMarkProps): React.ReactElement {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 44 44"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className ? `brand-mark ${className}` : 'brand-mark'}
      aria-hidden="true"
    >
      <rect width="44" height="44" rx="9" fill="var(--text)" />
      {/* Primary geometric wave crest */}
      <path
        d="M8 31.5C12.2 26.2 16.8 26.2 21 31.5C25.2 36.8 29.8 36.8 36 28.5"
        stroke="var(--surface)"
        strokeWidth="3.2"
        strokeLinecap="square"
      />
      {/* Secondary rhythmic wave arc */}
      <path
        d="M8 23.2C12.2 17.9 16.8 17.9 21 23.2C25.2 28.5 29.8 28.5 36 20.2"
        stroke="var(--surface)"
        strokeWidth="3.2"
        strokeLinecap="square"
        strokeOpacity="0.72"
      />
      {/* Upper horizon swell */}
      <path
        d="M8 14.9C11.8 10.2 15.8 10.2 19.6 14.9"
        stroke="var(--surface)"
        strokeWidth="2.8"
        strokeLinecap="square"
        strokeOpacity="0.38"
      />
      {/* Swiss signal beacon — hunting the crest */}
      <circle cx="32.5" cy="11.5" r="4.2" fill="var(--accent)" />
    </svg>
  );
}

/** Clean Swiss hairline rule with optional uppercase label. */
export function EditorialRule({ label }: { readonly label?: string }): React.ReactElement {
  return (
    <div className="editorial-rule" role="separator" aria-hidden={label === undefined}>
      <span className="editorial-rule__line" />
      {label !== undefined ? (
        <span className="editorial-rule__label">{label}</span>
      ) : (
        <svg
          width="10"
          height="10"
          viewBox="0 0 10 10"
          fill="none"
          className="editorial-rule__fleuron"
          aria-hidden="true"
        >
          <rect x="2" y="2" width="6" height="6" fill="var(--accent)" />
        </svg>
      )}
      <span className="editorial-rule__line" />
    </div>
  );
}

/** Compact geometric colophon mark for footers and print headers. */
export function FolioColophon(): React.ReactElement {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="folio-colophon"
    >
      <rect width="24" height="24" rx="5" fill="var(--text)" />
      <path
        d="M4.5 16.5C7 13.5 9.5 13.5 12 16.5C14.5 19.5 17 19.5 19.5 15"
        stroke="var(--surface)"
        strokeWidth="2.2"
        strokeLinecap="square"
      />
      <circle cx="17.5" cy="7" r="2.6" fill="var(--accent)" />
    </svg>
  );
}
