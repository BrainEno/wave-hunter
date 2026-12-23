import { describe, expect, it } from 'vitest';
import { translateNsDeployText } from './nsDeployLocalizer';

describe('nsDeployLocalizer', () => {
  it('translates upstream nsDeploy chrome strings to Simplified Chinese and preserves English', () => {
    expect(translateNsDeployText('API key required', 'zh-CN')).toBe('需要 API 密钥');
    expect(translateNsDeployText('API key required', 'en')).toBe('API key required');
    expect(translateNsDeployText("Don't have an API key?", 'zh-CN')).toBe('还没有 API 密钥？');
    expect(translateNsDeployText('4 website actions connected', 'zh-CN')).toBe(
      '已连接 4 项站点操作',
    );
    expect(translateNsDeployText('0 events', 'zh-CN')).toBe('0 条事件');
    expect(translateNsDeployText('Save and start', 'zh-CN')).toBe('保存并启动');
    expect(translateNsDeployText('Agents working for you', 'zh-CN')).toBe('正在为你工作的智能体');
    expect(translateNsDeployText('your concierge', 'zh-CN')).toBe('你的投稿向导');
  });

  it('preserves leading/trailing whitespace and translates multi-paragraph welcome notices', () => {
    expect(translateNsDeployText('  Saved setup  ', 'zh-CN')).toBe('  已保存配置  ');
    const welcome =
      'WaveHunter Opportunity Discovery\n\nTo start, add an AI provider key. In ⚙ AI model settings, choose a provider.';
    const zh = translateNsDeployText(welcome, 'zh-CN');
    expect(zh).toContain('WaveHunter 征稿机会发现');
    expect(zh).toContain('开始前请先添加 AI 服务商密钥');
  });
});
