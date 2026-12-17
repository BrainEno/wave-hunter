# Repository Settings Checklist

This document records GitHub settings that should be enabled by a repository administrator. The GitHub integration used during bootstrap can create and update repository files, but it does not expose branch-protection or ruleset administration. Therefore, these settings are **recommended but not yet applied**.

## Protect the default branch

In **Settings → Rules → Rulesets** (or the equivalent branch protection settings), create an active ruleset targeting `main`.

Recommended rules:

- Require a pull request before merging.
- Require at least one approval from a maintainer.
- Require the `Pull Request Policy / Validate PR metadata` status check to pass.
- Require branches to be up to date before merging, if practical for the current team size.
- Block force pushes.
- Block branch deletion.
- Do not allow agents to bypass the ruleset.
- Prefer squash merging to keep the default branch history readable.

If the status check is not listed yet, open a test PR once so GitHub Actions can publish the check name, then select it in the ruleset.

## Suggested merge settings

In **Settings → General → Pull Requests**:

- Allow squash merging.
- Optionally disable merge commits and rebase merging to standardize history.
- Enable automatic deletion of head branches after merge.

## Security settings

- Keep repository secrets out of source files and Issue/PR comments.
- Use least-privilege GitHub Actions permissions.
- Enable private vulnerability reporting if available.
- Review third-party GitHub Actions and pin high-risk dependencies to immutable commit SHAs when the CI workflow grows.

## Operational note

A workflow check does not itself prevent merging. The required status check becomes a merge gate only after the default-branch ruleset requires it. Until an administrator applies these settings, the policy is documented and tested on PRs but is not a hard repository-level merge restriction.

Arena provisions immutable work branches using `arena/<8-hex-id>-wave-hunter`; those names cannot be changed from the active session. `.github/workflows/pr-policy.yml` accepts only that exact repository-specific automation shape as a narrow compatibility exception. All other branches must use `agent/<agent-id>/<issue-number>-<short-kebab-slug>`; the general policy remains enabled.
