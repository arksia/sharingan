import type { ObservedRootDraft } from '@/shared/types';
export { MAIN_WORLD_MESSAGE_SOURCE, ROOT_CAPTURE_ACTIVATE_EVENT } from '@/shared/recorder-protocol';

function countNodes(root: Node): number {
  let count = 1;
  root.childNodes.forEach((child) => {
    if (child instanceof Element && child.shadowRoot) {
      count += countNodes(child.shadowRoot);
    }

    if (child.hasChildNodes()) {
      count += countNodes(child);
    }
  });

  return count;
}

function formatElementLabel(element: Element): string {
  let label = element.tagName.toLowerCase();
  if (element.id) {
    label += `#${element.id}`;
  }

  return label;
}

export function collectObservedRoots(root: Element): ObservedRootDraft[] {
  const observedRoots: ObservedRootDraft[] = [
    {
      kind: 'selected-root',
      label: formatElementLabel(root),
      nodeCount: countNodes(root),
      rootNodeKey: 'selected-root',
    },
  ];

  const queue: Element[] = [root];
  let shadowRootIndex = 0;
  while (queue.length > 0) {
    const current = queue.shift()!;

    if (current.shadowRoot) {
      shadowRootIndex += 1;
      // Only open shadow roots are observable here.
      observedRoots.push({
        kind: 'shadow-root',
        label: `${current.tagName.toLowerCase()}#shadow-root(open)`,
        nodeCount: countNodes(current.shadowRoot),
        rootNodeKey: `shadow-root-${shadowRootIndex}`,
        hostNodeKey: `shadow-host-${shadowRootIndex}`,
      });

      Array.from(current.shadowRoot.children).forEach((element) => {
        queue.push(element);
      });
    }

    Array.from(current.children).forEach((element) => {
      queue.push(element);
    });
  }

  return observedRoots;
}

export function installMainWorldRecorder(targetWindow: Window = window): void {
  const recorderWindow = targetWindow as Window & {
    __SHARINGAN_MAIN_WORLD_RECORDER__?: {
      installed: boolean;
    };
  };

  if (recorderWindow.__SHARINGAN_MAIN_WORLD_RECORDER__?.installed) {
    return;
  }

  // Keep repeated injections idempotent.
  recorderWindow.__SHARINGAN_MAIN_WORLD_RECORDER__ = { installed: true };

  targetWindow.document.addEventListener(
    'sharingan:activate-root-capture',
    (event) => {
      const countNodesInPage = (root: Node): number => {
        let count = 1;
        root.childNodes.forEach((child) => {
          if (child instanceof Element && child.shadowRoot) {
            count += countNodesInPage(child.shadowRoot);
          }

          if (child.hasChildNodes()) {
            count += countNodesInPage(child);
          }
        });

        return count;
      };

      const formatElementLabelInPage = (element: Element): string => {
        let label = element.tagName.toLowerCase();
        if (element.id) {
          label += `#${element.id}`;
        }

        return label;
      };

      const collectObservedRootsInPage = (root: Element): ObservedRootDraft[] => {
        const observedRoots: ObservedRootDraft[] = [
          {
            kind: 'selected-root',
            label: formatElementLabelInPage(root),
            nodeCount: countNodesInPage(root),
            rootNodeKey: 'selected-root',
          },
        ];

        const queue: Element[] = [root];
        let shadowRootIndex = 0;
        while (queue.length > 0) {
          const current = queue.shift();
          if (!current) {
            continue;
          }

          if (current.shadowRoot) {
            shadowRootIndex += 1;
            observedRoots.push({
              kind: 'shadow-root',
              label: `${current.tagName.toLowerCase()}#shadow-root(open)`,
              nodeCount: countNodesInPage(current.shadowRoot),
              rootNodeKey: `shadow-root-${shadowRootIndex}`,
              hostNodeKey: `shadow-host-${shadowRootIndex}`,
            });

            Array.from(current.shadowRoot.children).forEach((element) => {
              queue.push(element);
            });
          }

          Array.from(current.children).forEach((element) => {
            queue.push(element);
          });
        }

        return observedRoots;
      };

      const activatedRoot = event.target;
      const detail = (event as CustomEvent<{ activationToken?: string }>).detail;
      if (!detail?.activationToken || !(activatedRoot instanceof Element)) {
        return;
      }

      const activationToken = detail.activationToken;

      // READY confirms boot; OBSERVED_ROOTS carries the first scope snapshot.
      targetWindow.postMessage(
        {
          source: 'sharingan:main-world',
          type: 'RECORDER_READY',
          payload: {
            activationToken,
          },
        },
        '*'
      );

      targetWindow.postMessage(
        {
          source: 'sharingan:main-world',
          type: 'RECORDER_OBSERVED_ROOTS',
          payload: {
            activationToken,
            observedRoots: collectObservedRootsInPage(activatedRoot),
          },
        },
        '*'
      );
    },
    true
  );
}
