/**
 * 元素选择器 - 允许用户在页面上选择目标元素
 */
export class ElementSelector {
  private enabled = false;
  private overlay: HTMLDivElement | null = null;
  private tooltip: HTMLDivElement | null = null;
  private currentElement: Element | null = null;
  private selectCallback: ((element: Element) => void) | null = null;

  // 事件处理器引用（用于移除监听）
  private handleMouseMove: (e: MouseEvent) => void;
  private handleClick: (e: MouseEvent) => void;
  private handleKeyDown: (e: KeyboardEvent) => void;

  constructor() {
    this.handleMouseMove = this.onMouseMove.bind(this);
    this.handleClick = this.onClick.bind(this);
    this.handleKeyDown = this.onKeyDown.bind(this);
  }

  /**
   * 设置选择回调
   */
  onSelect(callback: (element: Element) => void): void {
    this.selectCallback = callback;
  }

  /**
   * 启用选择模式
   */
  enable(): void {
    if (this.enabled) return;
    this.enabled = true;

    // 创建高亮遮罩
    this.createOverlay();
    this.createTooltip();

    // 添加事件监听
    document.addEventListener('mousemove', this.handleMouseMove, true);
    document.addEventListener('click', this.handleClick, true);
    document.addEventListener('keydown', this.handleKeyDown, true);

    // 修改鼠标样式
    document.body.style.cursor = 'crosshair';

    console.log('[Sharingan] Element selection mode enabled');
  }

  /**
   * 禁用选择模式
   */
  disable(): void {
    if (!this.enabled) return;
    this.enabled = false;

    // 移除事件监听
    document.removeEventListener('mousemove', this.handleMouseMove, true);
    document.removeEventListener('click', this.handleClick, true);
    document.removeEventListener('keydown', this.handleKeyDown, true);

    // 清理 UI
    this.removeOverlay();
    this.removeTooltip();

    // 恢复鼠标样式
    document.body.style.cursor = '';

    this.currentElement = null;

    console.log('[Sharingan] Element selection mode disabled');
  }

  /**
   * 创建高亮遮罩
   */
  private createOverlay(): void {
    this.overlay = document.createElement('div');
    this.overlay.id = 'sharingan-selector-overlay';
    Object.assign(this.overlay.style, {
      position: 'fixed',
      pointerEvents: 'none',
      zIndex: '2147483647',
      border: '2px solid #dc2626',
      backgroundColor: 'rgba(220, 38, 38, 0.1)',
      borderRadius: '2px',
      transition: 'all 0.1s ease-out',
      display: 'none',
    });
    document.body.appendChild(this.overlay);
  }

  /**
   * 创建信息提示框
   */
  private createTooltip(): void {
    this.tooltip = document.createElement('div');
    this.tooltip.id = 'sharingan-selector-tooltip';
    Object.assign(this.tooltip.style, {
      position: 'fixed',
      pointerEvents: 'none',
      zIndex: '2147483647',
      backgroundColor: '#1a1a2e',
      color: '#fff',
      padding: '6px 10px',
      borderRadius: '4px',
      fontSize: '12px',
      fontFamily: 'monospace',
      boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
      display: 'none',
      maxWidth: '400px',
      wordBreak: 'break-all',
    });
    document.body.appendChild(this.tooltip);
  }

  /**
   * 移除高亮遮罩
   */
  private removeOverlay(): void {
    if (this.overlay) {
      this.overlay.remove();
      this.overlay = null;
    }
  }

  /**
   * 移除信息提示框
   */
  private removeTooltip(): void {
    if (this.tooltip) {
      this.tooltip.remove();
      this.tooltip = null;
    }
  }

  /**
   * 鼠标移动事件处理
   */
  private onMouseMove(e: MouseEvent): void {
    const target = document.elementFromPoint(e.clientX, e.clientY);
    
    // 忽略我们自己的 UI 元素
    if (!target || target === this.overlay || target === this.tooltip) {
      return;
    }

    // 忽略 html 和 body
    if (target === document.documentElement || target === document.body) {
      this.hideHighlight();
      return;
    }

    this.currentElement = target;
    this.updateHighlight(target);
    this.updateTooltip(target, e.clientX, e.clientY);
  }

  /**
   * 点击事件处理
   */
  private onClick(e: MouseEvent): void {
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();

    if (this.currentElement && this.selectCallback) {
      this.selectCallback(this.currentElement);
    }
  }

  /**
   * 键盘事件处理
   */
  private onKeyDown(e: KeyboardEvent): void {
    // ESC 键取消选择
    if (e.key === 'Escape') {
      this.disable();
    }
  }

  /**
   * 更新高亮位置
   */
  private updateHighlight(element: Element): void {
    if (!this.overlay) return;

    const rect = element.getBoundingClientRect();
    
    Object.assign(this.overlay.style, {
      display: 'block',
      top: `${rect.top}px`,
      left: `${rect.left}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
    });
  }

  /**
   * 隐藏高亮
   */
  private hideHighlight(): void {
    if (this.overlay) {
      this.overlay.style.display = 'none';
    }
    if (this.tooltip) {
      this.tooltip.style.display = 'none';
    }
  }

  /**
   * 更新提示框
   */
  private updateTooltip(element: Element, x: number, y: number): void {
    if (!this.tooltip) return;

    // 构建元素信息
    let info = element.tagName.toLowerCase();
    if (element.id) {
      info += `#${element.id}`;
    }
    if (element.classList.length > 0) {
      info += `.${Array.from(element.classList).slice(0, 3).join('.')}`;
    }

    // 添加尺寸信息
    const rect = element.getBoundingClientRect();
    info += ` (${Math.round(rect.width)}×${Math.round(rect.height)})`;

    this.tooltip.textContent = info;

    // 计算提示框位置（避免超出视口）
    const tooltipRect = this.tooltip.getBoundingClientRect();
    let left = x + 15;
    let top = y + 15;

    if (left + tooltipRect.width > window.innerWidth) {
      left = x - tooltipRect.width - 15;
    }
    if (top + tooltipRect.height > window.innerHeight) {
      top = y - tooltipRect.height - 15;
    }

    Object.assign(this.tooltip.style, {
      display: 'block',
      left: `${left}px`,
      top: `${top}px`,
    });
  }
}
