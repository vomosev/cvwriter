'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../auth/AuthProvider';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Modal,
  Spinner,
  Table,
} from '../ui/Primitives';
import { apiRequest } from '../../src/lib/apiClient';

function getDocumentId(document) {
  return document?.id ?? document?.documentId ?? document?.document_id ?? null;
}

function getDocumentContent(document) {
  return document?.content ?? document?.cv ?? document?.data ?? {};
}

function getDocumentTitle(document) {
  const content = getDocumentContent(document);
  return (
    document?.title ||
    content?.title ||
    content?.contact?.fullName ||
    content?.personal?.fullName ||
    'Untitled CV'
  );
}

function getTargetRole(document) {
  const content = getDocumentContent(document);
  return (
    document?.targetRole ||
    document?.target_role ||
    content?.targetRole ||
    content?.headline ||
    'General application'
  );
}

function getStatus(document) {
  const status = String(document?.status || 'draft').trim().toLowerCase();
  return status || 'draft';
}

function getStatusVariant(status) {
  if (status === 'ready' || status === 'complete' || status === 'completed') {
    return 'success';
  }

  if (status === 'archived') {
    return 'neutral';
  }

  if (status === 'review' || status === 'in_review') {
    return 'warning';
  }

  return 'accent';
}

function formatStatus(status) {
  return status
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function formatUpdatedDate(document) {
  const value =
    document?.updatedAt ||
    document?.updated_at ||
    document?.createdAt ||
    document?.created_at;

  if (!value) {
    return 'Not recorded';
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'Not recorded';
  }

  return new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

function normalizeDocuments(response) {
  const possibleDocuments =
    response?.documents ?? response?.cvs ?? response?.data ?? response;

  return Array.isArray(possibleDocuments) ? possibleDocuments : [];
}

function isUnavailableError(error) {
  const code = String(error?.code || '').toUpperCase();
  const message = String(error?.message || '').toLowerCase();

  return (
    error?.status === 0 ||
    code === 'API_UNAVAILABLE' ||
    code === 'NETWORK_ERROR' ||
    code === 'ECONNREFUSED' ||
    message.includes('failed to fetch') ||
    message.includes('network') ||
    message.includes('unavailable')
  );
}

function getErrorMessage(error, fallback) {
  if (typeof error?.message === 'string' && error.message.trim()) {
    return error.message;
  }

  return fallback;
}

export default function DashboardView() {
  const router = useRouter();
  const {
    user,
    csrfToken,
    loading: authLoading,
    error: authError,
    refresh,
  } = useAuth();

  const [mounted, setMounted] = useState(false);
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [actionError, setActionError] = useState('');
  const [busyDocumentId, setBusyDocumentId] = useState(null);
  const [documentToDelete, setDocumentToDelete] = useState(null);
  const [requestVersion, setRequestVersion] = useState(0);

  const isAuthenticated = Boolean(
    user &&
      (user.email ||
        user.EMAILADDRESS ||
        user.id ||
        user.ID ||
        user.authenticated === true)
  );

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted || authLoading || !isAuthenticated) {
      return undefined;
    }

    const controller = new AbortController();

    async function loadDocuments() {
      setLoading(true);
      setLoadError(null);

      try {
        const response = await apiRequest('/api/cvs', {
          method: 'GET',
          signal: controller.signal,
        });

        if (!controller.signal.aborted) {
          setDocuments(normalizeDocuments(response));
        }
      } catch (error) {
        if (!controller.signal.aborted && error?.name !== 'AbortError') {
          setLoadError(error);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadDocuments();

    return () => {
      controller.abort();
    };
  }, [authLoading, isAuthenticated, mounted, requestVersion]);

  const selectedDeleteTitle = useMemo(
    () => (documentToDelete ? getDocumentTitle(documentToDelete) : ''),
    [documentToDelete]
  );

  const retryLoading = useCallback(() => {
    setLoadError(null);
    setActionError('');
    setRequestVersion((current) => current + 1);
  }, []);

  const navigateToCreate = useCallback(() => {
    router.push('/');
  }, [router]);

  const navigateToLogin = useCallback(() => {
    router.push('/login');
  }, [router]);

  const navigateToSignup = useCallback(() => {
    router.push('/signup');
  }, [router]);

  const editDocument = useCallback(
    (document) => {
      const id = getDocumentId(document);

      if (id) {
        router.push(`/cv/${encodeURIComponent(String(id))}`);
      }
    },
    [router]
  );

  const duplicateDocument = useCallback(
    async (document) => {
      const id = getDocumentId(document);

      if (!id || busyDocumentId) {
        return;
      }

      setBusyDocumentId(id);
      setActionError('');

      try {
        const response = await apiRequest(
          `/api/cvs/${encodeURIComponent(String(id))}/duplicate`,
          {
            method: 'POST',
            body: {},
            csrfToken,
            headers: csrfToken
              ? {
                  'X-CSRF-Token': csrfToken,
                }
              : undefined,
          }
        );

        const duplicatedDocument =
          response?.document ?? response?.cv ?? response?.data;

        if (duplicatedDocument && getDocumentId(duplicatedDocument)) {
          setDocuments((current) => [duplicatedDocument, ...current]);
        } else {
          setRequestVersion((current) => current + 1);
        }
      } catch (error) {
        if (error?.status === 401 && typeof refresh === 'function') {
          await refresh();
        }

        setActionError(
          getErrorMessage(
            error,
            'We could not duplicate this CV. Please try again.'
          )
        );
      } finally {
        setBusyDocumentId(null);
      }
    },
    [busyDocumentId, csrfToken, refresh]
  );

  const confirmDelete = useCallback(async () => {
    const id = getDocumentId(documentToDelete);

    if (!id || busyDocumentId) {
      return;
    }

    setBusyDocumentId(id);
    setActionError('');

    try {
      await apiRequest(`/api/cvs/${encodeURIComponent(String(id))}`, {
        method: 'DELETE',
        csrfToken,
        headers: csrfToken
          ? {
              'X-CSRF-Token': csrfToken,
            }
          : undefined,
      });

      setDocuments((current) =>
        current.filter((document) => getDocumentId(document) !== id)
      );
      setDocumentToDelete(null);
    } catch (error) {
      if (error?.status === 401 && typeof refresh === 'function') {
        await refresh();
      }

      setActionError(
        getErrorMessage(error, 'We could not delete this CV. Please try again.')
      );
    } finally {
      setBusyDocumentId(null);
    }
  }, [busyDocumentId, csrfToken, documentToDelete, refresh]);

  const renderActions = (document, compact = false) => {
    const id = getDocumentId(document);
    const title = getDocumentTitle(document);
    const isBusy = busyDocumentId === id;

    return (
      <div className={compact ? 'card-actions' : 'table-actions'}>
        <Button
          type="button"
          variant="secondary"
          size="small"
          onClick={() => editDocument(document)}
          disabled={!id || isBusy}
          aria-label={`Edit ${title}`}
        >
          Edit
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="small"
          onClick={() => duplicateDocument(document)}
          disabled={!id || Boolean(busyDocumentId)}
          loading={isBusy}
          aria-label={`Duplicate ${title}`}
        >
          Duplicate
        </Button>
        <Button
          type="button"
          variant="danger"
          size="small"
          onClick={() => {
            setActionError('');
            setDocumentToDelete(document);
          }}
          disabled={!id || Boolean(busyDocumentId)}
          aria-label={`Delete ${title}`}
        >
          Delete
        </Button>
      </div>
    );
  };

  if (!mounted || authLoading) {
    return (
      <section className="dashboard-view" aria-labelledby="dashboard-title">
        <div className="page-heading">
          <div>
            <p className="eyebrow">Your CV library</p>
            <h1 id="dashboard-title">Saved CVs</h1>
            <p>Review, update and tailor your CVs for each opportunity.</p>
          </div>
        </div>
        <Card className="async-panel">
          <div className="loading-state" role="status" aria-live="polite">
            <Spinner label="Checking your account" />
            <p>Checking your account and preparing your saved CVs.</p>
          </div>
        </Card>
      </section>
    );
  }

  if (!isAuthenticated) {
    if (authError && isUnavailableError(authError)) {
      return (
        <section className="dashboard-view" aria-labelledby="dashboard-title">
          <div className="page-heading">
            <div>
              <p className="eyebrow">Your CV library</p>
              <h1 id="dashboard-title">Saved CVs</h1>
              <p>Review, update and tailor your CVs for each opportunity.</p>
            </div>
          </div>
          <Card className="async-panel">
            <EmptyState
              title="Your CV library is temporarily unavailable"
              description="We could not reach the CV Writer service. Your browser draft is safe, and you can continue writing while the connection recovers."
              action={
                <div className="button-group">
                  <Button type="button" onClick={refresh}>
                    Try again
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={navigateToCreate}
                  >
                    Continue writing
                  </Button>
                </div>
              }
            />
          </Card>
        </section>
      );
    }

    return (
      <section className="dashboard-view" aria-labelledby="dashboard-title">
        <div className="page-heading">
          <div>
            <p className="eyebrow">Your CV library</p>
            <h1 id="dashboard-title">Sign in to see saved CVs</h1>
            <p>
              Your account keeps tailored CV versions together and unlocks
              recruiter-ready downloads.
            </p>
          </div>
        </div>
        <Card className="async-panel">
          <EmptyState
            title="Your saved CVs are linked to your account"
            description="Sign in to continue editing existing CVs, or create an account to claim the draft stored in this browser."
            action={
              <div className="button-group">
                <Button type="button" onClick={navigateToLogin}>
                  Sign in
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={navigateToSignup}
                >
                  Create account
                </Button>
              </div>
            }
          />
        </Card>
      </section>
    );
  }

  return (
    <section className="dashboard-view" aria-labelledby="dashboard-title">
      <div className="page-heading page-heading-with-actions">
        <div>
          <p className="eyebrow">Your CV library</p>
          <h1 id="dashboard-title">Saved CVs</h1>
          <p>Review, update and tailor your CVs for each opportunity.</p>
        </div>
        <Button type="button" onClick={navigateToCreate}>
          Create a CV
        </Button>
      </div>

      {actionError ? (
        <Alert variant="danger" title="The action could not be completed">
          <p>{actionError}</p>
        </Alert>
      ) : null}

      {loading ? (
        <Card className="async-panel">
          <div className="loading-state" role="status" aria-live="polite">
            <Spinner label="Loading saved CVs" />
            <p>Loading your latest CV titles, roles and update dates.</p>
          </div>
        </Card>
      ) : null}

      {!loading && loadError && isUnavailableError(loadError) ? (
        <Card className="async-panel">
          <EmptyState
            title="Your saved CVs are temporarily unavailable"
            description="The CV Writer service could not be reached. Please check your connection and try again."
            action={
              <Button type="button" onClick={retryLoading}>
                Try again
              </Button>
            }
          />
        </Card>
      ) : null}

      {!loading && loadError && !isUnavailableError(loadError) ? (
        <Card className="async-panel">
          <Alert variant="danger" title="We could not load your CVs">
            <p>
              {getErrorMessage(
                loadError,
                'An unexpected error occurred while loading your CV library.'
              )}
            </p>
            <div className="alert-actions">
              <Button type="button" onClick={retryLoading}>
                Try again
              </Button>
            </div>
          </Alert>
        </Card>
      ) : null}

      {!loading && !loadError && documents.length === 0 ? (
        <Card className="async-panel">
          <EmptyState
            title="Create your first tailored CV"
            description="Start with guided fields or import an existing document. Your saved CV will appear here with its latest version."
            action={
              <Button type="button" onClick={navigateToCreate}>
                Create a CV
              </Button>
            }
          />
        </Card>
      ) : null}

      {!loading && !loadError && documents.length > 0 ? (
        <>
          <div className="dashboard-table-view">
            <Table caption="Your saved CVs">
              <thead>
                <tr>
                  <th scope="col">CV title</th>
                  <th scope="col">Target role</th>
                  <th scope="col">Updated</th>
                  <th scope="col">Status</th>
                  <th scope="col">
                    <span className="visually-hidden">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {documents.map((document, index) => {
                  const id = getDocumentId(document);
                  const status = getStatus(document);

                  return (
                    <tr key={id || `cv-${index}`}>
                      <td>
                        <span className="table-primary user-content">
                          {getDocumentTitle(document)}
                        </span>
                      </td>
                      <td>
                        <span className="user-content">
                          {getTargetRole(document)}
                        </span>
                      </td>
                      <td>{formatUpdatedDate(document)}</td>
                      <td>
                        <Badge variant={getStatusVariant(status)}>
                          {formatStatus(status)}
                        </Badge>
                      </td>
                      <td>{renderActions(document)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          </div>

          <div className="dashboard-card-view">
            <div className="dashboard-card-list">
              {documents.map((document, index) => {
                const id = getDocumentId(document);
                const status = getStatus(document);

                return (
                  <Card key={id || `cv-card-${index}`} className="cv-list-card">
                    <div className="cv-list-card-header">
                      <div className="cv-list-card-title">
                        <h2 className="user-content">
                          {getDocumentTitle(document)}
                        </h2>
                        <p className="user-content">
                          {getTargetRole(document)}
                        </p>
                      </div>
                      <Badge variant={getStatusVariant(status)}>
                        {formatStatus(status)}
                      </Badge>
                    </div>
                    <dl className="metadata-list">
                      <div>
                        <dt>Last updated</dt>
                        <dd>{formatUpdatedDate(document)}</dd>
                      </div>
                    </dl>
                    {renderActions(document, true)}
                  </Card>
                );
              })}
            </div>
          </div>
        </>
      ) : null}

      <Modal
        open={Boolean(documentToDelete)}
        onClose={() => {
          if (!busyDocumentId) {
            setDocumentToDelete(null);
            setActionError('');
          }
        }}
        title="Delete this CV?"
      >
        <div className="modal-content">
          <p>
            <strong className="user-content">{selectedDeleteTitle}</strong> and
            its saved versions will be permanently removed. This action cannot
            be undone.
          </p>

          {actionError ? (
            <Alert variant="danger" title="The CV was not deleted">
              <p>{actionError}</p>
            </Alert>
          ) : null}

          <div className="modal-actions">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setDocumentToDelete(null);
                setActionError('');
              }}
              disabled={Boolean(busyDocumentId)}
            >
              Keep CV
            </Button>
            <Button
              type="button"
              variant="danger"
              onClick={confirmDelete}
              loading={Boolean(busyDocumentId)}
              disabled={Boolean(busyDocumentId)}
            >
              Delete permanently
            </Button>
          </div>
        </div>
      </Modal>
    </section>
  );
}