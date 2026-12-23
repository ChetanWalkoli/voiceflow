import { describe, expect, it, vi } from 'vitest';
import { CleanupManager } from '../../src/main/app/cleanup-manager.js';

describe('CleanupManager', () => {
  it('executes registered cleanup tasks in LIFO order', async () => {
    const manager = new CleanupManager();
    const order: string[] = [];

    manager.register('first', () => {
      order.push('first');
    });
    manager.register('second', async () => {
      await Promise.resolve();
      order.push('second');
    });
    manager.register('third', () => {
      order.push('third');
    });

    await manager.run();

    expect(order).toEqual(['third', 'second', 'first']);
    expect(manager.completed).toBe(true);
    expect(manager.size).toBe(0);
  });

  it('prevents duplicate cleanup execution', async () => {
    const manager = new CleanupManager();
    const task = vi.fn();

    manager.register('ipc', task);

    await manager.run();
    await manager.run();

    expect(task).toHaveBeenCalledTimes(1);
  });

  it('continues executing remaining tasks when one task throws', async () => {
    const manager = new CleanupManager();
    const survivingTask = vi.fn();

    manager.register('surviving', survivingTask);
    manager.register('failing', () => {
      throw new Error('boom');
    });

    await expect(manager.run()).resolves.toBeUndefined();
    expect(survivingTask).toHaveBeenCalledTimes(1);
    expect(manager.completed).toBe(true);
  });

  it('ignores tasks registered after cleanup has completed', async () => {
    const manager = new CleanupManager();
    await manager.run();

    manager.register('late', vi.fn());

    expect(manager.size).toBe(0);
  });
});
