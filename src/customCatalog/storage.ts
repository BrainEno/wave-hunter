/**
 * Fail-Closed Local Storage & Portable JSON Import/Export for User-Added
 * Real Literary Opportunities.
 *
 * Every loaded or imported record is validated through `validateOpportunity()`
 * so corrupt or tampered storage entries are quarantined without crashing the
 * app or corrupting the built-in curated catalog.
 */

import type { Opportunity } from '../domain/opportunity';
import { isRecord, validateOpportunity } from '../domain/validation';

export const CUSTOM_CATALOG_STORAGE_KEY = 'wavehunter.customCatalog.v1';
export const CUSTOM_CATALOG_BUNDLE_SCHEMA = 'wavehunter-custom-catalog/v1';

export interface CustomCatalogLoadResult {
  readonly opportunities: readonly Opportunity[];
  readonly skippedInvalidCount: number;
}

export interface CustomCatalogBundle {
  readonly schema: typeof CUSTOM_CATALOG_BUNDLE_SCHEMA;
  readonly exportedAt: string;
  readonly opportunities: readonly Opportunity[];
}

export function loadCustomOpportunities(
  reservedIds?: ReadonlySet<string>,
): CustomCatalogLoadResult {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return { opportunities: [], skippedInvalidCount: 0 };
  }
  try {
    const raw = window.localStorage.getItem(CUSTOM_CATALOG_STORAGE_KEY);
    if (raw === null || raw.trim() === '') {
      return { opportunities: [], skippedInvalidCount: 0 };
    }
    const parsed: unknown = JSON.parse(raw);
    const list = Array.isArray(parsed)
      ? parsed
      : isRecord(parsed) && Array.isArray(parsed['opportunities'])
        ? parsed['opportunities']
        : null;
    if (list === null) {
      return { opportunities: [], skippedInvalidCount: 1 };
    }
    const valid: Opportunity[] = [];
    let skipped = 0;
    const seenIds = new Set<string>();
    for (const item of list) {
      const result = validateOpportunity(item);
      if (
        result.ok &&
        !seenIds.has(result.value.id) &&
        !(reservedIds?.has(result.value.id) ?? false)
      ) {
        seenIds.add(result.value.id);
        valid.push(result.value);
      } else {
        skipped += 1;
      }
    }
    return { opportunities: valid, skippedInvalidCount: skipped };
  } catch {
    return { opportunities: [], skippedInvalidCount: 1 };
  }
}

export function persistCustomOpportunities(opportunities: readonly Opportunity[]): void {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return;
  try {
    const bundle: CustomCatalogBundle = {
      schema: CUSTOM_CATALOG_BUNDLE_SCHEMA,
      exportedAt: new Date().toISOString(),
      opportunities,
    };
    window.localStorage.setItem(CUSTOM_CATALOG_STORAGE_KEY, JSON.stringify(bundle));
  } catch {
    // Ignore storage quota errors cleanly.
  }
}

export function serializeCustomCatalogBundle(opportunities: readonly Opportunity[]): string {
  const bundle: CustomCatalogBundle = {
    schema: CUSTOM_CATALOG_BUNDLE_SCHEMA,
    exportedAt: new Date().toISOString(),
    opportunities,
  };
  return JSON.stringify(bundle, null, 2);
}

export function parseCustomCatalogImport(
  rawJson: string,
  reservedIds?: ReadonlySet<string>,
):
  | { readonly ok: true; readonly opportunities: readonly Opportunity[] }
  | { readonly ok: false; readonly error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Invalid JSON syntax.' };
  }

  const candidateList = Array.isArray(parsed)
    ? parsed
    : isRecord(parsed) && Array.isArray(parsed['opportunities'])
      ? parsed['opportunities']
      : null;

  if (candidateList === null || candidateList.length === 0) {
    return {
      ok: false,
      error: 'Expected a non-empty JSON array or { "opportunities": [...] } bundle.',
    };
  }

  const valid: Opportunity[] = [];
  const errors: string[] = [];
  const seenIds = new Set<string>();
  for (let i = 0; i < candidateList.length; i += 1) {
    const res = validateOpportunity(candidateList[i]);
    if (!res.ok) {
      errors.push(
        `Entry #${i + 1}: ${res.errors
          .slice(0, 2)
          .map((e) => `${e.path}: ${e.message}`)
          .join('; ')}`,
      );
      continue;
    }
    if (seenIds.has(res.value.id)) {
      errors.push(`Entry #${i + 1}: duplicate opportunity id "${res.value.id}" in import bundle.`);
      continue;
    }
    if (reservedIds?.has(res.value.id) ?? false) {
      errors.push(
        `Entry #${i + 1}: id "${res.value.id}" collides with a built-in curated catalog entry.`,
      );
      continue;
    }
    seenIds.add(res.value.id);
    valid.push(res.value);
  }

  if (errors.length > 0) {
    return { ok: false, error: errors.slice(0, 3).join(' | ') };
  }

  return { ok: true, opportunities: valid };
}
