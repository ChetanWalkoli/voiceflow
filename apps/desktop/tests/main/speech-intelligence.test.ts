import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { TranscriptSegment } from '@voiceflow/shared-types';
import { speechIntelligenceMigration } from '../../src/main/database/migrations/015-speech-intelligence.js';
import {
  getProviderCapabilities,
  listProviderCapabilities,
} from '../../src/main/services/speech/intelligence/provider-capability-registry.js';
import { normalizeFinalTranscript } from '../../src/main/services/speech/intelligence/transcript-normalizer.js';
import { SpeechIntelligenceService } from '../../src/main/services/speech/intelligence/speech-intelligence-service.js';

function makeSegment(overrides: Partial<TranscriptSegment> = {}): TranscriptSegment {
  return {
    sessionId: 's1',
    sequence: 0,
    text: 'hello  world ,  this is voiceflow..',
    isFinal: true,
    speechFinal: true,
    confidence: 0.92,
    start: 0,
    end: 1,
    timestamp: new Date(0).toISOString(),
    ...overrides,
  };
}

describe('Feature 18 — Voice Intelligence & Adaptive Speech Recognition', () => {
  let db: Database.Database;

  beforeEach(() => {
    db = new Database(':memory:');
    speechIntelligenceMigration.up(db);
    speechIntelligenceMigration.up(db); // idempotent
  });

  afterEach(() => {
    db.close();
  });

  it('reports honest provider capabilities without inventing Whisper confidence or streaming', () => {
    const deepgram = getProviderCapabilities('deepgram');
    const whisper = getProviderCapabilities('whisper-local');
    expect(deepgram.streaming).toBe(true);
    expect(deepgram.confidenceScore).toBe(true);
    expect(whisper.streaming).toBe(false);
    expect(whisper.batch).toBe(true);
    expect(whisper.confidenceScore).toBe(false);
    expect(whisper.wordLevelConfidence).toBe(false);
    expect(listProviderCapabilities()).toHaveLength(2);
  });

  it('normalizes whitespace, punctuation, and Latin start while preserving Devanagari, Hinglish, URLs, and emails', () => {
    const prefs = {
      normalizationEnabled: true,
      punctuationCleanupEnabled: true,
      capitalizeSentencesEnabled: true,
      dictionaryReplacementsEnabled: true,
    };

    expect(
      normalizeFinalTranscript(
        'please  check https://example.com  and email dev@example.com ..',
        prefs,
      ),
    ).toBe('Please check https://example.com and email dev@example.com.');

    expect(
      normalizeFinalTranscript('कल मुझे प्रोजेक्ट का काम पूरा करना है', prefs),
    ).toBe('कल मुझे प्रोजेक्ट का काम पूरा करना है');

    expect(
      normalizeFinalTranscript('react query use karke server state manage karo', prefs, [
        { source: 'react query', replacement: 'React Query', enabled: true },
      ]),
    ).toBe('React Query use karke server state manage karo');

    // Mid-word substring must NOT be replaced
    expect(
      normalizeFinalTranscript('typecasting is not typescript', prefs, [
        { source: 'ts', replacement: 'TypeScript', enabled: true },
        { source: 'typescript', replacement: 'TypeScript', enabled: true },
      ]),
    ).toBe('Typecasting is not TypeScript');
  });

  it('classifies confidence honestly and leaves interim or disabled transcripts untouched', () => {
    const service = new SpeechIntelligenceService({
      db,
      getDictionaryRules: () => [
        { source: 'voiceflow', replacement: 'Voiceflow AI', enabled: true },
        { source: 'disabled', replacement: 'SHOULD_NOT_APPLY', enabled: false },
      ],
    });

    expect(service.classifyConfidence(0.9)).toBe('high');
    expect(service.classifyConfidence(0.5)).toBe('review');
    expect(service.classifyConfidence(null)).toBe('unavailable');
    expect(service.classifyConfidence(undefined)).toBe('unavailable');
    expect(service.classifyConfidence(1.5)).toBe('unavailable');

    const interim = makeSegment({ isFinal: false, text: 'hello  world' });
    expect(service.processFinalSegment(interim).text).toBe('hello  world');

    const processed = service.processFinalSegment(makeSegment());
    expect(processed.text).toBe('Hello world, this is Voiceflow AI.');

    // Disable normalization -> passthrough raw transcript
    service.updatePreferences({ normalizationEnabled: false });
    expect(service.processFinalSegment(makeSegment()).text).toBe(
      'hello  world ,  this is voiceflow..',
    );
  });

  it('falls back to safe normalization when dictionary retrieval throws and preserves technical identifiers', () => {
    const service = new SpeechIntelligenceService({
      db,
      getDictionaryRules: () => {
        throw new Error('database temporarily busy');
      },
    });

    const seg = makeSegment({ text: 'use  useState(0)  on port 4000,,  ok?' });
    expect(service.processFinalSegment(seg).text).toBe(
      'Use useState(0) on port 4000, ok?',
    );
  });

  it('applies longest overlapping dictionary replacement first without corrupting longer phrase', () => {
    const prefs = {
      normalizationEnabled: true,
      punctuationCleanupEnabled: true,
      capitalizeSentencesEnabled: true,
      dictionaryReplacementsEnabled: true,
    };

    const output = normalizeFinalTranscript('i love next and next js app router', prefs, [
      { source: 'next', replacement: 'Next', enabled: true },
      { source: 'next js app router', replacement: 'Next.js App Router', enabled: true },
    ]);
    expect(output).toBe('I love Next and Next.js App Router');
  });

  it('encodes Deepgram keyterms as repeated query params with bounded limits', async () => {
    const { buildDeepgramListenUrl } = await import(
      '../../src/main/services/speech/deepgram-config.js'
    );
    const url = new URL(
      buildDeepgramListenUrl('en', ['Voiceflow AI', 'React Query', '  ']),
    );
    expect(url.searchParams.getAll('keyterm')).toEqual([
      'Voiceflow AI',
      'React Query',
    ]);
    expect(url.searchParams.get('model')).toBe('nova-3');
  });
});
