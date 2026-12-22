/**
 * Atelier Press — Literary Metadata Colophon Key-Value List.
 */

export interface KeyValueEntry {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly mono?: boolean;
}

export function KeyValueList({
  entries,
  columns = 2,
}: {
  readonly entries: readonly KeyValueEntry[];
  readonly columns?: 1 | 2 | 3;
}): React.ReactElement {
  return (
    <dl className={`ds-kv-list ds-kv-list--cols-${columns}`}>
      {entries.map((entry) => (
        <div key={entry.id} className="ds-kv-list__row">
          <dt className="ds-kv-list__term">{entry.label}</dt>
          <dd className={entry.mono ? 'ds-kv-list__val tabular-num' : 'ds-kv-list__val'}>
            {entry.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
