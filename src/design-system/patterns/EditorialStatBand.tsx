/**
 * Atelier Press — Editorial Horizontal Stat Band with Brass Hairline Dividers.
 */

export interface StatBandItem {
  readonly id: string;
  readonly label: string;
  readonly value: string | number;
  readonly note?: string;
}

export function EditorialStatBand({
  items,
  testId,
}: {
  readonly items: readonly StatBandItem[];
  readonly testId?: string;
}): React.ReactElement {
  return (
    <div className="ds-stat-band" data-testid={testId}>
      {items.map((item) => (
        <div key={item.id} className="ds-stat-band__cell">
          <span className="ds-stat-band__label">{item.label}</span>
          <strong className="ds-stat-band__value">{item.value}</strong>
          {item.note !== undefined && <span className="ds-stat-band__note">{item.note}</span>}
        </div>
      ))}
    </div>
  );
}
