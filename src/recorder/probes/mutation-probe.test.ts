// @vitest-environment jsdom

import { describe, expect, it, vi } from 'vitest';
import { createMutationProbe, type DomChangeEvidence } from './mutation-probe';

describe('createMutationProbe', () => {
  it('normalizes mutation drafts into dom-change evidence for the runtime', () => {
    const recordDomChangeEvidence = vi.fn();

    const installMutationObserver = vi.fn();
    const probe = createMutationProbe(
      {
        activationTokenAttribute: 'data-sharingan-activation-token',
        emitter: {
          emitMutations: vi.fn(),
          emitStyleChanges: vi.fn(),
          emitComputedStyleDiffs: vi.fn(),
          emitStylesheetRuleChanges: vi.fn(),
        } as never,
        getActiveActivationToken: () => 'activation-1',
        nativeCssStyleDeclaration: CSSStyleDeclaration,
        nativeCssStyleSheet: CSSStyleSheet,
        nativeDomTokenList: DOMTokenList,
        nativeElement: Element,
        nodeRegistry: {} as never,
        observedScope: {} as never,
        runtime: {
          recordDomChangeEvidence,
        },
        runtimeContextTracker: {} as never,
        targetWindow: window,
      },
      {
        createDomInstrumentation: ({ onMutations }) => ({
          hydrateDetachedStylesheets: vi.fn(),
          install: vi.fn(),
          installMutationObserver: (...args: Parameters<typeof installMutationObserver>) => {
            installMutationObserver(...args);
            onMutations?.([
              {
                flowActivationToken: 'activation-1',
                mutation: {
                  type: 'childList',
                  timestamp: 130,
                  targetNodeKey: 'node-panel',
                  rootEventId: 'event-1',
                  contextId: 'context-2',
                  addedNodeKeys: ['node-item'],
                },
              },
            ]);
          },
          stopMutationObserver: vi.fn(),
          uninstall: vi.fn(),
        }),
      }
    );

    probe.installMutationObserver(document.body, []);

    expect(installMutationObserver).toHaveBeenCalledWith(document.body, []);
    expect(recordDomChangeEvidence).toHaveBeenCalledWith(
      'activation-1',
      {
        kind: 'dom-change',
        mutationType: 'childList',
        timestamp: 130,
        targetNodeId: 'node-panel',
        rootEventId: 'event-1',
        contextId: 'context-2',
        addedNodeIds: ['node-item'],
        removedNodeIds: [],
        attributeName: undefined,
        oldValue: undefined,
        newValue: undefined,
      } satisfies DomChangeEvidence
    );
    expect(recordDomChangeEvidence.mock.calls[0]?.[1]).not.toHaveProperty('summary');
  });
});
