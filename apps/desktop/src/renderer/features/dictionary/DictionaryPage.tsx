import { useCallback, useEffect, useState } from 'react';
import {
  DICTIONARY_LIMITS,
  type DictionaryCategory,
  type DictionaryEntry,
  type DictionaryPage,
  type DictionaryStats,
} from '@voiceflow/shared-types';
import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { getVoiceflowApi } from '../../lib/ipc-client';
import { useAppStore } from '../../stores/use-app-store';

const CATEGORIES: readonly { readonly value: DictionaryCategory; readonly label: string }[] = [
  { value: 'personal', label: 'Personal' },
  { value: 'technical', label: 'Technical' },
  { value: 'abbreviation', label: 'Abbreviation' },
  { value: 'organization', label: 'Organization' },
  { value: 'product', label: 'Product' },
  { value: 'custom', label: 'Custom' },
];

export function DictionaryPage() {
  const draftTerm = useAppStore((state) => state.dictionaryDraftTerm);
  const clearDraftTerm = useAppStore((state) => state.clearDictionaryDraft);

  const [pageData, setPageData] = useState<DictionaryPage | null>(null);
  const [stats, setStats] = useState<DictionaryStats | null>(null);
  const [searchInput, setSearchInput] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<DictionaryCategory | ''>('');
  const [enabledFilter, setEnabledFilter] = useState<'all' | 'enabled' | 'disabled'>('all');
  const [page, setPage] = useState(1);

  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const [showEditor, setShowEditor] = useState(() => Boolean(draftTerm));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [term, setTerm] = useState(() => draftTerm);
  const [category, setCategory] = useState<DictionaryCategory>('technical');
  const [aliasesInput, setAliasesInput] = useState('');
  const [preferredReplacement, setPreferredReplacement] = useState('');
  const [description, setDescription] = useState('');
  const [pronunciation, setPronunciation] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [enabled, setEnabled] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (draftTerm) {
      clearDraftTerm();
    }
  }, [draftTerm, clearDraftTerm]);

  const loadData = useCallback(async () => {
    const api = getVoiceflowApi();
    if (!api) {
      return;
    }

    try {
      const [listResult, statsResult] = await Promise.all([
        api.dictionary.list({
          page,
          pageSize: DICTIONARY_LIMITS.defaultPageSize,
          ...(searchInput.trim() ? { query: searchInput.trim() } : {}),
          ...(categoryFilter ? { category: categoryFilter } : {}),
          ...(enabledFilter === 'enabled'
            ? { enabled: true }
            : enabledFilter === 'disabled'
              ? { enabled: false }
              : {}),
        }),
        api.dictionary.getStats(),
      ]);
      setPageData(listResult);
      setStats(statsResult);
      setErrorMessage(null);
    } catch {
      setErrorMessage('Unable to load personal dictionary.');
    } finally {
      setIsLoading(false);
    }
  }, [page, searchInput, categoryFilter, enabledFilter]);

  useEffect(() => {
    const api = getVoiceflowApi();
    if (!api) {
      return;
    }
    const timer = setTimeout(() => {
      void loadData();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadData]);

  const resetEditor = () => {
    setEditingId(null);
    setTerm('');
    setCategory('technical');
    setAliasesInput('');
    setPreferredReplacement('');
    setDescription('');
    setPronunciation('');
    setCaseSensitive(false);
    setEnabled(true);
    setShowEditor(false);
  };

  const openEdit = (entry: DictionaryEntry) => {
    setEditingId(entry.id);
    setTerm(entry.term);
    setCategory(entry.category);
    setAliasesInput(entry.aliases.join(', '));
    setPreferredReplacement(entry.preferredReplacement ?? '');
    setDescription(entry.description ?? '');
    setPronunciation(entry.pronunciation ?? '');
    setCaseSensitive(entry.caseSensitive);
    setEnabled(entry.enabled);
    setShowEditor(true);
    setNoticeMessage(null);
    setErrorMessage(null);
  };

  const handleSave = async () => {
    const api = getVoiceflowApi();
    if (!api || !term.trim() || isSaving) {
      return;
    }

    const aliases = aliasesInput
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0)
      .slice(0, DICTIONARY_LIMITS.maxAliasesPerEntry);

    setIsSaving(true);
    setErrorMessage(null);
    setNoticeMessage(null);

    try {
      if (editingId) {
        await api.dictionary.update({
          id: editingId,
          term: term.trim(),
          category,
          aliases,
          preferredReplacement: preferredReplacement.trim() || null,
          description: description.trim() || null,
          pronunciation: pronunciation.trim() || null,
          caseSensitive,
          enabled,
        });
        setNoticeMessage('Dictionary entry updated.');
      } else {
        await api.dictionary.add({
          term: term.trim(),
          category,
          aliases,
          preferredReplacement: preferredReplacement.trim() || null,
          description: description.trim() || null,
          pronunciation: pronunciation.trim() || null,
          caseSensitive,
          enabled,
        });
        setNoticeMessage('Word added to your personal dictionary.');
      }
      resetEditor();
      await loadData();
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to save dictionary entry.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleEnabled = async (entry: DictionaryEntry) => {
    const api = getVoiceflowApi();
    if (!api) {
      return;
    }
    try {
      await api.dictionary.update({ id: entry.id, enabled: !entry.enabled });
      await loadData();
    } catch {
      setErrorMessage('Unable to update entry status.');
    }
  };

  const handleConfirmDelete = async (id: string) => {
    const api = getVoiceflowApi();
    if (!api) {
      return;
    }
    try {
      await api.dictionary.delete({ id });
      setPendingDeleteId(null);
      setNoticeMessage('Dictionary entry deleted.');
      await loadData();
    } catch {
      setErrorMessage('Unable to delete dictionary entry.');
    }
  };

  const handleExport = async () => {
    const api = getVoiceflowApi();
    if (!api) {
      return;
    }
    const res = await api.dictionary.exportToFile();
    if (res.ok) {
      setNoticeMessage('Dictionary exported successfully.');
    } else if (!res.cancelled && res.error) {
      setErrorMessage(res.error);
    }
  };

  const handleImport = async () => {
    const api = getVoiceflowApi();
    if (!api) {
      return;
    }
    const res = await api.dictionary.importFromFile();
    if (res.ok) {
      setNoticeMessage(
        `Imported ${res.imported} entries (${res.skippedDuplicates} duplicates skipped).`,
      );
      await loadData();
    } else if (!res.cancelled && res.error) {
      setErrorMessage(res.error);
    }
  };

  const items = pageData?.items ?? [];
  const totalPages = pageData?.totalPages ?? 0;

  return (
    <>
      <Card title="Personal Dictionary">
        <div className="settings-row">
          <p className="card-body">
            Manage custom names, technical terms, abbreviations, and Hindi/Hinglish
            vocabulary. Enabled terms improve Deepgram Nova-3 (`keyterm`), Whisper.cpp
            (`--prompt`), and Gemini writing consistency.
          </p>
          <div className="shortcut-actions" style={{ marginTop: 0 }}>
            <button
              type="button"
              className="button-secondary"
              onClick={() => void handleImport()}
            >
              Import
            </button>
            <button
              type="button"
              className="button-secondary"
              onClick={() => void handleExport()}
            >
              Export
            </button>
            <button
              type="button"
              className="button-secondary"
              onClick={() => {
                resetEditor();
                setShowEditor(true);
              }}
            >
              Add Word
            </button>
          </div>
        </div>
        {stats ? (
          <div className="history-item-meta" style={{ marginTop: 10 }}>
            <Badge variant="neutral">{stats.total} total</Badge>
            <Badge variant="ok">{stats.enabled} enabled</Badge>
            {stats.disabled > 0 ? (
              <Badge variant="neutral">{stats.disabled} disabled</Badge>
            ) : null}
          </div>
        ) : null}
      </Card>

      {showEditor ? (
        <Card title={editingId ? 'Edit Dictionary Entry' : 'Add Word'}>
          <div className="settings-rows">
            <label className="settings-row">
              <span>Term</span>
              <input
                type="text"
                className="settings-select"
                style={{ flex: 1 }}
                aria-label="Dictionary term"
                placeholder="e.g. TypeScript, LangGraph, Chetan"
                maxLength={DICTIONARY_LIMITS.maxTermLength}
                value={term}
                onChange={(e) => setTerm(e.target.value)}
              />
            </label>

            <label className="settings-row">
              <span>Category</span>
              <select
                className="settings-select"
                aria-label="Dictionary category"
                value={category}
                onChange={(e) => setCategory(e.target.value as DictionaryCategory)}
              >
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="settings-row">
              <span>Aliases (comma-separated)</span>
              <input
                type="text"
                className="settings-select"
                style={{ flex: 1 }}
                aria-label="Dictionary aliases"
                placeholder="e.g. Type script, TS"
                value={aliasesInput}
                onChange={(e) => setAliasesInput(e.target.value)}
              />
            </label>

            <label className="settings-row">
              <span>Preferred replacement</span>
              <input
                type="text"
                className="settings-select"
                style={{ flex: 1 }}
                aria-label="Preferred replacement"
                placeholder="Optional exact spelling"
                maxLength={DICTIONARY_LIMITS.maxTermLength}
                value={preferredReplacement}
                onChange={(e) => setPreferredReplacement(e.target.value)}
              />
            </label>

            <label className="settings-row">
              <span>Description</span>
              <input
                type="text"
                className="settings-select"
                style={{ flex: 1 }}
                aria-label="Description"
                maxLength={DICTIONARY_LIMITS.maxDescriptionLength}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </label>

            <label className="settings-row">
              <span>Pronunciation hint</span>
              <input
                type="text"
                className="settings-select"
                style={{ flex: 1 }}
                aria-label="Pronunciation hint"
                maxLength={DICTIONARY_LIMITS.maxPronunciationLength}
                value={pronunciation}
                onChange={(e) => setPronunciation(e.target.value)}
              />
            </label>

            <label className="settings-row">
              <span>Case sensitive</span>
              <input
                type="checkbox"
                checked={caseSensitive}
                onChange={(e) => setCaseSensitive(e.target.checked)}
              />
            </label>

            <label className="settings-row">
              <span>Enabled for STT & AI Writing</span>
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
              />
            </label>
          </div>

          <div className="shortcut-actions">
            <button
              type="button"
              className="button-secondary"
              disabled={!term.trim() || isSaving}
              onClick={() => void handleSave()}
            >
              {isSaving ? 'Saving...' : editingId ? 'Save Changes' : 'Save Word'}
            </button>
            <button
              type="button"
              className="button-secondary"
              disabled={isSaving}
              onClick={resetEditor}
            >
              Cancel
            </button>
          </div>
        </Card>
      ) : null}

      <Card title="Entries">
        <div className="history-toolbar">
          <input
            type="search"
            className="history-search-input"
            aria-label="Search personal dictionary"
            placeholder="Search terms or aliases..."
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
              setPage(1);
            }}
          />
          <select
            className="settings-select"
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value as DictionaryCategory | '');
              setPage(1);
            }}
          >
            <option value="">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
          <select
            className="settings-select"
            aria-label="Filter by status"
            value={enabledFilter}
            onChange={(e) => {
              setEnabledFilter(e.target.value as 'all' | 'enabled' | 'disabled');
              setPage(1);
            }}
          >
            <option value="all">All</option>
            <option value="enabled">Enabled</option>
            <option value="disabled">Disabled</option>
          </select>
        </div>

        {errorMessage ? (
          <p className="shortcut-error-text" role="alert">
            {errorMessage}
          </p>
        ) : null}

        {noticeMessage ? (
          <p className="settings-ok-text" role="status">
            {noticeMessage}
          </p>
        ) : null}

        {isLoading ? (
          <p className="card-body" style={{ marginTop: 12 }}>
            Loading dictionary...
          </p>
        ) : items.length === 0 ? (
          <p className="card-body" style={{ marginTop: 12 }}>
            No dictionary entries found. Click Add Word to save your custom vocabulary.
          </p>
        ) : (
          <ul className="history-list" aria-label="Personal dictionary entries">
            {items.map((entry) => (
              <li key={entry.id} className="history-item">
                <div className="history-item-main">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <strong style={{ fontSize: 13 }}>{entry.term}</strong>
                    <Badge variant="neutral">{entry.category}</Badge>
                    <Badge variant={entry.enabled ? 'ok' : 'neutral'}>
                      {entry.enabled ? 'Enabled' : 'Disabled'}
                    </Badge>
                  </div>
                  <div className="history-item-meta">
                    {entry.aliases.length > 0 ? (
                      <span>Aliases: {entry.aliases.join(', ')}</span>
                    ) : null}
                    {entry.preferredReplacement ? (
                      <span>Preferred: {entry.preferredReplacement}</span>
                    ) : null}
                  </div>
                </div>
                <div className="history-item-actions">
                  <button
                    type="button"
                    className="button-secondary"
                    onClick={() => void handleToggleEnabled(entry)}
                  >
                    {entry.enabled ? 'Disable' : 'Enable'}
                  </button>
                  <button
                    type="button"
                    className="button-secondary"
                    onClick={() => openEdit(entry)}
                  >
                    Edit
                  </button>
                  {pendingDeleteId === entry.id ? (
                    <>
                      <button
                        type="button"
                        className="button-danger"
                        onClick={() => void handleConfirmDelete(entry.id)}
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        className="button-secondary"
                        onClick={() => setPendingDeleteId(null)}
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="button-secondary"
                      onClick={() => setPendingDeleteId(entry.id)}
                    >
                      Delete
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}

        {totalPages > 1 ? (
          <div className="history-pagination">
            <button
              type="button"
              className="button-secondary"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            <span className="card-body">
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              className="button-secondary"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </button>
          </div>
        ) : null}
      </Card>
    </>
  );
}
