import type { AppRoute } from '@voiceflow/shared-types';

export interface RouteMeta {
  title: string;
  description: string;
}

export function getRouteMeta(route: AppRoute): RouteMeta {
  if (route === 'settings') {
    return {
      title: 'Settings',
      description: 'Application preferences and upcoming configuration sections.',
    };
  }

  return {
    title: 'Dashboard',
    description: 'Overview of the Voiceflow AI desktop foundation and system status.',
  };
}
