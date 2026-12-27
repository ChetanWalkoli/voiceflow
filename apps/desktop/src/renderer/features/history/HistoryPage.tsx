import { useCallback, useEffect, useRef, useState } from 'react';
import {
  HISTORY_DEFAULTS,
  type SpeechLanguage,
  type TranscriptionHistoryDetail,
  type TranscriptionHistoryPage,
} from '@voiceflow/shared-types';
import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { getVoiceflowApi } from '../../lib/ipc-client';
import { useAppStore } from '../../stores/use-app-store';

const SEARCH_DEBOUNCE_MS = 250;

function formatLanguage(language: SpeechLanguage): string {
  switch (language) {
    case 'hi':
      return 'Hindi';
    case 'multi':
      return 'Hinglish / Multi';
    case 'en':
    default:
      return 'English';
  }
}

function formatTimestamp(epochMs: number): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(epochMs));
  } catch {
    return new Date(epochMs).toISOString();
  }
}

function shortSessionLabel(sessionId: string): string {
  return sessionId.length > 8 ? sessionId.slice(0, 8) : sessionId;
}

export function HistoryPage() {
  const openWritingWithText = useAppStore((state) => state.openWritingWithText);
  const openDictionaryWithTerm = useAppStore((state) => state.openDictionaryWithTerm);
  const [searchInput, setSearchInput] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [page, setPage] = useState<number>(HISTORY_DEFAULTS.page);
  const [pageData, setPageData] = useState<TranscriptionHistoryPage | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);

  const [selectedDetail, setSelectedDetail] = useState<TranscriptionHistoryDetail | null>(
    null,
  );
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [copySuccess, setCopySuccess] = useState(false);

  const listRequestIdRef = useRef(0);
  const detailRequestIdRef = useRef(0);

  // Debounce user search input before querying SQLite
  useEffect(() => {
    const timer = setTimeout(() => {
      const trimmed = searchInput.trim();
      setActiveQuery((prev) => {
        if (prev !== trimmed) {
          setPage(1);
        }
        return trimmed;
      });
    }, SEARCH_DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchList = useCallback(async (targetQuery: string, targetPage: number) => {
    const api = getVoiceflowApi();
    if (!api) {
      setIsLoading(false);
      setErrorMessage('Desktop IPC bridge unavailable.');
      return;
    }

    const requestId = ++listRequestIdRef.current;
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const result = targetQuery
        ? await api.history.search({
            query: targetQuery,
            page: targetPage,
            pageSize: HISTORY_DEFAULTS.pageSize,
          })
        : await api.history.getPage({
            page: targetPage,
            pageSize: HISTORY_DEFAULTS.pageSize,
          });

      if (requestId !== listRequestIdRef.current) {
        return;
      }

      setPageData(result);
    } catch {
      if (requestId !== listRequestIdRef.current) {
        return;
      }
      setErrorMessage('Unable to load transcription history.');
    } finally {
      if (requestId === listRequestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const api = getVoiceflowApi();
    if (!api) {
      return;
    }

    const requestId = ++listRequestIdRef.current;
    const promise = activeQuery
      ? api.history.search({
          query: activeQuery,
          page,
          pageSize: HISTORY_DEFAULTS.pageSize,
        })
      : api.history.getPage({
          page,
          pageSize: HISTORY_DEFAULTS.pageSize,
        });

    void promise
      .then((result) => {
        if (requestId !== listRequestIdRef.current) {
          return;
        }
        setPageData(result);
        setErrorMessage(null);
      })
      .catch(() => {
        if (requestId !== listRequestIdRef.current) {
          return;
        }
        setErrorMessage('Unable to load transcription history.');
      })
      .finally(() => {
        if (requestId === listRequestIdRef.current) {
          setIsLoading(false);
        }
      });
  }, [activeQuery, page]);

  useEffect(() => {
    const api = getVoiceflowApi();
    if (!api) {
      return;
    }

    return api.history.onUpdated(() => {
      void fetchList(activeQuery, page);
    });
  }, [activeQuery, page, fetchList]);

  const handleOpenDetail = async (id: string) => {
    const api = getVoiceflowApi();
    if (!api) {
      return;
    }

    const requestId = ++detailRequestIdRef.current;
    setIsLoadingDetail(true);
    setErrorMessage(null);
    setCopySuccess(false);
    setPendingDeleteId(null);

    try {
      const detail = await api.history.getById({ id });
      if (requestId !== detailRequestIdRef.current) {
        return;
      }
      if (!detail) {
        setSelectedDetail(null);
        setErrorMessage('This transcription entry is no longer available.');
        void fetchList(activeQuery, page);
        return;
      }
      setSelectedDetail(detail);
    } catch {
      if (requestId !== detailRequestIdRef.current) {
        return;
      }
      setErrorMessage('Unable to load transcription details.');
    } finally {
      if (requestId === detailRequestIdRef.current) {
        setIsLoadingDetail(false);
      }
    }
  };

  const handleCopy = async (text: string) => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        setCopySuccess(true);
        setNoticeMessage('Transcript copied to clipboard.');
        setTimeout(() => setCopySuccess(false), 2000);
      } else {
        setErrorMessage('Clipboard access is unavailable.');
      }
    } catch {
      setErrorMessage('Unable to copy transcript to clipboard.');
    }
  };

  const handleConfirmDelete = async (id: string) => {
    const api = getVoiceflowApi();
    if (!api || isDeleting) {
      return;
    }

    setIsDeleting(true);
    setErrorMessage(null);
    setNoticeMessage(null);

    try {
      const result = await api.history.delete({ id });
      setPendingDeleteId(null);

      if (!result.deleted) {
        setErrorMessage('This transcription entry could not be found.');
      } else {
        setNoticeMessage('Transcription deleted.');
        if (selectedDetail?.id === id) {
          setSelectedDetail(null);
        }
      }

      const nextPage =
        pageData && pageData.items.length === 1 && page > 1 ? page - 1 : page;
      if (nextPage !== page) {
        setPage(nextPage);
      } else {
        await fetchList(activeQuery, page);
      }
    } catch {
      setErrorMessage('Unable to delete transcription entry.');
    } finally {
      setIsDeleting(false);
    }
  };

  if (selectedDetail) {
    return (
      <Card title="Transcription Detail">
        <p className="card-body">
          {`${formatTimestamp(selectedDetail.createdAt)} · ${formatLanguage(selectedDetail.language)} · Session ${shortSessionLabel(selectedDetail.sessionId)} · Segment #${selectedDetail.sequence + 1}`}
        </p>
        <div className="history-detail-text" data-testid="history-detail-text">
          {selectedDetail.text}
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

        <div className="shortcut-actions">
          <button
            type="button"
            className="button-secondary"
            onClick={() => {
              setSelectedDetail(null);
              setPendingDeleteId(null);
              setCopySuccess(false);
              setNoticeMessage(null);
            }}
          >
            Back to history
          </button>
          <button
            type="button"
            className="button-secondary"
            onClick={() => void handleCopy(selectedDetail.text)}
          >
            {copySuccess ? 'Copied' : 'Copy transcript'}
          </button>
          <button
            type="button"
            className="button-secondary"
            onClick={() => openWritingWithText(selectedDetail.text)}
          >
            Improve with AI
          </button>
          <button
            type="button"
            className="button-secondary"
            onClick={() => {
              const selected = window.getSelection()?.toString().trim() ?? '';
              openDictionaryWithTerm(selected || selectedDetail.text.slice(0, 100));
            }}
          >
            Add to Dictionary
          </button>
          {pendingDeleteId === selectedDetail.id ? (
            <>
              <button
                type="button"
                className="button-danger"
                disabled={isDeleting}
                onClick={() => void handleConfirmDelete(selectedDetail.id)}
              >
                {isDeleting ? 'Deleting...' : 'Confirm delete'}
              </button>
              <button
                type="button"
                className="button-secondary"
                disabled={isDeleting}
                onClick={() => setPendingDeleteId(null)}
              >
                Cancel
              </button>
            </>
          ) : (
            <button
              type="button"
              className="button-danger"
              onClick={() => setPendingDeleteId(selectedDetail.id)}
            >
              Delete
            </button>
          )}
        </div>
      </Card>
    );
  }

  const items = pageData?.items ?? [];
  const totalPages = pageData?.totalPages ?? 0;

  return (
    <>
      <Card title="Search & Filter">
        <p className="card-body">
          Search finalized local transcriptions stored on this device. Audio is never saved.
        </p>
        <div className="history-toolbar">
          <input
            type="search"
            className="history-search-input"
            aria-label="Search transcription history"
            placeholder="Search transcripts (English, Hindi, Hinglish)..."
            maxLength={HISTORY_DEFAULTS.maxQueryLength}
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
          />
          {searchInput ? (
            <button
              type="button"
              className="button-secondary"
              onClick={() => {
                setSearchInput('');
                setActiveQuery('');
                setPage(1);
              }}
            >
              Clear
            </button>
          ) : null}
        </div>
      </Card>

      <Card title="Saved Transcriptions">
        <p className="card-body">
          {pageData
            ? `${pageData.total} ${pageData.total === 1 ? 'entry' : 'entries'}`
            : 'Loading local history...'}
        </p>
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

        {isLoading || isLoadingDetail ? (
          <p className="card-body" role="status">
            {activeQuery ? 'Searching transcriptions...' : 'Loading transcriptions...'}
          </p>
        ) : items.length === 0 ? (
          <p className="card-body">
            {activeQuery
              ? 'No matching transcriptions found.'
              : 'No transcriptions saved yet. Finalized speech segments will appear here automatically.'}
          </p>
        ) : (
          <ul className="history-list" aria-label="Transcription history entries">
            {items.map((item) => (
              <li key={item.id} className="history-item">
                <div className="history-item-main">
                  <button
                    type="button"
                    className="history-item-preview"
                    onClick={() => void handleOpenDetail(item.id)}
                  >
                    {item.preview}
                  </button>
                  <div className="history-item-meta">
                    <span>{formatTimestamp(item.createdAt)}</span>
                    <Badge variant="neutral">{formatLanguage(item.language)}</Badge>
                    <span>Session {shortSessionLabel(item.sessionId)}</span>
                    <span>#{item.sequence + 1}</span>
                  </div>
                </div>
                <div className="history-item-actions">
                  {pendingDeleteId === item.id ? (
                    <>
                      <button
                        type="button"
                        className="button-danger"
                        disabled={isDeleting}
                        onClick={() => void handleConfirmDelete(item.id)}
                      >
                        {isDeleting ? 'Deleting...' : 'Confirm'}
                      </button>
                      <button
                        type="button"
                        className="button-secondary"
                        disabled={isDeleting}
                        onClick={() => setPendingDeleteId(null)}
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="button-secondary"
                        onClick={() => void handleOpenDetail(item.id)}
                      >
                        Open
                      </button>
                      <button
                        type="button"
                        className="button-secondary"
                        onClick={() => {
                          setNoticeMessage(null);
                          setPendingDeleteId(item.id);
                        }}
                      >
                        Delete
                      </button>
                    </>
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
              disabled={page <= 1 || isLoading}
              onClick={() => setPage((prev) => Math.max(1, prev - 1))}
            >
              Previous
            </button>
            <span className="card-body">
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              className="button-secondary"
              disabled={page >= totalPages || isLoading}
              onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
            >
              Next
            </button>
          </div>
        ) : null}
      </Card>
    </>
  );
}
