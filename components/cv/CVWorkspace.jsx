'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import ImportPanel from './ImportPanel';
import CVEditor from './CVEditor';
import CVPreview from './CVPreview';
import ExportModal from './ExportModal';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Spinner,
} from '../ui/Primitives';
import * as apiClient from '../../src/lib/apiClient';
import * as cvModel from '../../src/lib/cvModel';

const AUTOSAVE_DELAY_MS = 1200;
const LOCAL_DRAFT_PREFIX = 'cvwriter:draft:';

function createFallbackCv() {
  return {
    contact: {
      fullName: '',
      email: '',
      phone: '',
      location: '',
    },
    headline: '',
    summary: '',
    experience: [],
    education: [],
    projects: [],
    skills: [],
    certifications: [],
    languages: [],
    links: [],
  };
}

function createInitialCv() {
  const factory =
    cvModel.createEmptyCV ||
    cvModel.createEmptyCv ||
    cvModel.createEmptyCvDocument ||
    cvModel.getEmptyCV;

  if (typeof factory === 'function') {
    return factory();
  }

  const template =
    cvModel.emptyCV ||
    cvModel.EMPTY_CV ||
    cvModel.emptyCv ||
    cvModel.EMPTY_CV_DOCUMENT;

  if (template && typeof template === 'object') {
    return structuredCloneSafe(template);
  }

  return createFallbackCv();
}

function structuredCloneSafe(value) {
  if (typeof structuredClone === 'function') {
    return structuredClone(value);
  }

  return JSON.parse(JSON.stringify(value));
}

function localDraftKey(cvId) {
  return `${LOCAL_DRAFT_PREFIX}${cvId || 'new'}`;
}

function readLocalDraft(cvId) {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(localDraftKey(cvId));
    if (!raw) {
      return null;
    }

    const deserialize =
      cvModel.deserializeDraft ||
      cvModel.deserializeCV ||
      cvModel.safeDeserializeDraft;

    const parsed =
      typeof deserialize === 'function' ? deserialize(raw) : JSON.parse(raw);

    if (!parsed || typeof parsed !== 'object') {
      return null;
    }

    if (parsed.cv && typeof parsed.cv === 'object') {
      return parsed;
    }

    return {
      cv: parsed,
      title: '',
      updatedAt: null,
    };
  } catch {
    return null;
  }
}

function writeLocalDraft(cvId, draft) {
  if (typeof window === 'undefined') {
    return false;
  }

  try {
    const serialize =
      cvModel.serializeDraft ||
      cvModel.serializeCV ||
      cvModel.safeSerializeDraft;

    const value =
      typeof serialize === 'function'
        ? serialize(draft)
        : JSON.stringify(draft);

    window.localStorage.setItem(localDraftKey(cvId), value);
    return true;
  } catch {
    return false;
  }
}

function removeLocalDraft(cvId) {
  if (typeof window === 'undefined') {
    return;
  }

  try {
    window.localStorage.removeItem(localDraftKey(cvId));
  } catch {
    // A blocked storage provider must not prevent editing.
  }
}

function getDocumentFromResponse(response) {
  return (
    response?.document ||
    response?.cvDocument ||
    response?.data?.document ||
    response?.data ||
    response
  );
}

function getCvContent(document) {
  return (
    document?.content ||
    document?.cv ||
    document?.cvContent ||
    document?.data?.content ||
    null
  );
}

function getDocumentId(document) {
  return String(
    document?.id ||
      document?.documentId ||
      document?.cvId ||
      document?.ID ||
      ''
  );
}

function errorMessage(error, fallback) {
  if (!error) {
    return fallback;
  }

  return (
    error.friendlyMessage ||
    error.message ||
    error.error?.message ||
    fallback
  );
}

function isUnavailableError(error) {
  return Boolean(
    error?.unavailable ||
      error?.code === 'API_UNAVAILABLE' ||
      error?.status === 0 ||
      error?.name === 'TypeError'
  );
}

async function requestApi(path, options = {}) {
  const request =
    apiClient.apiRequest ||
    apiClient.request ||
    apiClient.apiFetch ||
    apiClient.fetchApi;

  if (typeof request !== 'function') {
    const error = new Error(
      'The CV service is currently unavailable. Your draft remains saved on this device.'
    );
    error.code = 'API_UNAVAILABLE';
    error.unavailable = true;
    throw error;
  }

  return request(path, options);
}

export default function CVWorkspace({ cvId: initialCvId = null }) {
  const { csrfToken, loading: authLoading } = useAuth();
  const [documentId, setDocumentId] = useState(
    initialCvId ? String(initialCvId) : ''
  );
  const [cv, setCv] = useState(() => createInitialCv());
  const [title, setTitle] = useState('');
  const [mode, setMode] = useState(initialCvId ? 'editor' : 'choice');
  const [activeView, setActiveView] = useState('edit');
  const [loading, setLoading] = useState(Boolean(initialCvId));
  const [hydrated, setHydrated] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [syncState, setSyncState] = useState('idle');
  const [error, setError] = useState('');
  const [unavailable, setUnavailable] = useState(false);
  const [localDraftAvailable, setLocalDraftAvailable] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [versionSaving, setVersionSaving] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState(null);
  const loadControllerRef = useRef(null);
  const saveControllerRef = useRef(null);
  const autosaveTimerRef = useRef(null);
  const latestDraftRef = useRef({ cv, title });

  useEffect(() => {
    latestDraftRef.current = { cv, title };
  }, [cv, title]);

  const persistLocally = useCallback(
    (nextCv, nextTitle, id = documentId) => {
      const saved = writeLocalDraft(id, {
        cv: nextCv,
        title: nextTitle,
        updatedAt: new Date().toISOString(),
      });

      if (!saved) {
        setError(
          'This browser could not store the draft locally. Keep this page open or try saving again.'
        );
      }

      return saved;
    },
    [documentId]
  );

  const applyDocument = useCallback((response, fallbackId = '') => {
    const document = getDocumentFromResponse(response);
    const content = getCvContent(document);

    if (!content || typeof content !== 'object') {
      throw new Error('The saved CV could not be read.');
    }

    const nextId = getDocumentId(document) || fallbackId;
    setCv(content);
    setTitle(document?.title || document?.name || '');
    setDocumentId(nextId);
    setMode('editor');
    setDirty(false);
    setSyncState('saved');
    setLastSavedAt(document?.updatedAt || document?.updated_at || new Date());
    setUnavailable(false);
    setError('');

    return { document, nextId, content };
  }, []);

  const loadDocument = useCallback(
    async (id) => {
      if (!id) {
        return;
      }

      loadControllerRef.current?.abort();
      const controller = new AbortController();
      loadControllerRef.current = controller;

      setLoading(true);
      setError('');
      setUnavailable(false);

      try {
        const response = await requestApi(`/api/cvs/${encodeURIComponent(id)}`, {
          method: 'GET',
          signal: controller.signal,
        });

        const loaded = applyDocument(response, id);
        const local = readLocalDraft(id);

        if (
          local?.cv &&
          local.updatedAt &&
          new Date(local.updatedAt).getTime() >
            new Date(
              loaded.document?.updatedAt ||
                loaded.document?.updated_at ||
                0
            ).getTime()
        ) {
          setLocalDraftAvailable(true);
        } else {
          removeLocalDraft(id);
          setLocalDraftAvailable(false);
        }
      } catch (loadError) {
        if (loadError?.name === 'AbortError') {
          return;
        }

        const local = readLocalDraft(id);
        if (local?.cv) {
          setCv(local.cv);
          setTitle(local.title || '');
          setMode('editor');
          setDirty(true);
          setSyncState('offline');
          setUnavailable(isUnavailableError(loadError));
          setError(
            isUnavailableError(loadError)
              ? 'The CV service could not be reached. You can continue editing the copy saved on this device.'
              : errorMessage(
                  loadError,
                  'The saved CV could not be loaded. A local draft is open instead.'
                )
          );
        } else {
          setUnavailable(isUnavailableError(loadError));
          setError(
            errorMessage(
              loadError,
              'We could not load this CV. Check your connection and try again.'
            )
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
          setHydrated(true);
        }
      }
    },
    [applyDocument]
  );

  useEffect(() => {
    if (initialCvId) {
      loadDocument(String(initialCvId));
      return () => loadControllerRef.current?.abort();
    }

    const local = readLocalDraft(null);
    if (local?.cv) {
      setCv(local.cv);
      setTitle(local.title || '');
      setLocalDraftAvailable(true);
    }

    setHydrated(true);
    setLoading(false);

    return () => loadControllerRef.current?.abort();
  }, [initialCvId, loadDocument]);

  const saveDraft = useCallback(
    async ({ createVersion = false, explicit = false } = {}) => {
      const current = latestDraftRef.current;
      persistLocally(current.cv, current.title);

      if (!csrfToken) {
        setSyncState('offline');
        if (explicit) {
          setError(
            authLoading
              ? 'Your session is still being prepared. The draft is saved on this device; try again shortly.'
              : 'The CV service is unavailable, so this draft is saved on this device only.'
          );
        }
        return null;
      }

      saveControllerRef.current?.abort();
      const controller = new AbortController();
      saveControllerRef.current = controller;

      setSyncState('saving');
      setError('');

      try {
        let response;
        let savedId = documentId;

        if (documentId) {
          response = await requestApi(
            `/api/cvs/${encodeURIComponent(documentId)}`,
            {
              method: 'PUT',
              csrfToken,
              signal: controller.signal,
              body: {
                title: current.title.trim() || 'Untitled CV',
                targetRole: current.cv?.headline || '',
                content: current.cv,
              },
            }
          );
        } else {
          response = await requestApi('/api/cvs', {
            method: 'POST',
            csrfToken,
            signal: controller.signal,
            body: {
              title: current.title.trim() || 'Untitled CV',
              targetRole: current.cv?.headline || '',
              content: current.cv,
            },
          });

          const created = getDocumentFromResponse(response);
          savedId = getDocumentId(created);

          if (savedId) {
            setDocumentId(savedId);
            removeLocalDraft(null);
            if (typeof window !== 'undefined') {
              window.history.replaceState(
                window.history.state,
                '',
                `/cv/${encodeURIComponent(savedId)}`
              );
            }
          }
        }

        if (createVersion && savedId) {
          await requestApi(
            `/api/cvs/${encodeURIComponent(savedId)}/versions`,
            {
              method: 'POST',
              csrfToken,
              signal: controller.signal,
              body: {
                label: `Saved ${new Date().toLocaleString()}`,
                content: current.cv,
              },
            }
          );
        }

        removeLocalDraft(savedId || documentId);
        setDirty(false);
        setSyncState('saved');
        setUnavailable(false);
        setLastSavedAt(new Date());
        setLocalDraftAvailable(false);

        return response;
      } catch (saveError) {
        if (saveError?.name === 'AbortError') {
          return null;
        }

        setSyncState(isUnavailableError(saveError) ? 'offline' : 'error');
        setUnavailable(isUnavailableError(saveError));
        setError(
          errorMessage(
            saveError,
            'Your changes are safe on this device, but they could not be synchronized.'
          )
        );
        return null;
      }
    },
    [authLoading, csrfToken, documentId, persistLocally]
  );

  useEffect(() => {
    if (!hydrated || !dirty || mode !== 'editor') {
      return undefined;
    }

    persistLocally(cv, title);

    if (!documentId || !csrfToken) {
      setSyncState('offline');
      return undefined;
    }

    setSyncState('pending');
    window.clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = window.setTimeout(() => {
      saveDraft();
    }, AUTOSAVE_DELAY_MS);

    return () => window.clearTimeout(autosaveTimerRef.current);
  }, [
    csrfToken,
    cv,
    dirty,
    documentId,
    hydrated,
    mode,
    persistLocally,
    saveDraft,
    title,
  ]);

  useEffect(
    () => () => {
      loadControllerRef.current?.abort();
      saveControllerRef.current?.abort();
      window.clearTimeout(autosaveTimerRef.current);
    },
    []
  );

  const handleCvChange = useCallback((nextCv) => {
    setCv(nextCv);
    setDirty(true);
    setSyncState('pending');
    setError('');
  }, []);

  const handleTitleChange = useCallback((event) => {
    setTitle(event.target.value);
    setDirty(true);
    setSyncState('pending');
    setError('');
  }, []);

  const handleStartNew = useCallback(() => {
    setCv(createInitialCv());
    setTitle('');
    setMode('editor');
    setActiveView('edit');
    setDirty(true);
    setError('');
    setUnavailable(false);
    setSyncState('offline');
  }, []);

  const handleContinueLocal = useCallback(() => {
    const local = readLocalDraft(documentId || null);
    if (!local?.cv) {
      setLocalDraftAvailable(false);
      return;
    }

    setCv(local.cv);
    setTitle(local.title || '');
    setMode('editor');
    setDirty(true);
    setSyncState('offline');
    setLocalDraftAvailable(false);
    setError('');
  }, [documentId]);

  const handleDiscardLocal = useCallback(() => {
    removeLocalDraft(documentId || null);
    setLocalDraftAvailable(false);

    if (!documentId) {
      setCv(createInitialCv());
      setTitle('');
    }
  }, [documentId]);

  const handleImportComplete = useCallback((result) => {
    const document = getDocumentFromResponse(result);
    const importedCv =
      getCvContent(document) ||
      result?.normalizedCv ||
      result?.cv ||
      result?.content;

    if (!importedCv || typeof importedCv !== 'object') {
      setError(
        'The document was processed, but no editable CV content was returned.'
      );
      return;
    }

    const importedId = getDocumentId(document);
    setCv(importedCv);
    setTitle(
      document?.title ||
        result?.title ||
        importedCv?.headline ||
        'Imported CV'
    );
    setDocumentId(importedId);
    setMode('editor');
    setActiveView('edit');
    setDirty(!importedId);
    setSyncState(importedId ? 'saved' : 'offline');
    setLastSavedAt(importedId ? new Date() : null);
    setUnavailable(false);
    setError('');

    writeLocalDraft(importedId || null, {
      cv: importedCv,
      title: document?.title || result?.title || 'Imported CV',
      updatedAt: new Date().toISOString(),
    });

    if (importedId && typeof window !== 'undefined') {
      window.history.replaceState(
        window.history.state,
        '',
        `/cv/${encodeURIComponent(importedId)}`
      );
    }
  }, []);

  const handleCreateVersion = useCallback(async () => {
    setVersionSaving(true);
    await saveDraft({ createVersion: true, explicit: true });
    setVersionSaving(false);
  }, [saveDraft]);

  const syncLabel = useMemo(() => {
    if (syncState === 'saving') {
      return 'Saving';
    }
    if (syncState === 'pending') {
      return 'Changes pending';
    }
    if (syncState === 'saved') {
      return 'Saved';
    }
    if (syncState === 'offline') {
      return 'Saved on device';
    }
    if (syncState === 'error') {
      return 'Sync issue';
    }
    return dirty ? 'Unsaved changes' : 'Ready';
  }, [dirty, syncState]);

  if (loading || !hydrated) {
    return (
      <section className="workspace-state" aria-live="polite" aria-busy="true">
        <Spinner label="Loading your CV" />
        <div className="workspace-state-copy">
          <h1>Opening your CV</h1>
          <p>Preparing the editor and checking for safely stored changes.</p>
        </div>
      </section>
    );
  }

  if (error && initialCvId && mode !== 'editor') {
    return (
      <EmptyState
        title="We could not open this CV"
        description={error}
        action={
          <div className="button-row">
            <Button onClick={() => loadDocument(String(initialCvId))}>
              Try again
            </Button>
            <Button href="/" variant="secondary">
              Create another CV
            </Button>
          </div>
        }
      />
    );
  }

  if (mode === 'choice') {
    return (
      <section className="workspace">
        <div className="page-heading">
          <Badge variant="accent">No account needed to begin</Badge>
          <h1>Build a strong, recruiter-ready CV</h1>
          <p>
            Start with guided fields or import an existing document. You can
            edit and preview your CV before creating an account to download it.
          </p>
        </div>

        {error ? (
          <Alert variant={unavailable ? 'warning' : 'danger'}>{error}</Alert>
        ) : null}

        {localDraftAvailable ? (
          <Alert
            variant="info"
            title="A draft is saved on this device"
            actions={
              <div className="button-row">
                <Button onClick={handleContinueLocal}>Continue draft</Button>
                <Button variant="secondary" onClick={handleDiscardLocal}>
                  Discard draft
                </Button>
              </div>
            }
          >
            Continue where you left off, or discard the local copy and begin
            again.
          </Alert>
        ) : null}

        <div className="choice-grid">
          <Card>
            <div className="card-content">
              <h2>Create a CV step by step</h2>
              <p>
                Add your experience, education and skills with practical
                writing guidance for each section.
              </p>
              <Button onClick={handleStartNew}>Create a new CV</Button>
            </div>
          </Card>

          <Card>
            <div className="card-content">
              <h2>Import an existing CV</h2>
              <p>
                Upload a PDF, Word, OpenDocument, RTF, text or JSON file and
                turn it into an editable draft.
              </p>
              <Button variant="secondary" onClick={() => setMode('import')}>
                Import a document
              </Button>
            </div>
          </Card>
        </div>
      </section>
    );
  }

  if (mode === 'import') {
    return (
      <section className="workspace">
        <div className="page-heading">
          <Badge variant="accent">Document import</Badge>
          <h1>Turn your existing CV into an editable draft</h1>
          <p>
            We extract the useful content, organize it into standard CV
            sections and flag anything that may need your attention.
          </p>
        </div>

        {error ? (
          <Alert variant={unavailable ? 'warning' : 'danger'}>{error}</Alert>
        ) : null}

        <ImportPanel
          csrfToken={csrfToken}
          onComplete={handleImportComplete}
          onSuccess={handleImportComplete}
          onImported={handleImportComplete}
        />

        <div className="button-row">
          <Button variant="secondary" onClick={() => setMode('choice')}>
            Back to options
          </Button>
          <Button variant="ghost" onClick={handleStartNew}>
            Create manually instead
          </Button>
        </div>
      </section>
    );
  }

  return (
    <section className="workspace">
      <div className="workspace-heading">
        <div className="workspace-heading-copy">
          <Badge
            variant={
              syncState === 'error'
                ? 'danger'
                : syncState === 'offline'
                  ? 'warning'
                  : 'success'
            }
          >
            {syncLabel}
          </Badge>
          <h1>{title.trim() || 'Your CV draft'}</h1>
          <p>
            Edit each section, review the recruiter-facing preview, then save a
            version or export when you are ready.
          </p>
        </div>

        <div className="workspace-actions">
          <Button
            variant="secondary"
            loading={syncState === 'saving'}
            disabled={syncState === 'saving'}
            onClick={() => saveDraft({ explicit: true })}
          >
            Save
          </Button>
          <Button
            variant="secondary"
            loading={versionSaving}
            disabled={versionSaving || syncState === 'saving'}
            onClick={handleCreateVersion}
          >
            Save version
          </Button>
          <Button onClick={() => setExportOpen(true)}>Export CV</Button>
        </div>
      </div>

      {error ? (
        <Alert
          variant={unavailable ? 'warning' : 'danger'}
          title={unavailable ? 'Working offline' : 'Your CV needs attention'}
          actions={
            unavailable && documentId ? (
              <Button
                variant="secondary"
                onClick={() => saveDraft({ explicit: true })}
              >
                Retry synchronization
              </Button>
            ) : null
          }
        >
          {error}
        </Alert>
      ) : null}

      {localDraftAvailable ? (
        <Alert
          variant="warning"
          title="A newer local draft is available"
          actions={
            <div className="button-row">
              <Button onClick={handleContinueLocal}>Use local draft</Button>
              <Button variant="secondary" onClick={handleDiscardLocal}>
                Keep server copy
              </Button>
            </div>
          }
        >
          This device contains changes newer than the last synchronized copy.
        </Alert>
      ) : null}

      <div className="workspace-meta">
        <Field
          label="CV title"
          hint="Use a clear private label, such as “Product manager — fintech”."
        >
          <Input
            name="cvTitle"
            value={title}
            onChange={handleTitleChange}
            maxLength={160}
            autoComplete="off"
            placeholder="Target role or application"
          />
        </Field>

        <div className="workspace-sync" aria-live="polite">
          <Badge>{syncLabel}</Badge>
          {lastSavedAt ? (
            <p>
              Last saved{' '}
              {new Date(lastSavedAt).toLocaleString(undefined, {
                dateStyle: 'medium',
                timeStyle: 'short',
              })}
            </p>
          ) : (
            <p>Your work is stored locally while you edit.</p>
          )}
        </div>
      </div>

      <div className="view-switcher" aria-label="CV workspace view">
        <Button
          variant={activeView === 'edit' ? 'primary' : 'secondary'}
          aria-pressed={activeView === 'edit'}
          onClick={() => setActiveView('edit')}
        >
          Edit
        </Button>
        <Button
          variant={activeView === 'preview' ? 'primary' : 'secondary'}
          aria-pressed={activeView === 'preview'}
          onClick={() => setActiveView('preview')}
        >
          Preview
        </Button>
      </div>

      <div className="workspace-panels">
        <div
          className={
            activeView === 'edit'
              ? 'workspace-panel workspace-panel-active'
              : 'workspace-panel'
          }
          aria-hidden={activeView !== 'edit'}
        >
          <CVEditor
            cv={cv}
            value={cv}
            onChange={handleCvChange}
            disabled={syncState === 'saving'}
          />
        </div>

        <div
          className={
            activeView === 'preview'
              ? 'workspace-panel workspace-panel-active'
              : 'workspace-panel'
          }
          aria-hidden={activeView !== 'preview'}
        >
          <CVPreview cv={cv} value={cv} title={title} />
        </div>
      </div>

      <ExportModal
        open={exportOpen}
        isOpen={exportOpen}
        onClose={() => setExportOpen(false)}
        cvId={documentId}
        documentId={documentId}
        cv={cv}
        title={title}
        onSave={() => saveDraft({ explicit: true })}
      />
    </section>
  );
}