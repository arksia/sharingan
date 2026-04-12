import { describe, expect, it } from 'vitest';
import {
  createTranslator,
  formatPhaseLabel,
  formatSessionStatus,
  resolveLocale,
} from './i18n';
import { RECORDER_WORKSPACE_PHASE } from './session-phase';

describe('i18n', () => {
  it('resolves supported locales from browser language strings', () => {
    expect(resolveLocale('zh-CN')).toBe('zh-CN');
    expect(resolveLocale('zh-TW')).toBe('zh-CN');
    expect(resolveLocale('en-US')).toBe('en');
    expect(resolveLocale(undefined)).toBe('en');
  });

  it('formats known phase and status labels through the translator', () => {
    const translator = createTranslator('zh-CN');

    expect(formatPhaseLabel(RECORDER_WORKSPACE_PHASE, translator)).toBe('录制工作区');
    expect(formatSessionStatus('recording', translator)).toBe('记录中');
    expect(formatSessionStatus('idle', translator)).toBe('空闲');
  });

  it('exposes recording window workspace copy for the new UI model', () => {
    const zhTranslator = createTranslator('zh-CN');
    const enTranslator = createTranslator('en');

    expect(zhTranslator.t('sessionView.window.title')).toBe('录制窗口');
    expect(zhTranslator.t('sessionView.timeline.empty.noValuableChanges')).toBe('还没有高价值变化');
    expect(zhTranslator.t('sessionView.detail.motionType')).toBe('运动类型');
    expect(zhTranslator.t('sessionView.detail.directChanges')).toBe('直接变化');
    expect(zhTranslator.t('sessionView.detail.derivedChanges')).toBe('派生变化');
    expect(zhTranslator.t('sessionView.detail.derivedResults')).toBe('派生结果');
    expect(enTranslator.t('sessionView.timeline.causalFlow')).toBe('Causal Timeline');
    expect(enTranslator.t('sessionView.filter.selectedNode')).toBe('Selected Node');
    expect(enTranslator.t('sessionView.detail.directChanges')).toBe('Direct Changes');
    expect(enTranslator.t('sessionView.detail.derived.computedStyle')).toBe('Computed Style');
  });
});
