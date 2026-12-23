/**
 * Atelier Press — Print Monograph Header
 *
 * Renders a formal typographic colophon header hidden on screen and revealed
 * automatically by `@media print` (src/styles/print.css) so exported PDFs and
 * printed dossiers carry publication-grade provenance metadata.
 */

export interface PrintMonographHeaderProps {
  readonly kicker: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly metadata: readonly { readonly label: string; readonly value: string }[];
  readonly testId?: string;
}

export function PrintMonographHeader({
  kicker,
  title,
  subtitle,
  metadata,
  testId = 'print-monograph-header',
}: PrintMonographHeaderProps): React.ReactElement {
  return (
    <header className="ds-print-monograph" data-testid={testId}>
      <div className="ds-print-monograph__kicker">{kicker}</div>
      <h1 className="ds-print-monograph__title">{title}</h1>
      {subtitle !== undefined && subtitle.length > 0 && (
        <p className="muted" style={{ margin: '0.25rem 0 0' }}>
          {subtitle}
        </p>
      )}
      {metadata.length > 0 && (
        <div className="ds-print-monograph__meta">
          {metadata.map((item) => (
            <span key={item.label}>
              <strong>{item.label}:</strong> {item.value}
            </span>
          ))}
        </div>
      )}
    </header>
  );
}
