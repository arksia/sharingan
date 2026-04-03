import type { RootSelectionPayload } from '@/shared/types';

export interface PickedElement {
  element: Element;
  selection: RootSelectionPayload;
}

function formatElementLabel(element: Element): string {
  let label = element.tagName.toLowerCase();

  if (element.id) {
    label += `#${element.id}`;
  }

  const classes = Array.from(element.classList).slice(0, 2);
  if (classes.length > 0) {
    label += `.${classes.join('.')}`;
  }

  return label;
}

function buildSelectorPreview(element: Element): string {
  const parts: string[] = [];
  let current: Element | null = element;
  let depth = 0;

  while (current && depth < 4) {
    let part = current.tagName.toLowerCase();

    if (current.id) {
      part += `#${CSS.escape(current.id)}`;
      parts.unshift(part);
      break;
    }

    const classes = Array.from(current.classList).filter((className) => className.length < 32);
    if (classes[0]) {
      part += `.${CSS.escape(classes[0])}`;
    }

    parts.unshift(part);
    current = current.parentElement;
    depth += 1;
  }

  return parts.join(' > ');
}

export class ElementPicker {
  private enabled = false;
  private overlay: HTMLDivElement | null = null;
  private tooltip: HTMLDivElement | null = null;
  private currentElement: Element | null = null;
  private pickCallback: ((result: PickedElement) => void) | null = null;
  private previousCursor = '';

  private readonly handleMouseMove: (event: MouseEvent) => void;
  private readonly handleClick: (event: MouseEvent) => void;
  private readonly handleKeyDown: (event: KeyboardEvent) => void;

  constructor() {
    this.handleMouseMove = this.onMouseMove.bind(this);
    this.handleClick = this.onClick.bind(this);
    this.handleKeyDown = this.onKeyDown.bind(this);
  }

  onPick(callback: (result: PickedElement) => void): void {
    this.pickCallback = callback;
  }

  enable(): void {
    if (this.enabled) {
      return;
    }

    this.enabled = true;
    this.createOverlay();
    this.createTooltip();

    document.addEventListener('mousemove', this.handleMouseMove, true);
    document.addEventListener('click', this.handleClick, true);
    document.addEventListener('keydown', this.handleKeyDown, true);

    this.previousCursor = document.body.style.cursor;
    document.body.style.cursor = 'crosshair';
  }

  disable(): void {
    if (!this.enabled) {
      return;
    }

    this.enabled = false;

    document.removeEventListener('mousemove', this.handleMouseMove, true);
    document.removeEventListener('click', this.handleClick, true);
    document.removeEventListener('keydown', this.handleKeyDown, true);

    document.body.style.cursor = this.previousCursor;

    this.currentElement = null;
    this.overlay?.remove();
    this.overlay = null;
    this.tooltip?.remove();
    this.tooltip = null;
  }

  private createOverlay(): void {
    this.overlay = document.createElement('div');
    Object.assign(this.overlay.style, {
      position: 'fixed',
      inset: '0 auto auto 0',
      pointerEvents: 'none',
      zIndex: '2147483647',
      border: '2px solid #41b883',
      background: 'rgba(65, 184, 131, 0.12)',
      borderRadius: '4px',
      display: 'none',
    });

    document.body.appendChild(this.overlay);
  }

  private createTooltip(): void {
    this.tooltip = document.createElement('div');
    Object.assign(this.tooltip.style, {
      position: 'fixed',
      pointerEvents: 'none',
      zIndex: '2147483647',
      background: '#1f2329',
      color: '#f5f7fa',
      padding: '6px 10px',
      borderRadius: '6px',
      border: '1px solid rgba(255,255,255,0.1)',
      fontSize: '12px',
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
      display: 'none',
      maxWidth: '420px',
      wordBreak: 'break-all',
      boxShadow: '0 10px 30px rgba(0, 0, 0, 0.35)',
    });

    document.body.appendChild(this.tooltip);
  }

  private onMouseMove(event: MouseEvent): void {
    const target = document.elementFromPoint(event.clientX, event.clientY);

    if (!target || target === this.overlay || target === this.tooltip) {
      return;
    }

    if (target === document.documentElement || target === document.body) {
      this.hidePreview();
      return;
    }

    this.currentElement = target;
    this.updateOverlay(target);
    this.updateTooltip(target, event.clientX, event.clientY);
  }

  private onClick(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();

    if (!this.currentElement || !this.pickCallback) {
      return;
    }

    this.pickCallback({
      element: this.currentElement,
      selection: {
        label: formatElementLabel(this.currentElement),
        selectorPreview: buildSelectorPreview(this.currentElement),
      },
    });
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      this.disable();
    }
  }

  private hidePreview(): void {
    if (this.overlay) {
      this.overlay.style.display = 'none';
    }

    if (this.tooltip) {
      this.tooltip.style.display = 'none';
    }
  }

  private updateOverlay(element: Element): void {
    if (!this.overlay) {
      return;
    }

    const rect = element.getBoundingClientRect();

    Object.assign(this.overlay.style, {
      display: 'block',
      top: `${rect.top}px`,
      left: `${rect.left}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
    });
  }

  private updateTooltip(element: Element, x: number, y: number): void {
    if (!this.tooltip) {
      return;
    }

    this.tooltip.textContent = `${formatElementLabel(element)} · ${Math.round(
      element.getBoundingClientRect().width
    )}×${Math.round(element.getBoundingClientRect().height)}`;

    this.tooltip.style.display = 'block';

    const rect = this.tooltip.getBoundingClientRect();
    const left = x + rect.width + 18 > window.innerWidth ? x - rect.width - 16 : x + 16;
    const top = y + rect.height + 18 > window.innerHeight ? y - rect.height - 16 : y + 16;

    Object.assign(this.tooltip.style, {
      left: `${Math.max(8, left)}px`,
      top: `${Math.max(8, top)}px`,
    });
  }
}
