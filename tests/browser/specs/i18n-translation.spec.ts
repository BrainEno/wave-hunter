import { expect, test } from '@playwright/test';

test.describe('Bilingual i18n (EN / 简体中文) & Agent Translator Hub', () => {
  test('switches between EN and 简体中文, persists locale, and shows side-by-side English original', async ({
    page,
  }) => {
    await page.goto('/');

    // Default locale is English
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByTestId('tab-translator')).toContainText('Agent Translator');

    // Switch to Simplified Chinese
    await page.getByTestId('lang-toggle-zh').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
    await expect(page.getByTestId('tab-translator')).toContainText('Agent 翻译助手');
    await expect(page.getByTestId('real-catalog-banner')).toContainText('真实英文文学出版物机会');

    // Open a real publisher opportunity and verify curated Chinese + bilingual original toggle
    await page.getByTestId('opportunity-card-real-one-story').click();
    await expect(page.getByTestId('detail-title')).toContainText('One Story — 文学短篇小说');
    await expect(page.getByTestId('translation-source-badge').first()).toContainText(
      '内置精校中文',
    );

    await page.getByTestId('detail-toggle-original-en').click();
    await expect(page.getByTestId('detail-original-en-summary')).toContainText(
      'Open until the submission cap is reached',
    );

    // Reload page and confirm zh-CN persists via localStorage
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
    await expect(page.getByTestId('tab-discovery')).toContainText('发现机会');

    // Switch back to EN cleanly
    await page.getByTestId('lang-toggle-en').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByTestId('tab-discovery')).toContainText('Discovery');
  });

  test('validates, applies, and reverts a User-Agent translation package and rejects manuscript leaks', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByTestId('lang-toggle-zh').click();

    // Jump from detail view directly into Agent Translator tab
    await page.getByTestId('opportunity-card-real-one-story').click();
    await page.getByTestId('detail-translate-with-agent').click();
    await expect(page.getByTestId('agent-translator-panel')).toBeVisible();
    await expect(page.getByTestId('translator-opportunity-select')).toHaveValue('real-one-story');

    // Extract sourceFingerprint from the generated prompt preview
    const promptText = await page.getByTestId('translator-prompt-preview').inputValue();
    const fpMatch = /"sourceFingerprint":\s*"([^"]+)"/.exec(promptText);
    expect(fpMatch).not.toBeNull();
    const sourceFingerprint = fpMatch![1]!;

    // 1. Reject a payload containing manuscriptText (fail-closed privacy guard)
    const leakedPayload = JSON.stringify({
      schema: 'wavehunter-opportunity-translation/v1',
      opportunityId: 'real-one-story',
      locale: 'zh-CN',
      sourceUrl: 'https://www.one-story.com/submissions',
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

    // 2. Apply a valid User-Agent translation package
    const validPayload = JSON.stringify({
      schema: 'wavehunter-opportunity-translation/v1',
      opportunityId: 'real-one-story',
      locale: 'zh-CN',
      sourceUrl: 'https://www.one-story.com/submissions',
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

    // Verify Discovery tab now renders the User-Agent translation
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
});
