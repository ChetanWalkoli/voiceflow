import { contextBridge, ipcRenderer } from 'electron';
import {
  IPC_CHANNELS,
  type PingRequest,
  type VoiceflowApi,
} from '@voiceflow/shared-types';
import {
  AppInfoSchema,
  AppStatusSchema,
  PingRequestSchema,
  PingResponseSchema,
} from '@voiceflow/shared-schemas';

const voiceflowApi: VoiceflowApi = {
  app: {
    getInfo: async () => {
      const result: unknown = await ipcRenderer.invoke(IPC_CHANNELS.APP_GET_INFO);
      return AppInfoSchema.parse(result);
    },
    getStatus: async () => {
      const result: unknown = await ipcRenderer.invoke(IPC_CHANNELS.APP_GET_STATUS);
      return AppStatusSchema.parse(result);
    },
    ping: async (request: PingRequest) => {
      const validatedRequest = PingRequestSchema.parse(request);
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.APP_PING,
        validatedRequest,
      );
      return PingResponseSchema.parse(result);
    },
  },
};

contextBridge.exposeInMainWorld('voiceflow', voiceflowApi);
