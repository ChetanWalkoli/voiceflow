import { useEffect, useRef, useState } from 'react';
import {
  COMMAND_DISCOVERY_LIMITS,
  type CommandAlias,
  type CommandDiscoverySettings,
  type CommandSuggestion,
  type VoiceCommandCategory,
  type VoiceCommandDefinition,
} from '@voiceflow/shared-types';
import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { getVoiceflowApi } from '../../lib/ipc-client';
import { useAppStore } from '../../stores/use-app-store';

const CATEGORIES: readonly {
  readonly id: VoiceCommandCategory | 'all';
  readonly label: string;
}[] = [
  { id: 'all', label: 'All' },
  { id: 'navigation', label: 'Navigation' },
  { id: 'voice_typing', label: 'Voice Typing' },
  { id: 'conversation', label: 'Conversations' },
  { id: 'settings', label: 'Settings' },
  { id: 'lifecycle', label: 'Lifecycle' },
];

export function CommandDiscoveryPage() {
  const route = useAppStore((state) => state.route);
  const setRoute = useAppStore((state) => state.setRoute);
  const setTheme = useAppStore((state) => state.setTheme);

  const [catalog, setCatalog] = useState<readonly VoiceCommandDefinition[]>([]);
  const [aliases, setAliases] = useState<readonly CommandAlias[]>([]);
  const [suggestions, setSuggestions] = useState<readonly CommandSuggestion[]>([]);
  const [settings, setSettings] = useState<CommandDiscoverySettings | null>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<VoiceCommandCategory | 'all'>('all');

  const [aliasCommandId, setAliasCommandId] = useState('nav.settings');
  const [aliasPhrase, setAliasPhrase] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const requestSeqRef = useRef(0);

  useEffect(() => {
    const api = getVoiceflowApi();
    if (!api) {
      return;
    }

    let cancelled = false;
    void Promise.all([
      api.commands.getCatalog(),
      api.commandDiscovery.listAliases(),
      api.commandDiscovery.getSettings(),
      api.commandDiscovery.getSuggestions({ route, limit: 4 }),
    ])
      .then(([cat, aliasList, discSettings, sugList]) => {
        if (cancelled) {
          return;
        }
        setCatalog(cat);
        setAliases(aliasList);
        setSettings(discSettings);
        setSuggestions(sugList);
      })
      .catch(() => {
        if (!cancelled) {
          setError('Unable to load command discovery data.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [route]);

  const handleRunSuggestion = async (phrase: string) => {
    const api = getVoiceflowApi();
    if (!api) {
      return;
    }
    setError(null);
    setNotice(null);
    requestSeqRef.current += 1;
    const result = await api.commands.execute({
      requestId: `disc-${requestSeqRef.current}`,
      transcript: phrase,
    });
    if (result.ok) {
      setNotice(result.message);
      if (result.action?.type === 'navigate') {
        setRoute(result.action.route);
      } else if (result.action?.type === 'set-theme') {
        void setTheme(result.action.theme);
      }
    } else {
      setError(result.message);
    }
  };

  const handleUpdateSettings = async (patch: Partial<CommandDiscoverySettings>) => {
    const api = getVoiceflowApi();
    if (!api) {
      return;
    }
    setError(null);
    const updated = await api.commandDiscovery.updateSettings(patch);
    setSettings(updated);
    const refreshed = await api.commandDiscovery.getSuggestions({ route, limit: 4 });
    setSuggestions(refreshed);
  };

  const handleCreateAlias = async () => {
    const api = getVoiceflowApi();
    const phrase = aliasPhrase.trim();
    if (!api || !phrase) {
      return;
    }
    setError(null);
    setNotice(null);
    try {
      const created = await api.commandDiscovery.createAlias({
        commandId: aliasCommandId,
        phrase,
      });
      setAliases((prev) => [created, ...prev]);
      setAliasPhrase('');
      setNotice('Personal command alias added.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create alias.');
    }
  };

  const handleToggleAlias = async (alias: CommandAlias) => {
    const api = getVoiceflowApi();
    if (!api) {
      return;
    }
    const updated = await api.commandDiscovery.updateAlias({
      id: alias.id,
      enabled: !alias.enabled,
    });
    setAliases((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
  };

  const handleDeleteAlias = async (id: string) => {
    const api = getVoiceflowApi();
    if (!api) {
      return;
    }
    await api.commandDiscovery.deleteAlias({ id });
    setAliases((prev) => prev.filter((a) => a.id !== id));
    setConfirmDeleteId(null);
    setNotice('Personal alias deleted.');
  };

  const handleClearUsage = async () => {
    const api = getVoiceflowApi();
    if (!api) {
      return;
    }
    await api.commandDiscovery.clearUsage();
    const refreshed = await api.commandDiscovery.getSuggestions({ route, limit: 4 });
    setSuggestions(refreshed);
    setNotice('Local command usage statistics cleared.');
  };

  const normalizedQuery = search.trim().toLocaleLowerCase();
  const filteredCatalog = catalog.filter((cmd) => {
    if (category !== 'all' && cmd.category !== category) {
      return false;
    }
    if (!normalizedQuery) {
      return true;
    }
    return (
      cmd.label.toLocaleLowerCase().includes(normalizedQuery) ||
      cmd.description.toLocaleLowerCase().includes(normalizedQuery) ||
      cmd.aliases.some((a) => a.toLocaleLowerCase().includes(normalizedQuery))
    );
  });

  return (
    <>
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

      {suggestions.length > 0 ? (
        <Card title="Suggested Commands">
          <p className="card-body">
            Suggestions update locally based on your current Voiceflow screen and optional
            opt-in usage counts. No microphone or internet connection is used.
          </p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
            {suggestions.map((sug) => (
              <button
                key={sug.commandId}
                type="button"
                className="button-secondary"
                onClick={() => void handleRunSuggestion(sug.examplePhrase)}
              >
                {sug.title}
              </button>
            ))}
          </div>
        </Card>
      ) : null}

      <Card title="Command Discovery Center">
        <div className="settings-row" style={{ marginBottom: 10 }}>
          <input
            type="search"
            className="settings-select"
            style={{ flex: 1 }}
            aria-label="Search commands"
            placeholder="Search commands by name or phrase..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            className="settings-select"
            aria-label="Filter by category"
            value={category}
            onChange={(e) =>
              setCategory(e.target.value as VoiceCommandCategory | 'all')
            }
          >
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        {filteredCatalog.length === 0 ? (
          <p className="card-body">No commands match your search.</p>
        ) : (
          <ul className="history-list" aria-label="Available commands">
            {filteredCatalog.map((cmd) => (
              <li key={cmd.id} className="history-item">
                <div>
                  <strong style={{ fontSize: 13 }}>{cmd.label}</strong>{' '}
                  <Badge variant="neutral">{cmd.category}</Badge>{' '}
                  <Badge variant="neutral">{cmd.riskLevel}</Badge>
                  <div className="card-body" style={{ fontSize: 12 }}>
                    {cmd.description}
                  </div>
                  <div className="card-body" style={{ fontSize: 11, opacity: 0.75 }}>
                    Examples: {cmd.aliases.slice(0, 3).join(', ')}
                  </div>
                </div>
                <button
                  type="button"
                  className="button-secondary"
                  onClick={() => void handleRunSuggestion(cmd.aliases[0] ?? cmd.label)}
                >
                  Run
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Personal Command Aliases">
        <p className="card-body">
          Map your own English, Hindi (Devanagari), or Hinglish phrases to approved
          Voiceflow commands. Aliases never execute scripts or shell commands.
        </p>

        <div className="settings-row" style={{ marginTop: 8 }}>
          <select
            className="settings-select"
            aria-label="Target command"
            value={aliasCommandId}
            onChange={(e) => setAliasCommandId(e.target.value)}
          >
            {catalog.map((cmd) => (
              <option key={cmd.id} value={cmd.id}>
                {cmd.label}
              </option>
            ))}
          </select>
          <input
            type="text"
            className="settings-select"
            style={{ flex: 1 }}
            aria-label="Personal alias phrase"
            placeholder='e.g. "Meri history kholo" or "Start my desk"'
            maxLength={COMMAND_DISCOVERY_LIMITS.maxAliasLength}
            value={aliasPhrase}
            onChange={(e) => setAliasPhrase(e.target.value)}
          />
          <button
            type="button"
            className="button-secondary"
            disabled={!aliasPhrase.trim()}
            onClick={() => void handleCreateAlias()}
          >
            Add Alias
          </button>
        </div>

        {aliases.length > 0 ? (
          <ul className="history-list" aria-label="Personal aliases list">
            {aliases.map((alias) => (
              <li key={alias.id} className="history-item">
                <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <input
                    type="checkbox"
                    aria-label={`Enable alias ${alias.phrase}`}
                    checked={alias.enabled}
                    onChange={() => void handleToggleAlias(alias)}
                  />
                  <span style={{ fontSize: 13 }}>
                    <strong>{alias.phrase}</strong> → {alias.commandId}
                  </span>
                </label>
                {confirmDeleteId === alias.id ? (
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="button-danger"
                      onClick={() => void handleDeleteAlias(alias.id)}
                    >
                      Confirm Delete
                    </button>
                    <button
                      type="button"
                      className="button-secondary"
                      onClick={() => setConfirmDeleteId(null)}
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="button-secondary"
                    onClick={() => setConfirmDeleteId(alias.id)}
                  >
                    Delete
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="card-body" style={{ fontSize: 12, marginTop: 8 }}>
            No personal aliases yet.
          </p>
        )}
      </Card>

      {settings ? (
        <Card title="Discovery & Privacy Preferences">
          <div className="settings-rows">
            <label className="settings-row">
              <span>Enable contextual command suggestions</span>
              <input
                type="checkbox"
                checked={settings.contextualSuggestionsEnabled}
                onChange={(e) =>
                  void handleUpdateSettings({
                    contextualSuggestionsEnabled: e.target.checked,
                  })
                }
              />
            </label>
            <label className="settings-row">
              <span>Enable personal command aliases</span>
              <input
                type="checkbox"
                checked={settings.personalAliasesEnabled}
                onChange={(e) =>
                  void handleUpdateSettings({
                    personalAliasesEnabled: e.target.checked,
                  })
                }
              />
            </label>
            <label className="settings-row">
              <span>Track aggregate command counts locally (opt-in)</span>
              <input
                type="checkbox"
                checked={settings.usageBasedSuggestionsEnabled}
                onChange={(e) =>
                  void handleUpdateSettings({
                    usageBasedSuggestionsEnabled: e.target.checked,
                  })
                }
              />
            </label>
            <div className="shortcut-actions">
              <button
                type="button"
                className="button-secondary"
                onClick={() => void handleClearUsage()}
              >
                Clear Usage Stats
              </button>
            </div>
          </div>
        </Card>
      ) : null}
    </>
  );
}
