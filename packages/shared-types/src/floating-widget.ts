export type FloatingWidgetState = 'idle' | 'ready' | 'unavailable';

export interface FloatingWidgetStatus {
  readonly visible: boolean;
  readonly state: FloatingWidgetState;
  readonly error: string | null;
}

export interface WidgetPosition {
  readonly x: number;
  readonly y: number;
}
