export type AudioCaptureState =
  | 'idle'
  | 'requesting-permission'
  | 'capturing'
  | 'stopping'
  | 'error';

export type MicrophonePermissionState = 'prompt' | 'granted' | 'denied' | 'unknown';

export interface AudioInputDevice {
  readonly deviceId: string;
  readonly label: string;
  readonly isDefault: boolean;
}

export interface AudioChunk {
  readonly data: Int16Array;
  readonly sampleRate: number;
  readonly channels: 1;
  readonly timestampMs: number;
}
