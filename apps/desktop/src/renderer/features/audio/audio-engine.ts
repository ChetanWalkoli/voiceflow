import type {
  AudioCaptureState,
  AudioChunk,
  AudioInputDevice,
  MicrophonePermissionState,
} from '@voiceflow/shared-types';
import { mapAudioError } from './audio-errors';
import {
  computeRmsLevel,
  downsampleFloat32,
  float32ToInt16,
  TARGET_SAMPLE_RATE,
} from './audio-format';

export interface AudioEngineStartOptions {
  readonly deviceId?: string | null;
  readonly onChunk?: (chunk: AudioChunk) => void;
  readonly onLevel?: (level: number) => void;
  readonly onStateChange?: (state: AudioCaptureState, error: string | null) => void;
}

export interface AudioEngineDeps {
  readonly getMediaDevices: () => MediaDevices | null;
  readonly createAudioContext: () => AudioContext;
}

const defaultDeps: AudioEngineDeps = {
  getMediaDevices: () =>
    typeof navigator !== 'undefined' && navigator.mediaDevices
      ? navigator.mediaDevices
      : null,
  createAudioContext: () => new AudioContext(),
};

/**
 * Manages microphone permission, device enumeration, live PCM16 16kHz mono
 * capture, input level metering, error recovery, and strict media cleanup.
 *
 * Raw audio is never stored to disk or sent to any external service.
 */
export class AudioEngine {
  private readonly deps: AudioEngineDeps;
  private state: AudioCaptureState = 'idle';
  private permissionState: MicrophonePermissionState = 'unknown';
  private errorMessage: string | null = null;

  private stream: MediaStream | null = null;
  private audioContext: AudioContext | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private processorNode: ScriptProcessorNode | null = null;
  private deviceChangeHandler: (() => void) | null = null;
  private activeStateListener: AudioEngineStartOptions['onStateChange'];
  private activeLevelListener: AudioEngineStartOptions['onLevel'];

  constructor(deps: Partial<AudioEngineDeps> = {}) {
    this.deps = { ...defaultDeps, ...deps };
  }

  getState(): AudioCaptureState {
    return this.state;
  }

  getPermissionState(): MicrophonePermissionState {
    return this.permissionState;
  }

  getLastError(): string | null {
    return this.errorMessage;
  }

  async requestPermission(): Promise<MicrophonePermissionState> {
    const mediaDevices = this.deps.getMediaDevices();
    if (!mediaDevices) {
      this.permissionState = 'unknown';
      this.setState('error', 'Audio capture APIs are unavailable in this environment.');
      return 'unknown';
    }

    this.setState('requesting-permission', null);

    try {
      const probeStream = await mediaDevices.getUserMedia({
        audio: true,
        video: false,
      });
      for (const track of probeStream.getTracks()) {
        track.stop();
      }
      this.permissionState = 'granted';
      this.setState('idle', null);
      return 'granted';
    } catch (error) {
      const mapped = mapAudioError(error);
      if (mapped.permissionState) {
        this.permissionState = mapped.permissionState;
      }
      this.setState('error', mapped.message);
      return this.permissionState;
    }
  }

  async getInputDevices(): Promise<readonly AudioInputDevice[]> {
    const mediaDevices = this.deps.getMediaDevices();
    if (!mediaDevices || typeof mediaDevices.enumerateDevices !== 'function') {
      return [];
    }

    const devices = await mediaDevices.enumerateDevices();
    const audioInputs = devices.filter((device) => device.kind === 'audioinput');

    return audioInputs.map((device, index) => ({
      deviceId: device.deviceId,
      label: device.label || `Microphone ${index + 1}`,
      isDefault: device.deviceId === 'default' || index === 0,
    }));
  }

  onDeviceChange(listener: () => void): () => void {
    const mediaDevices = this.deps.getMediaDevices();
    if (!mediaDevices || typeof mediaDevices.addEventListener !== 'function') {
      return () => undefined;
    }

    this.detachDeviceChangeListener();
    this.deviceChangeHandler = listener;
    mediaDevices.addEventListener('devicechange', listener);

    return () => {
      this.detachDeviceChangeListener();
    };
  }

  async startCapture(options: AudioEngineStartOptions = {}): Promise<boolean> {
    if (this.state === 'capturing') {
      return true;
    }

    this.activeStateListener = options.onStateChange;
    this.activeLevelListener = options.onLevel;

    const mediaDevices = this.deps.getMediaDevices();
    if (!mediaDevices) {
      this.setState('error', 'Audio capture APIs are unavailable in this environment.');
      return false;
    }

    this.setState('requesting-permission', null);

    try {
      const audioConstraints: MediaTrackConstraints = {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        ...(options.deviceId ? { deviceId: { exact: options.deviceId } } : {}),
      };

      const stream = await mediaDevices.getUserMedia({
        audio: audioConstraints,
        video: false,
      });

      this.permissionState = 'granted';
      this.stream = stream;

      for (const track of stream.getTracks()) {
        track.addEventListener('ended', () => {
          if (this.state === 'capturing') {
            void this.stopCapture().then(() => {
              this.setState(
                'error',
                'Microphone disconnected during capture. Select an available device.',
              );
            });
          }
        });
      }

      const audioContext = this.deps.createAudioContext();
      this.audioContext = audioContext;

      const sourceNode = audioContext.createMediaStreamSource(stream);
      this.sourceNode = sourceNode;

      // ScriptProcessorNode keeps capture compatible with strict CSP (script-src 'self')
      // across both file:// production builds and Vite dev without relaxing CSP.
      const processorNode = audioContext.createScriptProcessor(4096, 1, 1);
      this.processorNode = processorNode;

      processorNode.onaudioprocess = (event: AudioProcessingEvent) => {
        if (this.state !== 'capturing') {
          return;
        }

        const inputData = event.inputBuffer.getChannelData(0);
        const level = computeRmsLevel(inputData);
        options.onLevel?.(level);

        if (options.onChunk) {
          const downsampled = downsampleFloat32(
            inputData,
            audioContext.sampleRate,
            TARGET_SAMPLE_RATE,
          );
          const pcm16 = float32ToInt16(downsampled);
          options.onChunk({
            data: pcm16,
            sampleRate: TARGET_SAMPLE_RATE,
            channels: 1,
            timestampMs: Date.now(),
          });
        }
      };

      sourceNode.connect(processorNode);
      processorNode.connect(audioContext.destination);

      this.setState('capturing', null);
      return true;
    } catch (error) {
      await this.releaseMediaResources();
      const mapped = mapAudioError(error);
      if (mapped.permissionState) {
        this.permissionState = mapped.permissionState;
      }
      this.setState('error', mapped.message);
      return false;
    }
  }

  async stopCapture(): Promise<void> {
    if (this.state === 'idle' && !this.stream && !this.audioContext) {
      return;
    }

    this.setState('stopping', null);
    await this.releaseMediaResources();
    this.activeLevelListener?.(0);
    this.setState('idle', null);
  }

  async dispose(): Promise<void> {
    this.detachDeviceChangeListener();
    await this.stopCapture();
    this.activeStateListener = undefined;
    this.activeLevelListener = undefined;
  }

  private async releaseMediaResources(): Promise<void> {
    if (this.processorNode) {
      try {
        this.processorNode.onaudioprocess = null;
        this.processorNode.disconnect();
      } catch {
        // Ignore already-disconnected nodes during teardown
      }
      this.processorNode = null;
    }

    if (this.sourceNode) {
      try {
        this.sourceNode.disconnect();
      } catch {
        // Ignore already-disconnected nodes during teardown
      }
      this.sourceNode = null;
    }

    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore track stop failures during teardown
        }
      }
      this.stream = null;
    }

    if (this.audioContext) {
      const ctx = this.audioContext;
      this.audioContext = null;
      try {
        if (ctx.state !== 'closed') {
          await ctx.close();
        }
      } catch {
        // Ignore close errors during teardown
      }
    }
  }

  private detachDeviceChangeListener(): void {
    const mediaDevices = this.deps.getMediaDevices();
    if (mediaDevices && this.deviceChangeHandler) {
      mediaDevices.removeEventListener('devicechange', this.deviceChangeHandler);
    }
    this.deviceChangeHandler = null;
  }

  private setState(nextState: AudioCaptureState, error: string | null): void {
    this.state = nextState;
    this.errorMessage = error;
    this.activeStateListener?.(nextState, error);
  }
}
