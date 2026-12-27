import { EventEmitter } from 'node:events';
import type { ChildProcess } from 'node:child_process';
import { describe, expect, it, vi } from 'vitest';
import {
  WhisperProcessManager,
  type SpawnImpl,
} from '../../src/main/services/speech/whisper/whisper-process-manager.js';

function createMockChildProcess() {
  const proc = Object.assign(new EventEmitter(), {
    stdout: new EventEmitter(),
    stderr: new EventEmitter(),
    kill: vi.fn(() => true),
  });
  return proc as unknown as ChildProcess & {
    stdout: EventEmitter;
    stderr: EventEmitter;
    kill: ReturnType<typeof vi.fn>;
  };
}

describe('WhisperProcessManager', () => {
  it('spawns whisper-cli.exe with shell:false and resolves trimmed stdout', async () => {
    const mockProc = createMockChildProcess();
    const spawnImpl = vi.fn(() => mockProc) as unknown as SpawnImpl;
    const manager = new WhisperProcessManager(spawnImpl);

    const promise = manager.transcribe({
      binaryPath: 'C:\\bin\\whisper-cli.exe',
      modelPath: 'C:\\models\\ggml-base.bin',
      wavFilePath: 'C:\\temp\\input.wav',
      language: 'hi',
    });

    expect(spawnImpl).toHaveBeenCalledWith(
      'C:\\bin\\whisper-cli.exe',
      ['-m', 'C:\\models\\ggml-base.bin', '-f', 'C:\\temp\\input.wav', '-l', 'hi', '-nt', '-np'],
      { shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    expect(manager.isRunning()).toBe(true);

    mockProc.stdout.emit('data', Buffer.from('  नमस्ते दुनिया  '));
    mockProc.emit('close', 0);

    await expect(promise).resolves.toBe('नमस्ते दुनिया');
    expect(manager.isRunning()).toBe(false);
  });

  it('prevents duplicate concurrent processes and handles non-zero exit', async () => {
    const mockProc = createMockChildProcess();
    const spawnImpl = vi.fn(() => mockProc) as unknown as SpawnImpl;
    const manager = new WhisperProcessManager(spawnImpl);

    const first = manager.transcribe({
      binaryPath: 'whisper-cli.exe',
      modelPath: 'base.bin',
      wavFilePath: 'a.wav',
      language: 'en',
    });

    await expect(
      manager.transcribe({
        binaryPath: 'whisper-cli.exe',
        modelPath: 'base.bin',
        wavFilePath: 'b.wav',
        language: 'en',
      }),
    ).rejects.toThrow('already running');

    mockProc.emit('close', 1);
    await expect(first).rejects.toThrow('exited with code 1');
  });

  it('kills process on dispose cleanly', async () => {
    const mockProc = createMockChildProcess();
    const spawnImpl = vi.fn(() => mockProc) as unknown as SpawnImpl;
    const manager = new WhisperProcessManager(spawnImpl);

    const promise = manager.transcribe({
      binaryPath: 'whisper-cli.exe',
      modelPath: 'base.bin',
      wavFilePath: 'a.wav',
      language: 'multi',
    });

    manager.dispose();
    expect(mockProc.kill).toHaveBeenCalledTimes(1);
    mockProc.emit('close', null);
    await expect(promise).rejects.toThrow();
  });

  it('passes verified --prompt argument with shell:false when vocabulary prompt is provided', async () => {
    const mockProc = createMockChildProcess();
    const spawnImpl = vi.fn(() => mockProc) as unknown as SpawnImpl;
    const manager = new WhisperProcessManager(spawnImpl);

    const promise = manager.transcribe({
      binaryPath: 'whisper-cli.exe',
      modelPath: 'base.bin',
      wavFilePath: 'a.wav',
      language: 'en',
      prompt: 'Voiceflow, TypeScript, LangGraph',
    });

    expect(spawnImpl).toHaveBeenCalledWith(
      'whisper-cli.exe',
      [
        '-m',
        'base.bin',
        '-f',
        'a.wav',
        '-l',
        'en',
        '-nt',
        '-np',
        '--prompt',
        'Voiceflow, TypeScript, LangGraph',
      ],
      { shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] },
    );

    mockProc.stdout.emit('data', Buffer.from('Voiceflow TypeScript'));
    mockProc.emit('close', 0);
    await expect(promise).resolves.toBe('Voiceflow TypeScript');
  });
});
