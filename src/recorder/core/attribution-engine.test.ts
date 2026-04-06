import { describe, expect, it } from 'vitest';
import { resolveAttribution } from './attribution-engine';

describe('resolveAttribution', () => {
  it('preserves direct cause ids', () => {
    expect(resolveAttribution(['event-1'], 'direct')).toEqual({
      attribution: 'direct',
      causeIds: ['event-1'],
    });
  });

  it('clears cause ids for unresolved attribution', () => {
    expect(resolveAttribution(['event-1'], 'unresolved')).toEqual({
      attribution: 'unresolved',
      causeIds: [],
    });
  });
});
