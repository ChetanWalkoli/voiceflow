import type { ReactNode } from 'react';

interface BadgeProps {
  variant?: 'neutral' | 'ok' | 'warn' | 'error';
  children: ReactNode;
}

export function Badge({ variant = 'neutral', children }: BadgeProps) {
  return <span className={`badge badge--${variant}`}>{children}</span>;
}
