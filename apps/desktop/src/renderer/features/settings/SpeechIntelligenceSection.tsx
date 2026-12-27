import { useEffect, useState } from 'react';
import type {
  SpeechIntelligencePreferences,
  SpeechProviderCapabilities,
} from '@voiceflow/shared-types';
import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { getVoiceflowApi } from '../../lib/ipc-client';

export function SpeechIntelligenceSection() {
  const [prefs, setPrefs] = useState<SpeechIntelligencePreferences | null>(null);
  const [capabilities, setCapabilities] = useState<readonly SpeechProviderCapabilities[]>(
    [],
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const api = getVoiceflowApi();
    if (!api) {
      return;
    }

    let cancelled = false;
    void Promise.all([
      api.speechIntelligence.getPreferences(),
      api.speechIntelligence.getCapabilities(),
    ])
      .then(([loadedPrefs, loadedCaps]) => {
        if (!cancelled) {
          setPrefs(loadedPrefs);
          setCapabilities(loadedCaps);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError('Unable to load speech intelligence settings.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const updatePrefs = async (patch: Partial<SpeechIntelligencePreferences>) => {
    const api = getVoiceflowApi();
    if (!api) {
      return;
    }
    setError(null);
    try {
      const updated = await api.speechIntelligence.updatePreferences(patch);
      setPrefs(updated);
    } catch {
      setError('Unable to save speech intelligence settings.');
    }
  };

  return (
    <Card title="Voice Intelligence & Normalization">
      <p className="card-body">
        Configure deterministic local post-processing for finalized transcripts across
        English, Hindi, Hinglish, and technical vocabulary. Runs offline without calling
        Gemini or storing raw audio.
      </p>

      {error ? (
        <p className="shortcut-error-text" role="alert">
          {error}
        </p>
      ) : null}

      {prefs ? (
        <div className="settings-rows">
          <label className="settings-row">
            <span>Enable deterministic transcript normalization</span>
            <input
              type="checkbox"
              checked={prefs.normalizationEnabled}
              onChange={(e) =>
                void updatePrefs({ normalizationEnabled: e.target.checked })
              }
            />
          </label>
          <label className="settings-row">
            <span>Clean up whitespace and repeated punctuation</span>
            <input
              type="checkbox"
              checked={prefs.punctuationCleanupEnabled}
              onChange={(e) =>
                void updatePrefs({ punctuationCleanupEnabled: e.target.checked })
              }
            />
          </label>
          <label className="settings-row">
            <span>Capitalize Latin sentence starts</span>
            <input
              type="checkbox"
              checked={prefs.capitalizeSentencesEnabled}
              onChange={(e) =>
                void updatePrefs({ capitalizeSentencesEnabled: e.target.checked })
              }
            />
          </label>
          <label className="settings-row">
            <span>Apply safe Personal Dictionary preferred replacements</span>
            <input
              type="checkbox"
              checked={prefs.dictionaryReplacementsEnabled}
              onChange={(e) =>
                void updatePrefs({ dictionaryReplacementsEnabled: e.target.checked })
              }
            />
          </label>
          <label className="settings-row">
            <span>Show confidence review indicators when provider supports it</span>
            <input
              type="checkbox"
              checked={prefs.confidenceIndicatorsEnabled}
              onChange={(e) =>
                void updatePrefs({ confidenceIndicatorsEnabled: e.target.checked })
              }
            />
          </label>
        </div>
      ) : null}

      {capabilities.length > 0 ? (
        <ul className="history-list" aria-label="Speech provider capabilities" style={{ marginTop: 10 }}>
          {capabilities.map((cap) => (
            <li key={cap.providerId} className="history-item">
              <div>
                <strong style={{ fontSize: 13 }}>
                  {cap.providerId === 'deepgram' ? 'Deepgram (nova-3)' : 'Whisper (local CLI)'}
                </strong>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                  <Badge variant={cap.streaming ? 'ok' : 'neutral'}>
                    {cap.streaming ? 'Streaming' : 'Batch'}
                  </Badge>
                  <Badge variant={cap.vocabularyHints ? 'ok' : 'neutral'}>
                    {cap.vocabularyHints ? 'Vocabulary Hints' : 'No Vocab Hints'}
                  </Badge>
                  <Badge variant={cap.confidenceScore ? 'ok' : 'neutral'}>
                    {cap.confidenceScore ? 'Confidence Score' : 'No Confidence Score'}
                  </Badge>
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </Card>
  );
}
