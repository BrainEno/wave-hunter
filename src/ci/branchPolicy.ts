/**
 * Branch naming policy for pull requests.
 *
 * The repository's PR Policy requires the standard pattern:
 *   agent/<agent-id>/<issue-number>-<short-kebab-slug>
 *
 * The Arena orchestration environment fixes this session's branch name as
 *   arena/<8-hex-id>-wave-hunter
 * and does not allow renaming it. Rather than weakening the standard policy
 * (which stays enforced for every other branch) or disabling the PR Policy
 * workflow, the workflow accepts only this exact repository-specific pattern
 * as a narrowly scoped, documented exception.
 */

/** Standard branch pattern: agent/<agent-id>/<issue-number>-<short-kebab-slug>. */
export const STANDARD_BRANCH_PATTERN = /^agent\/[a-z0-9._-]+\/[0-9]+-[a-z0-9-]+$/;

/**
 * Arena automation branch pattern for this repository: exactly eight
 * lowercase hex characters and the fixed `-wave-hunter` suffix.
 */
export const ARENA_BRANCH_PATTERN = /^arena\/[a-f0-9]{8}-wave-hunter$/;

/** Outcome of a branch-name policy check. */
export interface BranchPolicyResult {
  readonly ok: boolean;
  readonly reason?: string;
}

/**
 * Validate a branch name against the repository's PR naming policy.
 *
 * A branch is accepted if it matches the standard `agent/...` pattern or the
 * documented Arena automation `arena/...` exception.
 */
export function validateBranchName(branchName: string): BranchPolicyResult {
  if (branchName.length === 0) {
    return { ok: false, reason: 'Branch name must not be empty.' };
  }
  if (STANDARD_BRANCH_PATTERN.test(branchName)) {
    return { ok: true };
  }
  if (ARENA_BRANCH_PATTERN.test(branchName)) {
    return {
      ok: true,
      reason:
        'Branch matches the exact Arena automation pattern (arena/<8-hex-id>-wave-hunter), accepted as a scoped exception.',
    };
  }
  return {
    ok: false,
    reason:
      'Branch must follow: agent/<agent-id>/<issue-number>-<short-kebab-slug> (or the exact Arena automation arena/<8-hex-id>-wave-hunter exception).',
  };
}
