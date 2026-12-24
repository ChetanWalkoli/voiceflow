import type { FloatingWidgetState } from '@voiceflow/shared-types';

export interface FloatingWidgetViewProps {
  readonly state: FloatingWidgetState;
  readonly shortcutLabel: string;
  readonly errorMessage: string | null;
}
