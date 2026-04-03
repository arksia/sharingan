import type { CSSSelector } from '@/shared/types';

/**
 * 生成元素的 CSS 选择器
 */
export function generateCSSSelector(element: Element): CSSSelector {
  // 如果有 ID，直接使用
  if (element.id) {
    return `#${CSS.escape(element.id)}`;
  }

  // 构建路径选择器
  const path: string[] = [];
  let current: Element | null = element;

  while (current && current !== document.documentElement) {
    let selector = current.tagName.toLowerCase();

    // 添加类名（取第一个有意义的类名）
    if (current.classList.length > 0) {
      const meaningfulClass = Array.from(current.classList).find(
        (cls) => !cls.startsWith('_') && cls.length < 30
      );
      if (meaningfulClass) {
        selector += `.${CSS.escape(meaningfulClass)}`;
      }
    }

    // 如果有兄弟元素，添加 nth-child
    const parent = current.parentElement;
    if (parent) {
      const siblings = Array.from(parent.children).filter(
        (child) => child.tagName === current!.tagName
      );
      if (siblings.length > 1) {
        const index = siblings.indexOf(current) + 1;
        selector += `:nth-of-type(${index})`;
      }
    }

    path.unshift(selector);
    current = current.parentElement;
  }

  return path.join(' > ');
}
