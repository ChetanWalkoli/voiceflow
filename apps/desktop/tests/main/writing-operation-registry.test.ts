import { describe, expect, it } from 'vitest';
import type { WritingOperation } from '@voiceflow/shared-types';
import { WritingOperationRegistry } from '../../src/main/services/writing/writing-operation-registry.js';

describe('WritingOperationRegistry', () => {
  const expectedOps: readonly WritingOperation[] = [
    'grammar',
    'rewrite',
    'tone',
    'translate',
    'summarize',
    'expand',
  ];

  it('registers all six writing operations exactly once with no duplicates', () => {
    const registry = new WritingOperationRegistry();
    const list = registry.listOperations();
    const ids = list.map((op) => op.id);

    expect(ids).toHaveLength(6);
    expect(new Set(ids).size).toBe(6);
    for (const op of expectedOps) {
      expect(registry.hasOperation(op)).toBe(true);
      expect(registry.getOperationSpec(op).id).toBe(op);
    }
  });

  it('rejects unknown operation identifiers', () => {
    const registry = new WritingOperationRegistry();
    expect(registry.hasOperation('shell-exec')).toBe(false);
    expect(registry.hasOperation('toString')).toBe(false);
  });
});
