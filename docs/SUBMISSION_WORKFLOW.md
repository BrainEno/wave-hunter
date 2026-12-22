# Eligibility and Submission Scheduling

> **Language:** **English** | [简体中文](SUBMISSION_WORKFLOW.zh-CN.md)

## MVP workflow

1. The writer supplies only necessary metadata: genre, language, word count, publication status, and optional budget/preferences.
2. Word count is calculated in the browser; manuscript text is never uploaded or sent to an agent/tool.
3. After user approval, WaveHunter retrieves or loads structured guideline data.
4. Validate the schema before using the data.
5. Deterministic rules evaluate each applicable requirement as pass, fail, or unknown.
6. Show official source URL, supporting excerpt, verification timestamp, and uncertainty.
7. The scheduler proposes a sequence based on open windows, simultaneous-submission rules, fees/budget, and evidenced response times.
8. The writer reviews the plan and opens the official publisher destination manually.

## Qualification rules

Check only concrete publisher-stated requirements: accepted genre/language, word/line limits, open windows/deadlines, publication-history restrictions, simultaneous-submission policy, fee/currency, and explicit AI-use policy.

Do not infer literary quality, themes, style, voice, editorial taste, or acceptance probability. Do not rewrite or generate creative work.

## Three-valued results

- **Pass:** current official evidence supports compliance.
- **Fail:** current official evidence establishes a violation.
- **Unknown:** evidence is missing, stale, ambiguous, or conflicting.

The UI renders facts from structured results. The LLM may translate a natural-language request into structured constraints or explain a result, but it cannot replace the deterministic status or source evidence.

## Scheduling

Avoid overlaps when simultaneous submissions are explicitly disallowed. When policy is unknown, use a conservative, visible planning assumption. Respect open windows, deadlines, time zones, and known fee budgets. Never fabricate response times. Link every constraint to evidence.

## Out of scope

No manuscript analysis, literary-fit scoring, acceptance prediction, cover-letter/bio generation, form filling, automatic submission, payment, rights acceptance, withdrawal, or persistent submission tracking.
