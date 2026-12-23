/**
 * Strongly-typed English and Simplified Chinese UI message dictionaries.
 *
 * Modularized by domain under `src/i18n/messages/*` and merged here so every
 * component enjoys full compile-time key checking and runtime parity tests.
 */

import { AGENT_WORKBENCH_EN, AGENT_WORKBENCH_ZH } from './messages/agentWorkbench';
import { CONFORMANCE_EN, CONFORMANCE_ZH } from './messages/conformance';
import { CORE_EN, CORE_ZH } from './messages/core';
import { DESIGN_EN, DESIGN_ZH } from './messages/design';
import { FEDERATION_EN, FEDERATION_ZH } from './messages/federation';
import { PREFLIGHT_EN, PREFLIGHT_ZH } from './messages/preflight';
import { RIGHTS_EN, RIGHTS_ZH } from './messages/rights';
import { STUDIO_PRO_EN, STUDIO_PRO_ZH } from './messages/studioPro';
import { TRACKER_EN, TRACKER_ZH } from './messages/tracker';
import { WORKBENCH_EN, WORKBENCH_ZH } from './messages/workbench';
import type { Locale } from './types';

export const EN_MESSAGES = {
  ...CORE_EN,
  ...WORKBENCH_EN,
  ...AGENT_WORKBENCH_EN,
  ...FEDERATION_EN,
  ...STUDIO_PRO_EN,
  ...TRACKER_EN,
  ...RIGHTS_EN,
  ...PREFLIGHT_EN,
  ...CONFORMANCE_EN,
  ...DESIGN_EN,
} as const;

export type MessageKey = keyof typeof EN_MESSAGES;

export const ZH_CN_MESSAGES: Readonly<Record<MessageKey, string>> = {
  ...CORE_ZH,
  ...WORKBENCH_ZH,
  ...AGENT_WORKBENCH_ZH,
  ...FEDERATION_ZH,
  ...STUDIO_PRO_ZH,
  ...TRACKER_ZH,
  ...RIGHTS_ZH,
  ...PREFLIGHT_ZH,
  ...CONFORMANCE_ZH,
  ...DESIGN_ZH,
};

export function translateMessage(locale: Locale, key: MessageKey): string {
  return locale === 'zh-CN' ? ZH_CN_MESSAGES[key] : EN_MESSAGES[key];
}
