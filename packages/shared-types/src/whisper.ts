export type SpeechProviderId = 'deepgram' | 'whisper-local';

export type WhisperModelId = 'tiny' | 'base' | 'small';

export type WhisperDownloadState =
  | 'not-installed'
  | 'downloading'
  | 'installed'
  | 'error';

export interface WhisperModelInfo {
  readonly id: WhisperModelId;
  readonly name: string;
  readonly fileName: string;
  readonly sizeLabel: string;
  readonly approxBytes: number;
  readonly multilingual: boolean;
  readonly downloadUrl: string;
  readonly state: WhisperDownloadState;
  readonly downloadedBytes: number;
  readonly totalBytes: number;
  readonly error: string | null;
}

export interface WhisperRuntimeStatus {
  readonly binaryAvailable: boolean;
  readonly binaryPath: string | null;
  readonly modelsDirectory: string;
  readonly models: readonly WhisperModelInfo[];
}

export interface WhisperDownloadProgress {
  readonly modelId: WhisperModelId;
  readonly state: WhisperDownloadState;
  readonly downloadedBytes: number;
  readonly totalBytes: number;
  readonly error: string | null;
}
