import WebSocket from 'ws';
import { logger } from '../logger.js';
import {
  buildDeepgramAuthHeaders,
  buildDeepgramListenUrl,
  DEEPGRAM_LIMITS,
} from './deepgram-config.js';
import { parseDeepgramMessage } from './deepgram-message-parser.js';
import {
  classifyDeepgramHttpStatus,
  sanitizeProviderError,
} from './speech-errors.js';
import type {
  SpeechProvider,
  SpeechProviderConnection,
  SpeechProviderConnectOptions,
} from './speech-provider.js';

export interface WebSocketLike {
  readonly readyState: number;
  readonly bufferedAmount: number;
  send: (data: Uint8Array | string) => void;
  close: (code?: number, reason?: string) => void;
  terminate: () => void;
  on: (event: string, listener: (...args: unknown[]) => void) => unknown;
  removeAllListeners: () => unknown;
}

export type WebSocketFactory = (
  url: string,
  options: { headers: Record<string, string> },
) => WebSocketLike;

const defaultSocketFactory: WebSocketFactory = (url, options) =>
  new WebSocket(url, options) as unknown as WebSocketLike;

const WS_OPEN = 1;

export class DeepgramProvider implements SpeechProvider {
  private readonly createSocket: WebSocketFactory;

  constructor(createSocket: WebSocketFactory = defaultSocketFactory) {
    this.createSocket = createSocket;
  }

  async connect(
    options: SpeechProviderConnectOptions,
  ): Promise<SpeechProviderConnection> {
    const url = buildDeepgramListenUrl(options.language, options.vocabularyTerms);
    const headers = buildDeepgramAuthHeaders(options.apiKey);

    const socket = this.createSocket(url, { headers });

    await new Promise<void>((resolve, reject) => {
      let settled = false;

      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          socket.terminate();
          reject(new Error('Deepgram connection timed out'));
        }
      }, DEEPGRAM_LIMITS.connectTimeoutMs);

      socket.on('open', () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve();
        }
      });

      socket.on('unexpected-response', (_req: unknown, res: unknown) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          const statusCode =
            res && typeof res === 'object' && 'statusCode' in res
              ? Number((res as { statusCode?: unknown }).statusCode)
              : undefined;
          socket.terminate();
          reject(new Error(classifyDeepgramHttpStatus(statusCode)));
        }
      });

      socket.on('error', (error: unknown) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(new Error(sanitizeProviderError(error)));
        }
      });
    });

    let closing = false;
    let closeResolvers: (() => void)[] = [];

    socket.on('message', (data: unknown) => {
      const text = Buffer.isBuffer(data)
        ? data.toString('utf8')
        : typeof data === 'string'
          ? data
          : String(data);

      const parsed = parseDeepgramMessage(text);
      if (parsed.kind === 'results') {
        options.callbacks.onTranscript(parsed.event);
      } else if (parsed.kind === 'error') {
        logger.warn({ providerMessage: parsed.message }, 'Deepgram error event');
        options.callbacks.onError(parsed.message);
      }
    });

    socket.on('error', (error: unknown) => {
      logger.error({ err: error }, 'Deepgram WebSocket error');
      options.callbacks.onError(sanitizeProviderError(error));
    });

    socket.on('close', (code: unknown, reason: unknown) => {
      const numericCode = typeof code === 'number' ? code : 1000;
      const reasonText = Buffer.isBuffer(reason)
        ? reason.toString('utf8')
        : typeof reason === 'string'
          ? reason
          : '';
      for (const resolver of closeResolvers) {
        resolver();
      }
      closeResolvers = [];
      options.callbacks.onClose(numericCode, reasonText);
    });

    const isOpen = () => socket.readyState === WS_OPEN;

    return {
      isOpen,
      getBufferedBytes: () => socket.bufferedAmount,
      sendAudio: (chunk: Uint8Array) => {
        if (!isOpen() || closing) {
          return false;
        }
        socket.send(chunk);
        return true;
      },
      finalizeAndClose: async (timeoutMs = DEEPGRAM_LIMITS.finalizeTimeoutMs) => {
        if (!isOpen()) {
          return;
        }
        closing = true;
        try {
          socket.send(JSON.stringify({ type: 'Finalize' }));
          socket.send(JSON.stringify({ type: 'CloseStream' }));
        } catch (error) {
          logger.warn({ err: error }, 'Failed sending Deepgram finalize messages');
        }

        await new Promise<void>((resolve) => {
          const timer = setTimeout(() => {
            if (isOpen()) {
              socket.close(1000, 'finalize-timeout');
            }
            resolve();
          }, timeoutMs);

          closeResolvers.push(() => {
            clearTimeout(timer);
            resolve();
          });
        });
      },
      forceClose: () => {
        closing = true;
        try {
          socket.removeAllListeners();
          socket.terminate();
        } catch {
          // Ignore errors during forced teardown
        }
      },
    };
  }
}
