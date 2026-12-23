/**
 * Bespoke WaveHunter Editorial Crest ("Atelier Press" Wave + Fountain Nib Seal)
 * and ornamental literary dividers.
 *
 * 100% inline SVG — zero external assets, zero CSP overhead.
 */

export interface BrandMarkProps {
  readonly size?: number;
  readonly className?: string;
}

/**
 * WaveHunter monogram: an archival vermilion-bordered seal enclosing a crisp
 * ocean wave cresting into a fountain-pen nib.
 */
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
      <rect
        x="2"
        y="2"
        width="40"
        height="40"
        rx="10"
        fill="var(--accent)"
        fillOpacity="0.1"
        stroke="var(--accent)"
        strokeWidth="1.5"
      />
      <rect
        x="5.5"
        y="5.5"
        width="33"
        height="33"
        rx="7"
        stroke="var(--brass)"
        strokeOpacity="0.45"
        strokeWidth="1"
        strokeDasharray="2 2"
      />
      {/* Fountain nib silhouette */}
      <path
        d="M22 9L28.5 21.5L22 25.5L15.5 21.5L22 9Z"
        stroke="var(--accent)"
        strokeWidth="1.7"
        strokeLinejoin="round"
        fill="var(--surface)"
      />
      <path d="M22 9V18.5" stroke="var(--accent)" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="22" cy="19.5" r="1.4" fill="var(--accent)" />
      {/* Cresting literary wave */}
      <path
        d="M9.5 30.5C12.2 27.6 15.2 27.6 17.8 30.2C20.4 32.8 23.6 32.8 26.2 30.2C28.8 27.6 31.8 27.6 34.5 30.5"
        stroke="var(--text)"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path
        d="M12.5 34.5C15.5 32.6 18.5 32.6 22 34.5C25.5 36.4 28.5 36.4 31.5 34.5"
        stroke="var(--brass)"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Ornamental letterpress hairline rule with centered fleuron diamond. */
export function EditorialRule({ label }: { readonly label?: string }): React.ReactElement {
  return (
    <div className="editorial-rule" role="separator" aria-hidden={label === undefined}>
      <span className="editorial-rule__line" />
      {label !== undefined ? (
        <span className="editorial-rule__label">{label}</span>
      ) : (
        <svg
          width="14"
          height="14"
          viewBox="0 0 14 14"
          fill="none"
          className="editorial-rule__fleuron"
          aria-hidden="true"
        >
          <path d="M7 1L13 7L7 13L1 7L7 1Z" stroke="var(--brass)" strokeWidth="1.2" />
          <circle cx="7" cy="7" r="1.5" fill="var(--accent)" />
        </svg>
      )}
      <span className="editorial-rule__line" />
    </div>
  );
}

/** Small archival colophon emblem for footers and export headers. */
export function FolioColophon(): React.ReactElement {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="folio-colophon"
    >
      <circle cx="12" cy="12" r="9.5" stroke="var(--brass)" strokeWidth="1.3" />
      <path d="M12 5.5L15.5 12L12 18.5L8.5 12L12 5.5Z" stroke="var(--accent)" strokeWidth="1.3" />
      <circle cx="12" cy="12" r="1.4" fill="var(--accent)" />
    </svg>
  );
}
