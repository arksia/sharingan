import type { NodeRegistry } from '../core/node-registry';
import type { ObservedScope } from '../core/observed-scope';
import type { RuntimeContextTracker } from '../core/runtime-context';

export interface MotionEvidence {
  kind: 'motion';
  motionType: 'transition' | 'animation';
  timestamp: number;
  targetNodeId: string;
  rootEventId?: string;
  contextId?: string;
  trigger: 'transitionrun' | 'animationstart';
  properties?: string[];
  durations: string[];
  delays: string[];
  timingFunctions?: string[];
  animationName?: string;
  iterationCount?: string;
  fillMode?: string;
}

export interface MotionProbeRuntime {
  recordMotionEvidence(activationToken: string, evidence: MotionEvidence): void;
}

export interface MotionProbe {
  installRootListeners(target: Document | ShadowRoot): void;
  uninstallRootListeners(target: Document | ShadowRoot): void;
}

function splitCommaSeparatedValue(value: string | null | undefined): string[] {
  if (!value) {
    return [];
  }

  return value
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

function getMotionAttribution(
  activationToken: string,
  runtimeContextTracker: RuntimeContextTracker
): { rootEventId?: string; contextId?: string } {
  const attribution = runtimeContextTracker.getCurrentStyleAttribution();
  if (!attribution || attribution.activationToken !== activationToken) {
    return {};
  }

  return {
    rootEventId: attribution.rootEventId,
    contextId: attribution.contextId,
  };
}

export function createMotionProbe({
  getActiveActivationToken,
  nodeRegistry,
  observedScope,
  runtime,
  runtimeContextTracker,
  targetWindow,
}: {
  getActiveActivationToken: () => string | null;
  nodeRegistry: NodeRegistry;
  observedScope: ObservedScope;
  runtime: MotionProbeRuntime;
  runtimeContextTracker: RuntimeContextTracker;
  targetWindow: Window;
}): MotionProbe {
  const installedTargets = new Set<Document | ShadowRoot>();

  const recordTransition = (event: Event): void => {
    const activationToken = getActiveActivationToken();
    const target = event.target;
    if (!activationToken || !(target instanceof Element) || !observedScope.isNodeInObservedScope(target)) {
      return;
    }

    const computedStyle = targetWindow.getComputedStyle(target) as CSSStyleDeclaration & {
      transitionDelay?: string;
      transitionDuration?: string;
      transitionProperty?: string;
      transitionTimingFunction?: string;
    };
    const { contextId, rootEventId } = getMotionAttribution(activationToken, runtimeContextTracker);

    runtime.recordMotionEvidence(activationToken, {
      kind: 'motion',
      motionType: 'transition',
      timestamp: Date.now(),
      targetNodeId: nodeRegistry.getNodeId(target),
      rootEventId,
      contextId,
      trigger: 'transitionrun',
      properties: splitCommaSeparatedValue(computedStyle.transitionProperty ?? ''),
      durations: splitCommaSeparatedValue(computedStyle.transitionDuration ?? ''),
      delays: splitCommaSeparatedValue(computedStyle.transitionDelay ?? ''),
      timingFunctions: splitCommaSeparatedValue(computedStyle.transitionTimingFunction ?? ''),
    });
  };

  const recordAnimation = (event: Event): void => {
    const activationToken = getActiveActivationToken();
    const target = event.target;
    if (!activationToken || !(target instanceof Element) || !observedScope.isNodeInObservedScope(target)) {
      return;
    }

    const computedStyle = targetWindow.getComputedStyle(target) as CSSStyleDeclaration & {
      animationDelay?: string;
      animationDuration?: string;
      animationFillMode?: string;
      animationIterationCount?: string;
      animationName?: string;
    };
    const animationEvent = event as Event & { animationName?: string };
    const { contextId, rootEventId } = getMotionAttribution(activationToken, runtimeContextTracker);

    runtime.recordMotionEvidence(activationToken, {
      kind: 'motion',
      motionType: 'animation',
      timestamp: Date.now(),
      targetNodeId: nodeRegistry.getNodeId(target),
      rootEventId,
      contextId,
      trigger: 'animationstart',
      animationName: animationEvent.animationName ?? computedStyle.animationName ?? undefined,
      durations: splitCommaSeparatedValue(computedStyle.animationDuration ?? ''),
      delays: splitCommaSeparatedValue(computedStyle.animationDelay ?? ''),
      iterationCount: computedStyle.animationIterationCount ?? undefined,
      fillMode: computedStyle.animationFillMode ?? undefined,
    });
  };

  return {
    installRootListeners(target): void {
      if (installedTargets.has(target)) {
        return;
      }

      target.addEventListener('transitionrun', recordTransition, true);
      target.addEventListener('animationstart', recordAnimation, true);
      installedTargets.add(target);
    },

    uninstallRootListeners(target): void {
      if (!installedTargets.has(target)) {
        return;
      }

      target.removeEventListener('transitionrun', recordTransition, true);
      target.removeEventListener('animationstart', recordAnimation, true);
      installedTargets.delete(target);
    },
  };
}
