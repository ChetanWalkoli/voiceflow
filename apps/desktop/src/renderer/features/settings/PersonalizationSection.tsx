import { useEffect, useState } from 'react';
import {
  PERSONALIZATION_LIMITS,
  type DetectedAppContext,
  type WritingContextDescriptor,
  type WritingFormality,
  type WritingLength,
  type WritingPreferences,
  type WritingPreferenceTone,
  type WritingPreferredLanguage,
  type WritingStyle,
} from '@voiceflow/shared-types';
import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { getVoiceflowApi } from '../../lib/ipc-client';

export function PersonalizationSection() {
  const [prefs, setPrefs] = useState<WritingPreferences | null>(null);
  const [contexts, setContexts] = useState<readonly WritingContextDescriptor[]>([]);
  const [detectedApp, setDetectedApp] = useState<DetectedAppContext | null>(null);
  const [isLoading, setIsLoading] = useState(() => Boolean(getVoiceflowApi()));

  const [newRuleText, setNewRuleText] = useState('');
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [editingRuleText, setEditingRuleText] = useState('');

  const [newContextName, setNewContextName] = useState('');
  const [newContextInstructions, setNewContextInstructions] = useState('');
  const [editingContextId, setEditingContextId] = useState<string | null>(null);
  const [editingContextName, setEditingContextName] = useState('');
  const [editingContextInstructions, setEditingContextInstructions] = useState('');
  const [editingContextTone, setEditingContextTone] =
    useState<WritingPreferenceTone>('professional');
  const [confirmDeleteContextId, setConfirmDeleteContextId] = useState<string | null>(
    null,
  );

  const [confirmReset, setConfirmReset] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const api = getVoiceflowApi();
    if (!api) {
      return;
    }

    let cancelled = false;
    void Promise.all([
      api.personalization.getPreferences(),
      api.personalization.listContexts(),
      typeof api.personalization.detectAppContext === 'function'
        ? api.personalization.detectAppContext()
        : Promise.resolve(null),
    ])
      .then(([loadedPrefs, loadedContexts, detected]) => {
        if (!cancelled) {
          setPrefs(loadedPrefs);
          setContexts(loadedContexts);
          setDetectedApp(detected);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError('Unable to load personalization preferences.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const updatePrefs = async (
    patch: Parameters<
      NonNullable<ReturnType<typeof getVoiceflowApi>>['personalization']['updatePreferences']
    >[0],
  ): Promise<boolean> => {
    const api = getVoiceflowApi();
    if (!api) {
      return false;
    }
    setError(null);
    setNotice(null);
    try {
      const updated = await api.personalization.updatePreferences(patch);
      setPrefs(updated);
      if (
        'applicationContextEnabled' in patch &&
        typeof api.personalization.detectAppContext === 'function'
      ) {
        const nextDetected = await api.personalization.detectAppContext();
        setDetectedApp(nextDetected);
      }
      setNotice('Personalization preferences saved.');
      return true;
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to save personalization preferences.',
      );
      return false;
    }
  };

  const combinedRulesChars = prefs
    ? prefs.customRules.reduce((sum, rule) => sum + rule.text.length, 0)
    : 0;

  const handleAddRule = async () => {
    const text = newRuleText.trim();
    if (!prefs || !text) {
      return;
    }
    if (prefs.customRules.length >= PERSONALIZATION_LIMITS.maxCustomRules) {
      setError(
        `Maximum of ${PERSONALIZATION_LIMITS.maxCustomRules} custom rules reached.`,
      );
      return;
    }
    if (combinedRulesChars + text.length > PERSONALIZATION_LIMITS.maxCombinedRulesChars) {
      setError(
        `Adding this rule exceeds the combined limit of ${PERSONALIZATION_LIMITS.maxCombinedRulesChars} characters.`,
      );
      return;
    }
    const nextRules = [
      ...prefs.customRules,
      { id: `rule-${Date.now()}`, text, enabled: true },
    ];
    if (await updatePrefs({ customRules: nextRules })) {
      setNewRuleText('');
    }
  };

  const handleToggleRule = async (id: string, enabled: boolean) => {
    if (!prefs) {
      return;
    }
    await updatePrefs({
      customRules: prefs.customRules.map((rule) =>
        rule.id === id ? { ...rule, enabled } : rule,
      ),
    });
  };

  const handleStartEditRule = (id: string, text: string) => {
    setEditingRuleId(id);
    setEditingRuleText(text);
    setError(null);
    setNotice(null);
  };

  const handleSaveEditRule = async () => {
    const text = editingRuleText.trim();
    if (!prefs || !editingRuleId || !text) {
      return;
    }
    const othersChars = prefs.customRules
      .filter((r) => r.id !== editingRuleId)
      .reduce((sum, r) => sum + r.text.length, 0);
    if (othersChars + text.length > PERSONALIZATION_LIMITS.maxCombinedRulesChars) {
      setError(
        `Updated rule exceeds the combined limit of ${PERSONALIZATION_LIMITS.maxCombinedRulesChars} characters.`,
      );
      return;
    }
    const ok = await updatePrefs({
      customRules: prefs.customRules.map((rule) =>
        rule.id === editingRuleId ? { ...rule, text } : rule,
      ),
    });
    if (ok) {
      setEditingRuleId(null);
      setEditingRuleText('');
    }
  };

  const handleRemoveRule = async (id: string) => {
    if (!prefs) {
      return;
    }
    if (editingRuleId === id) {
      setEditingRuleId(null);
      setEditingRuleText('');
    }
    await updatePrefs({
      customRules: prefs.customRules.filter((r) => r.id !== id),
    });
  };

  const handleCreateContext = async () => {
    const api = getVoiceflowApi();
    const trimmedName = newContextName.trim();
    if (!api || !trimmedName) {
      return;
    }
    setError(null);
    setNotice(null);
    try {
      const created = await api.personalization.createContext({
        name: trimmedName,
        customInstructions: newContextInstructions.trim() || null,
        tone: prefs?.defaultTone ?? 'professional',
        formality: prefs?.formality ?? 'balanced',
        responseLength: prefs?.responseLength ?? 'concise',
        writingStyle: prefs?.writingStyle ?? 'natural',
        preferredLanguage: prefs?.preferredLanguage ?? 'auto',
      });
      setContexts((prev) => [...prev, created]);
      setNewContextName('');
      setNewContextInstructions('');
      setNotice('Custom writing context created.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to create custom context.',
      );
    }
  };

  const handleStartEditContext = (ctx: WritingContextDescriptor) => {
    setEditingContextId(ctx.id);
    setEditingContextName(ctx.name);
    setEditingContextInstructions(ctx.customInstructions ?? '');
    setEditingContextTone(ctx.tone);
    setConfirmDeleteContextId(null);
    setError(null);
    setNotice(null);
  };

  const handleSaveEditContext = async () => {
    const api = getVoiceflowApi();
    const trimmedName = editingContextName.trim();
    if (!api || !editingContextId || !trimmedName) {
      return;
    }
    setError(null);
    setNotice(null);
    try {
      const updated = await api.personalization.updateContext({
        id: editingContextId,
        name: trimmedName,
        customInstructions: editingContextInstructions.trim() || null,
        tone: editingContextTone,
      });
      setContexts((prev) =>
        prev.map((ctx) => (ctx.id === updated.id ? updated : ctx)),
      );
      setEditingContextId(null);
      setEditingContextName('');
      setEditingContextInstructions('');
      setNotice('Custom writing context updated.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update custom context.',
      );
    }
  };

  const handleDeleteContext = async (id: string) => {
    const api = getVoiceflowApi();
    if (!api) {
      return;
    }
    setError(null);
    setNotice(null);
    try {
      await api.personalization.deleteContext({ id });
      setContexts((prev) => prev.filter((c) => c.id !== id));
      setConfirmDeleteContextId(null);
      if (editingContextId === id) {
        setEditingContextId(null);
      }
      if (prefs?.defaultContextId === id) {
        const refreshed = await api.personalization.getPreferences();
        setPrefs(refreshed);
      }
      setNotice('Custom writing context deleted.');
    } catch {
      setError('Unable to delete custom context.');
    }
  };

  const handleReset = async () => {
    const api = getVoiceflowApi();
    if (!api) {
      return;
    }
    try {
      const reset = await api.personalization.resetPreferences();
      setPrefs(reset);
      setConfirmReset(false);
      setEditingRuleId(null);
      setEditingRuleText('');
      setNotice(
        'Personalization preferences reset to defaults (dictionary preserved).',
      );
    } catch {
      setError('Unable to reset personalization preferences.');
    }
  };

  const builtInContexts = contexts.filter((c) => c.isBuiltIn);
  const customContexts = contexts.filter((c) => !c.isBuiltIn);

  return (
    <Card title="Personalization & Writing Context">
      <p className="card-body">
        Customize default writing style, tone, custom rules, and reusable contexts for
        Gemini AI Writing. Preferences stay local and are included only when you
        explicitly click Improve with AI. Automated application context detection is
        deferred and disabled by default for privacy.
      </p>

      {error ? (
        <p className="shortcut-error-text" role="alert">
          {error}
        </p>
      ) : null}

      {notice ? (
        <p className="settings-ok-text" role="status">
          {notice}
        </p>
      ) : null}

      {isLoading ? (
        <p className="card-body">Loading personalization preferences...</p>
      ) : prefs ? (
        <div className="settings-rows">
          <label className="settings-row">
            <span>Enable personalization for AI Writing</span>
            <input
              type="checkbox"
              checked={prefs.personalizationEnabled}
              onChange={(e) =>
                void updatePrefs({ personalizationEnabled: e.target.checked })
              }
            />
          </label>

          <label className="settings-row">
            <span>Enable application-aware writing context (local metadata only)</span>
            <input
              type="checkbox"
              aria-label="Enable application-aware writing context"
              checked={prefs.applicationContextEnabled}
              onChange={(e) =>
                void updatePrefs({ applicationContextEnabled: e.target.checked })
              }
            />
          </label>

          {prefs.applicationContextEnabled ? (
            <p className="card-body" style={{ fontSize: 12, marginTop: -4 }}>
              {detectedApp?.status === 'detected'
                ? `Detected category: ${detectedApp.category} (resolved context: ${detectedApp.resolvedContextId}, source: ${detectedApp.source}).`
                : 'No active external target window captured yet. Falling back to your saved default context. Window titles and app content are never read.'}
            </p>
          ) : (
            <p className="card-body" style={{ fontSize: 12, marginTop: -4 }}>
              Automatically adapt writing suggestions to the application you&apos;re
              working in using local executable category only. Window titles, screen
              contents, and clipboard data are never read or sent to Gemini.
            </p>
          )}

          <label className="settings-row">
            <span>Default writing context</span>
            <select
              className="settings-select"
              aria-label="Default writing context"
              value={prefs.defaultContextId}
              onChange={(e) =>
                void updatePrefs({ defaultContextId: e.target.value })
              }
            >
              {contexts
                .filter((ctx) => ctx.enabled)
                .map((ctx) => (
                  <option key={ctx.id} value={ctx.id}>
                    {ctx.name}
                    {ctx.isBuiltIn ? '' : ' (Custom)'}
                  </option>
                ))}
            </select>
          </label>

          <label className="settings-row">
            <span>Preferred language</span>
            <select
              className="settings-select"
              aria-label="Preferred writing language"
              value={prefs.preferredLanguage}
              onChange={(e) =>
                void updatePrefs({
                  preferredLanguage: e.target.value as WritingPreferredLanguage,
                })
              }
            >
              <option value="auto">Auto-detect</option>
              <option value="en">English</option>
              <option value="hi">Hindi</option>
              <option value="hinglish">Hinglish</option>
            </select>
          </label>

          <label className="settings-row">
            <span>Default tone</span>
            <select
              className="settings-select"
              aria-label="Default writing tone"
              value={prefs.defaultTone}
              onChange={(e) =>
                void updatePrefs({
                  defaultTone: e.target.value as WritingPreferenceTone,
                })
              }
            >
              <option value="professional">Professional</option>
              <option value="friendly">Friendly</option>
              <option value="conversational">Conversational</option>
              <option value="casual">Casual</option>
              <option value="formal">Formal</option>
              <option value="neutral">Neutral</option>
              <option value="persuasive">Persuasive</option>
              <option value="empathetic">Empathetic</option>
            </select>
          </label>

          <label className="settings-row">
            <span>Formality</span>
            <select
              className="settings-select"
              aria-label="Writing formality"
              value={prefs.formality}
              onChange={(e) =>
                void updatePrefs({ formality: e.target.value as WritingFormality })
              }
            >
              <option value="very-casual">Very casual</option>
              <option value="casual">Casual</option>
              <option value="balanced">Balanced</option>
              <option value="professional">Professional</option>
              <option value="very-formal">Very formal</option>
            </select>
          </label>

          <label className="settings-row">
            <span>Preferred length</span>
            <select
              className="settings-select"
              aria-label="Preferred response length"
              value={prefs.responseLength}
              onChange={(e) =>
                void updatePrefs({ responseLength: e.target.value as WritingLength })
              }
            >
              <option value="very-concise">Very concise</option>
              <option value="concise">Concise</option>
              <option value="balanced">Balanced</option>
              <option value="detailed">Detailed</option>
            </select>
          </label>

          <label className="settings-row">
            <span>Writing style</span>
            <select
              className="settings-select"
              aria-label="Writing style"
              value={prefs.writingStyle}
              onChange={(e) =>
                void updatePrefs({ writingStyle: e.target.value as WritingStyle })
              }
            >
              <option value="natural">Natural</option>
              <option value="direct">Direct</option>
              <option value="clear-simple">Clear and simple</option>
              <option value="structured">Structured</option>
              <option value="technical">Technical</option>
              <option value="academic">Academic</option>
            </select>
          </label>

          <div style={{ marginTop: 12 }}>
            <div className="settings-row">
              <strong style={{ fontSize: 13 }}>Custom writing rules</strong>
              <span className="card-body" style={{ fontSize: 12 }}>
                {prefs.customRules.length}/{PERSONALIZATION_LIMITS.maxCustomRules} rules
                {' · '}
                {combinedRulesChars}/{PERSONALIZATION_LIMITS.maxCombinedRulesChars} chars
              </span>
            </div>

            <div className="settings-row" style={{ marginTop: 6 }}>
              <input
                type="text"
                className="settings-select"
                style={{ flex: 1 }}
                aria-label="Custom writing rule"
                placeholder="Add a rule (e.g. Prefer short sentences, avoid emojis)"
                maxLength={PERSONALIZATION_LIMITS.maxRuleLength}
                value={newRuleText}
                onChange={(e) => setNewRuleText(e.target.value)}
              />
              <span className="card-body" style={{ fontSize: 12 }}>
                {newRuleText.length}/{PERSONALIZATION_LIMITS.maxRuleLength}
              </span>
              <button
                type="button"
                className="button-secondary"
                disabled={
                  !newRuleText.trim() ||
                  prefs.customRules.length >= PERSONALIZATION_LIMITS.maxCustomRules
                }
                onClick={() => void handleAddRule()}
              >
                Add Rule
              </button>
            </div>

            {prefs.customRules.length > 0 ? (
              <ul className="history-list" aria-label="Custom writing rules">
                {prefs.customRules.map((rule) => (
                  <li key={rule.id} className="history-item">
                    {editingRuleId === rule.id ? (
                      <div style={{ display: 'flex', gap: 6, flex: 1 }}>
                        <input
                          type="text"
                          className="settings-select"
                          style={{ flex: 1 }}
                          aria-label="Edit writing rule"
                          maxLength={PERSONALIZATION_LIMITS.maxRuleLength}
                          value={editingRuleText}
                          onChange={(e) => setEditingRuleText(e.target.value)}
                        />
                        <button
                          type="button"
                          className="button-secondary"
                          disabled={!editingRuleText.trim()}
                          onClick={() => void handleSaveEditRule()}
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          className="button-secondary"
                          onClick={() => {
                            setEditingRuleId(null);
                            setEditingRuleText('');
                          }}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <>
                        <label
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            flex: 1,
                          }}
                        >
                          <input
                            type="checkbox"
                            aria-label={`Enable rule ${rule.text}`}
                            checked={rule.enabled}
                            onChange={(e) =>
                              void handleToggleRule(rule.id, e.target.checked)
                            }
                          />
                          <span
                            style={{
                              fontSize: 13,
                              opacity: rule.enabled ? 1 : 0.6,
                            }}
                          >
                            {rule.text}
                          </span>
                        </label>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className="button-secondary"
                            onClick={() => handleStartEditRule(rule.id, rule.text)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="button-secondary"
                            onClick={() => void handleRemoveRule(rule.id)}
                          >
                            Remove
                          </button>
                        </div>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          <div style={{ marginTop: 12 }}>
            <div className="settings-row">
              <strong style={{ fontSize: 13 }}>Writing contexts</strong>
              <span className="card-body" style={{ fontSize: 12 }}>
                {customContexts.length}/{PERSONALIZATION_LIMITS.maxCustomContexts} custom
              </span>
            </div>

            <div className="settings-row" style={{ marginTop: 6 }}>
              <input
                type="text"
                className="settings-select"
                aria-label="Custom context name"
                placeholder="New context name"
                maxLength={PERSONALIZATION_LIMITS.maxContextNameLength}
                value={newContextName}
                onChange={(e) => setNewContextName(e.target.value)}
              />
              <input
                type="text"
                className="settings-select"
                style={{ flex: 1 }}
                aria-label="Custom context note"
                placeholder="Optional note (e.g. For college reports)"
                maxLength={PERSONALIZATION_LIMITS.maxContextInstructionsLength}
                value={newContextInstructions}
                onChange={(e) => setNewContextInstructions(e.target.value)}
              />
              <button
                type="button"
                className="button-secondary"
                disabled={
                  !newContextName.trim() ||
                  customContexts.length >= PERSONALIZATION_LIMITS.maxCustomContexts
                }
                onClick={() => void handleCreateContext()}
              >
                Create Context
              </button>
            </div>

            {customContexts.length > 0 ? (
              <ul className="history-list" aria-label="Custom writing contexts">
                {customContexts.map((ctx) => (
                  <li key={ctx.id} className="history-item">
                    {editingContextId === ctx.id ? (
                      <div
                        style={{
                          display: 'flex',
                          gap: 6,
                          flexWrap: 'wrap',
                          flex: 1,
                        }}
                      >
                        <input
                          type="text"
                          className="settings-select"
                          aria-label="Edit context name"
                          maxLength={PERSONALIZATION_LIMITS.maxContextNameLength}
                          value={editingContextName}
                          onChange={(e) => setEditingContextName(e.target.value)}
                        />
                        <input
                          type="text"
                          className="settings-select"
                          style={{ flex: 1 }}
                          aria-label="Edit context note"
                          maxLength={PERSONALIZATION_LIMITS.maxContextInstructionsLength}
                          value={editingContextInstructions}
                          onChange={(e) => setEditingContextInstructions(e.target.value)}
                        />
                        <select
                          className="settings-select"
                          aria-label="Edit context tone"
                          value={editingContextTone}
                          onChange={(e) =>
                            setEditingContextTone(
                              e.target.value as WritingPreferenceTone,
                            )
                          }
                        >
                          <option value="professional">Professional</option>
                          <option value="friendly">Friendly</option>
                          <option value="conversational">Conversational</option>
                          <option value="casual">Casual</option>
                          <option value="formal">Formal</option>
                          <option value="neutral">Neutral</option>
                          <option value="persuasive">Persuasive</option>
                          <option value="empathetic">Empathetic</option>
                        </select>
                        <button
                          type="button"
                          className="button-secondary"
                          disabled={!editingContextName.trim()}
                          onClick={() => void handleSaveEditContext()}
                        >
                          Save Context
                        </button>
                        <button
                          type="button"
                          className="button-secondary"
                          onClick={() => setEditingContextId(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <>
                        <div>
                          <strong style={{ fontSize: 13 }}>{ctx.name}</strong>{' '}
                          <Badge variant="neutral">{ctx.tone}</Badge>{' '}
                          <Badge variant="neutral">Custom</Badge>
                        </div>
                        <div style={{ display: 'flex', gap: 6 }}>
                          {confirmDeleteContextId === ctx.id ? (
                            <>
                              <button
                                type="button"
                                className="button-danger"
                                onClick={() => void handleDeleteContext(ctx.id)}
                              >
                                Confirm Delete
                              </button>
                              <button
                                type="button"
                                className="button-secondary"
                                onClick={() => setConfirmDeleteContextId(null)}
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                className="button-secondary"
                                onClick={() => handleStartEditContext(ctx)}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="button-secondary"
                                onClick={() => setConfirmDeleteContextId(ctx.id)}
                              >
                                Delete
                              </button>
                            </>
                          )}
                        </div>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            ) : null}

            {builtInContexts.length > 0 ? (
              <ul className="history-list" aria-label="Built-in writing contexts">
                {builtInContexts.map((ctx) => (
                  <li key={ctx.id} className="history-item">
                    <div>
                      <strong style={{ fontSize: 13 }}>{ctx.name}</strong>{' '}
                      <Badge variant="neutral">{ctx.tone}</Badge>{' '}
                      <Badge variant="neutral">Built-in</Badge>
                    </div>
                    <span className="card-body" style={{ fontSize: 12 }}>
                      {ctx.description}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          <div className="shortcut-actions">
            {confirmReset ? (
              <>
                <button
                  type="button"
                  className="button-danger"
                  onClick={() => void handleReset()}
                >
                  Confirm Reset
                </button>
                <button
                  type="button"
                  className="button-secondary"
                  onClick={() => setConfirmReset(false)}
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                className="button-secondary"
                onClick={() => setConfirmReset(true)}
              >
                Reset Personalization
              </button>
            )}
          </div>
        </div>
      ) : null}
    </Card>
  );
}
