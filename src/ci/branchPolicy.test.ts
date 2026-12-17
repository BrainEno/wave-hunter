import { describe, expect, it } from 'vitest';
import { ARENA_BRANCH_PATTERN, STANDARD_BRANCH_PATTERN, validateBranchName } from './branchPolicy';

describe('branch policy', () => {
  it('accepts a standard agent/<id>/<issue>-<slug> branch', () => {
    const result = validateBranchName('agent/arena-primary/7-opportunity-foundation');
    expect(result.ok).toBe(true);
  });

  it('accepts the Arena automation arena/<session-id> branch as a scoped exception', () => {
    const result = validateBranchName('arena/209c52b5-wave-hunter');
    expect(result.ok).toBe(true);
    expect(result.reason).toContain('Arena automation');
  });

  it('still enforces the standard pattern for non-conforming, non-arena branches', () => {
    expect(validateBranchName('main').ok).toBe(false);
    expect(validateBranchName('feature/foo').ok).toBe(false);
    expect(validateBranchName('agent/no-issue-slug-missing').ok).toBe(false);
    expect(validateBranchName('agent/arena-primary/not-a-number-slug').ok).toBe(false);
  });

  it('rejects empty branch names', () => {
    expect(validateBranchName('').ok).toBe(false);
  });

  it('does not treat the Arena pattern as relaxing the standard pattern', () => {
    // A branch that is neither standard nor arena must fail.
    expect(STANDARD_BRANCH_PATTERN.test('arena/209c52b5-wave-hunter')).toBe(false);
    expect(ARENA_BRANCH_PATTERN.test('agent/arena-primary/7-opportunity-foundation')).toBe(false);
  });
});
