/**
 * Non-invasive bilingual localizer for the pinned upstream nsDeploy browser
 * runtime DOM (`public/runtime/` remains 100% untouched).
 *
 * Uses a WeakMap to preserve exact original English strings so toggling
 * `en <-> zh-CN` is completely lossless and reversible.
 */

import type { Locale } from '../i18n/types';

const EXACT_ZH_MAP: Readonly<Record<string, string>> = {
  'WaveHunter Opportunity Discovery': 'WaveHunter 征稿机会发现',
  'API key required': '需要 API 密钥',
  'LLM configured — awaiting verification': '模型已配置 — 等待首次验证',
  '⚠ MOCK LLM — no real model': '⚠ 模拟模型 — 非真实推理',
  '⚙ Developer': '⚙ 开发者追踪',
  Developer: '开发者追踪',
  '⚙ AI model settings': '⚙ AI 模型设置',
  'AI model settings': 'AI 模型设置',
  'Saved setup': '已保存配置',
  'Custom / unsaved': '自定义 / 未保存',
  "Don't have an API key?": '还没有 API 密钥？',
  'An API key is a private code from an AI provider. It lets this page use that provider for you; it is not your password.':
    'API 密钥是 AI 服务商提供的私有凭证，仅用于让本页面代你调用该服务商接口，并非你的账号密码。',
  'What is an API key and how do I get one?': '什么是 API 密钥？如何获取？',
  'Choose a provider below and create a key. Its recommended settings will be filled in for you.':
    '在下方任选一家服务商创建密钥，系统会自动为你填入推荐参数。',
  'Free tier': '免费额度',
  'Billing may be required': '可能需要绑卡计费',
  'Free tiers have usage limits and may vary by region. Other providers may require billing.':
    '免费额度存在频次与地区限制；部分服务商可能需要开通计费。',
  'API key': 'API 密钥',
  'Paste your API key': '粘贴你的 API 密钥',
  'Save and start': '保存并启动',
  'Advanced settings (optional)': '高级设置（可选）',
  'Setup name (optional)': '配置名称（可选）',
  'Local model, Google AI Studio, Groq': '本地模型、Google AI Studio、Groq',
  'Model (optional)': '模型名称（可选）',
  "Uses this site's model": '使用本站点默认模型',
  'Provider URL (optional)': '服务商接口地址（可选）',
  'Uses the configured default': '使用默认配置地址',
  'Save setup': '保存配置',
  'Delete setup': '删除配置',
  'Agents working for you': '正在为你工作的智能体',
  'AGENTS WORKING FOR YOU': '正在为你工作的智能体',
  'your concierge': '你的投稿向导',
  'Ready when you are.': '已就绪，随时可开始。',
  'Type a request…': '输入请求…',
  Send: '发送',
  'New chat': '新对话',
  'Agent graph & origins': '智能体拓扑与源站',
  'Execution log': '执行日志',
  'Export JSON': '导出 JSON',
  'No website actions connected': '未连接站点操作',
  'Ask me anything to see the web of agents in action.': '输入请求即可查看多智能体网络协同运行。',
  'Saved setups are kept in this browser for this site.':
    '已保存的配置仅存储于当前浏览器的本站点本地空间。',
  'Saved setups are kept in this browser and mirrored to a local cookie, so they follow nsDeploy across localhost ports.':
    '已保存的配置仅保存在本机浏览器中（并同步至本地 Cookie 以便跨本地端口复用）。',
};

const PATTERN_ZH_RULES: readonly (readonly [RegExp, (...args: string[]) => string])[] = [
  [/^(\d+)\s+website actions? connected$/i, (_m, n) => `已连接 ${n} 项站点操作`],
  [/^(\d+)\s+events?$/i, (_m, n) => `${n} 条事件`],
  [/^Saved setup "(.+)"\.$/i, (_m, name) => `已保存配置「${name}」。`],
  [/^Saved setup "(.+)"\. Reloading\.\.\.$/i, (_m, name) => `已保存配置「${name}」，正在重新加载…`],
  [
    /^To start, add an AI provider key\..*$/is,
    () =>
      '开始前请先添加 AI 服务商密钥：展开「⚙ AI 模型设置」，任选一家服务商创建密钥并粘贴至「API 密钥」输入框，然后点击「保存并启动」。密钥仅保存在当前浏览器中。',
  ],
];

export function translateNsDeployText(original: string, locale: Locale): string {
  if (locale !== 'zh-CN') return original;
  const trimmed = original.trim();
  if (!trimmed) return original;

  const leading = original.slice(0, original.indexOf(trimmed));
  const trailing = original.slice(original.indexOf(trimmed) + trimmed.length);

  const exact = EXACT_ZH_MAP[trimmed];
  if (exact !== undefined) {
    return `${leading}${exact}${trailing}`;
  }

  // Handle multi-paragraph welcome message combining title + setup instructions
  if (trimmed.includes('\n\n')) {
    const parts = trimmed.split('\n\n').map((part) => translateNsDeployText(part, locale));
    const joined = parts.join('\n\n');
    if (joined !== trimmed) {
      return `${leading}${joined}${trailing}`;
    }
  }

  for (const [pattern, replacer] of PATTERN_ZH_RULES) {
    if (pattern.test(trimmed)) {
      return `${leading}${trimmed.replace(pattern, replacer)}${trailing}`;
    }
  }

  return original;
}

const originalTextByNode = new WeakMap<Text, string>();
const originalPlaceholderByEl = new WeakMap<HTMLElement, string>();
const originalTitleByEl = new WeakMap<HTMLElement, string>();

function applyLocalizationPass(root: HTMLElement, locale: Locale): void {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node !== null) {
    const textNode = node as Text;
    const parentTag = textNode.parentElement?.tagName;
    if (
      parentTag !== 'SCRIPT' &&
      parentTag !== 'STYLE' &&
      parentTag !== 'CODE' &&
      parentTag !== 'PRE'
    ) {
      const current = textNode.nodeValue ?? '';
      let original = originalTextByNode.get(textNode);
      if (original === undefined) {
        original = current;
        originalTextByNode.set(textNode, original);
      } else if (
        locale === 'zh-CN' &&
        current !== translateNsDeployText(original, 'zh-CN') &&
        current !== original
      ) {
        // Upstream runtime updated this text node dynamically (e.g. "0 events" -> "3 events")
        original = current;
        originalTextByNode.set(textNode, original);
      }

      const next = locale === 'zh-CN' ? translateNsDeployText(original, 'zh-CN') : original;
      if (textNode.nodeValue !== next) {
        textNode.nodeValue = next;
      }
    }
    node = walker.nextNode();
  }

  const elements = root.querySelectorAll<HTMLElement>('[placeholder], [title]');
  for (const el of elements) {
    const placeholder = el.getAttribute('placeholder');
    if (placeholder !== null) {
      let orig = originalPlaceholderByEl.get(el);
      if (orig === undefined) {
        orig = placeholder;
        originalPlaceholderByEl.set(el, orig);
      }
      const next = locale === 'zh-CN' ? translateNsDeployText(orig, 'zh-CN') : orig;
      if (placeholder !== next) {
        el.setAttribute('placeholder', next);
      }
    }

    const title = el.getAttribute('title');
    if (title !== null) {
      let orig = originalTitleByEl.get(el);
      if (orig === undefined) {
        orig = title;
        originalTitleByEl.set(el, orig);
      }
      const next = locale === 'zh-CN' ? translateNsDeployText(orig, 'zh-CN') : orig;
      if (title !== next) {
        el.setAttribute('title', next);
      }
    }
  }
}

export function attachNsDeployLocalizer(root: HTMLElement, locale: Locale): () => void {
  let applying = false;
  const run = (): void => {
    if (applying) return;
    applying = true;
    try {
      applyLocalizationPass(root, locale);
    } finally {
      applying = false;
    }
  };

  run();

  const observer = new MutationObserver(() => {
    run();
  });
  observer.observe(root, {
    childList: true,
    subtree: true,
    characterData: true,
  });

  return () => {
    observer.disconnect();
  };
}
