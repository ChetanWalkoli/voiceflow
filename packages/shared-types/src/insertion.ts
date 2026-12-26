export type InsertionState =
  | 'idle'
  | 'target-captured'
  | 'sent'
  | 'failed'
  | 'target-unavailable'
  | 'disabled';

export interface TargetWindowInfo {
  readonly handle: string;
  readonly title: string;
  readonly processId: number;
  readonly capturedAt: string;
}

export interface TextInsertionStatus {
  readonly state: InsertionState;
  readonly target: TargetWindowInfo | null;
  readonly lastSentAt: string | null;
  readonly error: string | null;
}

export interface TextInsertionResult {
  readonly ok: boolean;
  readonly status: TextInsertionStatus;
  readonly errorCode:
    | 'disabled'
    | 'empty-text'
    | 'duplicate'
    | 'session-cancelled'
    | 'no-target'
    | 'target-unavailable'
    | 'platform-unsupported'
    | 'clipboard-error'
    | 'input-failed'
    | null;
}
