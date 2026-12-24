import { z } from 'zod';

export const AudioCaptureStateSchema = z.enum([
  'idle',
  'requesting-permission',
  'capturing',
  'stopping',
  'error',
]);

export const MicrophonePermissionStateSchema = z.enum([
  'prompt',
  'granted',
  'denied',
  'unknown',
]);

export const MicrophoneIdSchema = z.string().min(1).max(256).nullable();
