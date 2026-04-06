import { describe, expect, it } from 'vitest';
import {
  createTranslator,
  formatPhaseLabel,
  formatSessionStatus,
  resolveLocale,
} from './i18n';

describe('i18n', () => {
  it('resolves supported locales from browser language strings', () => {
    expect(resolveLocale('zh-CN')).toBe('zh-CN');
    expect(resolveLocale('zh-TW')).toBe('zh-CN');
    expect(resolveLocale('en-US')).toBe('en');
    expect(resolveLocale(undefined)).toBe('en');
  });

  it('formats known phase and status labels through the translator', () => {
    const translator = createTranslator('zh-CN');

    expect(formatPhaseLabel('Milestone 3 async context propagation', translator)).toBe(
      '里程碑 3 异步上下文传播'
    );
    expect(formatPhaseLabel('Milestone 4 mutation attribution foundation', translator)).toBe(
      '里程碑 4 DOM mutation 归因基础'
    );
    expect(formatPhaseLabel('Milestone 5 style causality foundation', translator)).toBe(
      '里程碑 5 样式因果基础'
    );
    expect(formatPhaseLabel('Milestone 6 computed style diff foundation', translator)).toBe(
      '里程碑 6 computed style diff 基础'
    );
    expect(formatPhaseLabel('Milestone 7 stylesheet rule causality foundation', translator)).toBe(
      '里程碑 7 样式规则因果基础'
    );
    expect(formatSessionStatus('recording', translator)).toBe('记录中');
    expect(formatSessionStatus('idle', translator)).toBe('空闲');
  });

  it('exposes recording window workspace copy for the new UI model', () => {
    const zhTranslator = createTranslator('zh-CN');
    const enTranslator = createTranslator('en');

    expect(zhTranslator.t('sessionView.window.title')).toBe('录制窗口');
    expect(zhTranslator.t('sessionView.timeline.empty.noValuableChanges')).toBe('还没有高价值变化');
    expect(zhTranslator.t('sessionView.detail.motionType')).toBe('运动类型');
    expect(enTranslator.t('sessionView.timeline.visibleChanges')).toBe('Visible Changes');
    expect(enTranslator.t('sessionView.filter.selectedNode')).toBe('Selected Node');
  });
});
