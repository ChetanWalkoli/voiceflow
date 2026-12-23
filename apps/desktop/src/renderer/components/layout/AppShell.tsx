import type { ReactNode } from 'react';
import { Sidebar } from './Sidebar';

interface AppShellProps {
  title: string;
  description: string;
  headerAction?: ReactNode;
  children: ReactNode;
}

export function AppShell({ title, description, headerAction, children }: AppShellProps) {
  return (
    <div className="app-shell">
      <Sidebar />
      <main className="main-area">
        <header className="main-header">
          <div>
            <h1 className="page-title">{title}</h1>
            <p className="page-description">{description}</p>
          </div>
          {headerAction ? <div>{headerAction}</div> : null}
        </header>
        <div className="main-content">{children}</div>
      </main>
    </div>
  );
}
