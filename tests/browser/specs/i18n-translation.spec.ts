import { expect, test } from '@playwright/test';

test.describe('Bilingual i18n (EN / 简体中文) & Agent Translator Hub', () => {
  test('switches between EN and 简体中文, persists locale, and shows side-by-side English original', async ({
    page,
  }) => {
    await page.goto('/');

    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByTestId('tab-translator')).toContainText('Agent Translator');

    await page.getByTestId('lang-toggle-zh').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
    await expect(page.getByTestId('tab-translator')).toContainText('Agent 翻译助手');
    await expect(page.getByTestId('real-catalog-banner')).toContainText('真实英文文学出版物机会');

    await page.getByTestId('opportunity-card-real-one-story').click();
    await expect(page.getByTestId('detail-title')).toContainText('One Story — 文学短篇小说');
    await expect(page.getByTestId('translation-source-badge').first()).toContainText(
      '内置精校中文',
    );

    await page.getByTestId('detail-toggle-original-en').click();
    await expect(page.getByTestId('detail-original-en-summary')).toContainText(
      'Open until the submission cap is reached',
    );

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
    await expect(page.getByTestId('tab-discovery')).toContainText('发现机会');

    await page.getByTestId('lang-toggle-en').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByTestId('tab-discovery')).toContainText('Discovery');
  });

  test('validates source binding, rejects wrong-source/stale/leaked packages without overwriting valid translation, and reverts cleanly', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByTestId('lang-toggle-zh').click();

    await page.getByTestId('opportunity-card-real-one-story').click();
    await page.getByTestId('detail-translate-with-agent').click();
    await expect(page.getByTestId('agent-translator-panel')).toBeVisible();
    await expect(page.getByTestId('translator-opportunity-select')).toHaveValue('real-one-story');

    const promptText = await page.getByTestId('translator-prompt-preview').inputValue();
    const fpMatch = /"sourceFingerprint":\s*"([^"]+)"/.exec(promptText);
    const urlMatch = /"sourceUrl":\s*"([^"]+)"/.exec(promptText);
    expect(fpMatch).not.toBeNull();
    expect(urlMatch).not.toBeNull();
    const sourceFingerprint = fpMatch![1]!;
    const canonicalSourceUrl = urlMatch![1]!;

    // 1. Reject a payload containing manuscriptText
    const leakedPayload = JSON.stringify({
      schema: 'wavehunter-opportunity-translation/v1',
      opportunityId: 'real-one-story',
      locale: 'zh-CN',
      sourceUrl: canonicalSourceUrl,
      sourceFingerprint,
      translatorAgent: 'Test User Agent',
      translatedAt: '2026-12-22T15:00:00Z',
      manuscriptTextIncluded: false,
      manuscriptText: 'SECRET MANUSCRIPT SHOULD BE BLOCKED',
      translation: {
        title: 'One Story — 泄露测试',
        submissionRequirementsSummary: '测试摘要',
        rightsSummary: '测试版权',
        evidenceExcerpts: {},
      },
    });

    await page.getByTestId('translator-import-textarea').fill(leakedPayload);
    await page.getByTestId('translator-import-submit').click();
    await expect(page.getByTestId('translator-import-error')).toBeVisible();

    // 2. Apply a valid, source-bound User-Agent translation package
    const validPayload = JSON.stringify({
      schema: 'wavehunter-opportunity-translation/v1',
      opportunityId: 'real-one-story',
      locale: 'zh-CN',
      sourceUrl: canonicalSourceUrl,
      sourceFingerprint,
      translatorAgent: 'Claude-Local-Literary-Agent',
      translatedAt: '2026-12-22T15:00:00Z',
      manuscriptTextIncluded: false,
      translation: {
        title: 'One Story — 用户 Agent 精译版',
        submissionRequirementsSummary: '由用户自己的 Agent 精准翻译的 One Story 投稿规则摘要。',
        rightsSummary: '北美首次连载权，发表后权利归还作者。',
        evidenceExcerpts: {
          'ev-onestory-fee': '作家可免费在线投稿。',
        },
      },
    });

    await page.getByTestId('translator-import-textarea').fill(validPayload);
    await page.getByTestId('translator-import-submit').click();
    await expect(page.getByTestId('translator-import-success')).toBeVisible();
    await expect(page.getByTestId('translator-active-source')).toContainText('Agent 译文');
    await expect(page.getByTestId('translator-saved-count')).toContainText('1');

    // 3. Wrong-source URL package MUST fail and MUST NOT overwrite the existing valid translation
    const wrongSourceUrlPayload = JSON.stringify({
      schema: 'wavehunter-opportunity-translation/v1',
      opportunityId: 'real-one-story',
      locale: 'zh-CN',
      sourceUrl: 'https://www.uncannymagazine.com/submissions/',
      sourceFingerprint,
      translatorAgent: 'Spoofed Agent',
      translatedAt: '2026-12-22T15:05:00Z',
      manuscriptTextIncluded: false,
      translation: {
        title: 'One Story — 被伪造来源覆盖的标题',
        submissionRequirementsSummary: '不应被写入',
        rightsSummary: '不应被写入',
        evidenceExcerpts: {},
      },
    });

    await page.getByTestId('translator-import-textarea').fill(wrongSourceUrlPayload);
    await page.getByTestId('translator-import-submit').click();
    await expect(page.getByTestId('translator-import-error')).toContainText(
      'officialSubmissionUrl',
    );

    // Verify Discovery tab still shows the original valid User-Agent translation (not overwritten)
    await page.getByTestId('tab-discovery').click();
    await expect(page.getByTestId('opportunity-card-real-one-story')).toContainText(
      'One Story — 用户 Agent 精译版',
    );

    // Revert back to built-in curated translation
    await page.getByTestId('tab-translator').click();
    await page.getByTestId('translator-revert-btn').click();
    await expect(page.getByTestId('translator-active-source')).toContainText('内置精校中文');
    await expect(page.getByTestId('translator-saved-count')).toContainText('0');
  });

  test('starts cleanly with corrupt localStorage entries, falls back on stale Agent translation without deleting it, and recovers on fresh re-import', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.addInitScript(() => {
      window.localStorage.setItem('wavehunter.locale.v1', 'zh-CN');
      window.localStorage.setItem(
        'wavehunter.userAgentTranslations.v1',
        JSON.stringify({
          version: 1,
          entries: {
            'real-one-story': { title: 'Only title — corrupt record without evidenceExcerpts' },
            'real-uncanny-magazine': {
              opportunityId: 'real-uncanny-magazine',
              locale: 'zh-CN',
              title: '过期 Uncanny 译文（不应作为主内容展示）',
              submissionRequirementsSummary: '过期摘要（不应展示）',
              rightsSummary: '过期版权（不应展示）',
              evidenceExcerpts: { 'ev-uncanny-status': '过期证据（不应展示）' },
              sourceKind: 'user_agent',
              translatorAgent: 'Stale-Agent',
              translatedAt: '2026-12-22T14:00:00Z',
              sourceFingerprint: 'fp-00000000',
            },
          },
        }),
      );
    });

    await page.goto('/');
    // Corrupt real-one-story was safely skipped -> renders built-in curated ZH without crash
    await page.getByTestId('opportunity-card-real-one-story').click();
    await expect(page.getByTestId('detail-title')).toContainText('One Story — 文学短篇小说');

    // Stale real-uncanny-magazine MUST fall back to curated ZH (never show stale text) while surfacing stale warning
    await page.getByTestId('opportunity-card-real-uncanny-magazine').click();
    const detailPanel = page.locator('section.detail');
    await expect(page.getByTestId('detail-title')).not.toContainText('过期 Uncanny 译文');
    await expect(page.getByTestId('detail-title')).toContainText('Uncanny Magazine');
    await expect(detailPanel.getByTestId('translation-source-badge')).toContainText('内置精校中文');
    await expect(detailPanel.getByTestId('translation-stale-badge')).toBeVisible();
    await expect(page.getByTestId('detail-stale-fallback-notice')).toBeVisible();

    // Saved stale record MUST still be preserved in Agent Translator (not auto-deleted)
    await page.getByTestId('detail-translate-with-agent').click();
    await expect(page.getByTestId('translator-saved-count')).toContainText('1');
    await expect(page.getByTestId('translator-revert-btn')).toBeVisible();

    // Re-importing a fresh valid translation restores active Agent ZH and clears stale badge
    const promptText = await page.getByTestId('translator-prompt-preview').inputValue();
    const fpMatch = promptText.match(/"sourceFingerprint":\s*"(fp-[0-9a-f]+)"/);
    expect(fpMatch).not.toBeNull();
    const liveFp = fpMatch![1]!;
    const urlMatch = promptText.match(/"sourceUrl":\s*"([^"]+)"/);
    expect(urlMatch).not.toBeNull();
    const canonicalUrl = urlMatch![1]!;

    await page.getByTestId('translator-import-textarea').fill(
      JSON.stringify({
        schema: 'wavehunter-opportunity-translation/v1',
        opportunityId: 'real-uncanny-magazine',
        locale: 'zh-CN',
        sourceUrl: canonicalUrl,
        sourceFingerprint: liveFp,
        translatorAgent: 'Recovered-Fresh-Agent',
        translatedAt: '2026-12-22T23:05:00Z',
        manuscriptTextIncluded: false,
        translation: {
          title: 'Uncanny — 最新重新导入译文',
          submissionRequirementsSummary: '最新投稿摘要',
          rightsSummary: '最新版权摘要',
          evidenceExcerpts: {},
        },
      }),
    );
    await page.getByTestId('translator-import-submit').click();
    await expect(page.getByTestId('translator-import-success')).toBeVisible();

    await page.getByTestId('tab-discovery').click();
    await expect(page.getByTestId('detail-title')).toContainText('Uncanny — 最新重新导入译文');
    await expect(detailPanel.getByTestId('translation-source-badge')).toContainText('Agent 译文');
    await expect(detailPanel.getByTestId('translation-stale-badge')).toHaveCount(0);
    expect(pageErrors).toEqual([]);
  });

  test('requires explicit pre-send confirmation for External BYOK and resets on text or endpoint edit', async ({
    page,
  }) => {
    let byokRequestCount = 0;
    let lastAuthHeader = '';

    await page.route('http://localhost:11434/v1/chat/completions', async (route) => {
      byokRequestCount += 1;
      lastAuthHeader = route.request().headers()['authorization'] ?? '';
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          choices: [{ message: { content: '中文解读：支持一稿多投，无审稿费。' } }],
        }),
      });
    });

    await page.goto('/');
    await page.getByTestId('tab-translator').click();
    await page.getByTestId('translator-mode-external').click();

    await page.getByTestId('translator-byok-key').fill('sk-local-e2e-test-key');
    await page
      .getByTestId('translator-external-text')
      .fill('Official guidelines: simultaneous submissions welcome, no reading fee.');

    // Preview and confirmation box must appear; send button must stay disabled until confirmed
    await expect(page.getByTestId('external-byok-confirm-box')).toBeVisible();
    await expect(page.getByTestId('external-byok-preview')).toContainText(
      'Official guidelines: simultaneous submissions welcome',
    );
    await expect(page.getByTestId('translator-external-run')).toBeDisabled();
    expect(byokRequestCount).toBe(0);

    // Check confirmation -> send enabled
    await page.getByTestId('external-byok-confirm-checkbox').check();
    await expect(page.getByTestId('translator-external-run')).toBeEnabled();

    // Edit pasted text -> confirmation MUST invalidate immediately
    await page
      .getByTestId('translator-external-text')
      .fill('Updated guidelines: 4,000 word maximum, free online submission.');
    await expect(page.getByTestId('external-byok-confirm-checkbox')).not.toBeChecked();
    await expect(page.getByTestId('translator-external-run')).toBeDisabled();
    expect(byokRequestCount).toBe(0);

    // Re-confirm, then change BYOK endpoint -> confirmation MUST also invalidate immediately
    await page.getByTestId('external-byok-confirm-checkbox').check();
    await expect(page.getByTestId('translator-external-run')).toBeEnabled();
    await page
      .getByTestId('translator-byok-url')
      .fill('http://127.0.0.1:11434/v1/chat/completions');
    await expect(page.getByTestId('external-byok-confirm-checkbox')).not.toBeChecked();
    await expect(page.getByTestId('translator-external-run')).toBeDisabled();
    expect(byokRequestCount).toBe(0);

    // Restore mocked localhost endpoint, confirm updated text -> send executes once with Authorization header
    await page
      .getByTestId('translator-byok-url')
      .fill('http://localhost:11434/v1/chat/completions');
    await page.getByTestId('external-byok-confirm-checkbox').check();
    await page.getByTestId('translator-external-run').click();

    await expect(page.getByTestId('translator-external-result')).toContainText(
      '中文解读：支持一稿多投，无审稿费。',
    );
    expect(byokRequestCount).toBe(1);
    expect(lastAuthHeader).toBe('Bearer sk-local-e2e-test-key');
  });
});
