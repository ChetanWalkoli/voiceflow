import type { FloatingWidgetStatus } from '@voiceflow/shared-types';
import { FloatingWidgetStatusSchema } from '@voiceflow/shared-schemas';
import type { FloatingWidgetManager } from '../windows/floating-widget-manager.js';

export interface WidgetIpcHandlers {
  readonly getStatus: () => FloatingWidgetStatus;
  readonly hide: () => void;
  readonly openMain: () => void;
}

export function createWidgetIpcHandlers(
  widgetManager: FloatingWidgetManager,
  onOpenMain: () => void,
): WidgetIpcHandlers {
  return {
    getStatus: () => {
      return FloatingWidgetStatusSchema.parse(widgetManager.getStatus());
    },
    hide: () => {
      widgetManager.hide();
    },
    openMain: () => {
      onOpenMain();
    },
  };
}
