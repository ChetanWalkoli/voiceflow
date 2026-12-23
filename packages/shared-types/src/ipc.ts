export const IPC_CHANNELS = {
  APP_GET_INFO: 'app:get-info',
  APP_GET_STATUS: 'app:get-status',
  APP_PING: 'app:ping',
} as const;

export type IpcChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS];

export interface AppInfo {
  readonly name: string;
  readonly version: string;
  readonly platform: string;
  readonly arch: string;
  readonly electronVersion: string;
  readonly chromeVersion: string;
  readonly nodeVersion: string;
}

export interface AppStatus {
  readonly ready: boolean;
  readonly phase: string;
  readonly mode: 'development' | 'production' | 'test';
  readonly uptimeSeconds: number;
}

export interface PingRequest {
  readonly message: string;
}

export interface PingResponse {
  readonly ok: true;
  readonly echo: string;
  readonly timestamp: string;
}

export interface VoiceflowApi {
  readonly app: {
    getInfo: () => Promise<AppInfo>;
    getStatus: () => Promise<AppStatus>;
    ping: (request: PingRequest) => Promise<PingResponse>;
  };
}
