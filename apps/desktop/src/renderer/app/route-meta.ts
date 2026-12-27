import type { AppRoute } from '@voiceflow/shared-types';

export interface RouteMeta {
  title: string;
  description: string;
}

export function getRouteMeta(route: AppRoute): RouteMeta {
  if (route === 'conversations') {
    return {
      title: 'AI Voice Conversations',
      description: 'Speak naturally with Gemini and hear spoken responses.',
    };
  }

  if (route === 'writing') {
    return {
      title: 'AI Writing',
      description: 'Improve, rewrite, translate, summarize, or expand text with Gemini.',
    };
  }

  if (route === 'commands') {
    return {
      title: 'Commands',
      description: 'Discover voice commands, manage personal aliases, and customize suggestions.',
    };
  }

  if (route === 'history') {
    return {
      title: 'Transcription History',
      description: 'Search, review, copy, and manage locally saved transcriptions.',
    };
  }

  if (route === 'dictionary') {
    return {
      title: 'Personal Dictionary',
      description: 'Manage custom terms, aliases, and preferred spellings.',
    };
  }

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
