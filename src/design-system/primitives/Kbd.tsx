/**
 * Atelier Press — Keyboard Keycap Indicator (`⌘K`, `Esc`, `?`).
 */

export function Kbd({ keys }: { readonly keys: readonly string[] }): React.ReactElement {
  return (
    <span className="ds-kbd-group" aria-hidden="true">
      {keys.map((key, idx) => (
        <kbd key={`${key}-${idx}`} className="ds-kbd">
          {key}
        </kbd>
      ))}
    </span>
  );
}
