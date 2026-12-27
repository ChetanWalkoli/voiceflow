import { spawn, type ChildProcess } from 'node:child_process';
import type { SpeechLanguage } from '@voiceflow/shared-types';
import { logger } from '../../logger.js';

export interface WhisperTranscribeOptions {
  readonly binaryPath: string;
  readonly modelPath: string;
  readonly wavFilePath: string;
  readonly language: SpeechLanguage;
  readonly prompt?: string;
  readonly timeoutMs?: number;
}

export type SpawnImpl = (
  command: string,
  args: readonly string[],
  options: { shell: false; windowsHide: true; stdio: ['ignore', 'pipe', 'pipe'] },
) => ChildProcess;

const DEFAULT_TRANSCRIBE_TIMEOUT_MS = 60_000;

function mapLanguageArg(language: SpeechLanguage): string {
  switch (language) {
    case 'hi':
      return 'hi';
    case 'multi':
      return 'auto';
    case 'en':
    default:
      return 'en';
  }
}

/**
 * Runs a single isolated whisper.cpp CLI invocation using shell: false, fixed
 * validated arguments, bounded timeout, and deterministic cleanup.
 */
export class WhisperProcessManager {
  private readonly spawnImpl: SpawnImpl;
  private activeProcess: ChildProcess | null = null;
  private activeTimer: ReturnType<typeof setTimeout> | null = null;
  private disposed = false;

  constructor(spawnImpl: SpawnImpl = (cmd, args, opts) => spawn(cmd, args, opts)) {
    this.spawnImpl = spawnImpl;
  }

  isRunning(): boolean {
    return this.activeProcess !== null;
  }

  async transcribe(options: WhisperTranscribeOptions): Promise<string> {
    if (this.disposed) {
      throw new Error('Whisper process manager has been disposed.');
    }

    if (this.activeProcess) {
      throw new Error('A local Whisper transcription process is already running.');
    }

    const args = [
      '-m',
      options.modelPath,
      '-f',
      options.wavFilePath,
      '-l',
      mapLanguageArg(options.language),
      '-nt', // no timestamps
      '-np', // no extra progress prints
    ];
    if (options.prompt && options.prompt.trim().length > 0) {
      args.push('--prompt', options.prompt.trim().slice(0, 200));
    }

    const timeoutMs = options.timeoutMs ?? DEFAULT_TRANSCRIBE_TIMEOUT_MS;

    return await new Promise<string>((resolve, reject) => {
      let stdout = '';
      let stderr = '';
      let settled = false;

      const finish = (err: Error | null, text?: string) => {
        if (settled) {
          return;
        }
        settled = true;
        this.clearActive();
        if (err) {
          reject(err);
        } else {
          resolve((text ?? '').trim());
        }
      };

      try {
        const proc = this.spawnImpl(options.binaryPath, args, {
          shell: false,
          windowsHide: true,
          stdio: ['ignore', 'pipe', 'pipe'],
        });
        this.activeProcess = proc;

        this.activeTimer = setTimeout(() => {
          logger.warn({ timeoutMs }, 'Whisper process timed out; terminating');
          try {
            proc.kill('SIGKILL');
          } catch {
            // Ignore kill errors on exited process
          }
          finish(new Error('Local Whisper transcription timed out.'));
        }, timeoutMs);

        proc.stdout?.on('data', (chunk: Buffer | string) => {
          stdout += chunk.toString();
        });

        proc.stderr?.on('data', (chunk: Buffer | string) => {
          stderr += chunk.toString();
        });

        proc.on('error', (error) => {
          logger.error({ err: error }, 'Whisper process failed to start');
          finish(new Error('Unable to launch whisper-cli.exe.'));
        });

        proc.on('close', (code) => {
          if (code === 0) {
            finish(null, stdout);
          } else {
            logger.warn(
              { code, stderrLength: stderr.length },
              'Whisper process exited with non-zero status',
            );
            finish(new Error(`Whisper exited with code ${String(code)}.`));
          }
        });
      } catch (error) {
        logger.error({ err: error }, 'Failed spawning Whisper process');
        finish(new Error('Unable to start local Whisper process.'));
      }
    });
  }

  stop(): void {
    const proc = this.activeProcess;
    if (proc) {
      try {
        proc.kill();
      } catch {
        // Ignore already-exited process
      }
    }
    this.clearActive();
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.stop();
  }

  private clearActive(): void {
    if (this.activeTimer) {
      clearTimeout(this.activeTimer);
      this.activeTimer = null;
    }
    this.activeProcess = null;
  }
}
