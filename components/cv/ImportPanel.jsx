'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../../src/lib/apiClient';
import { Alert, Button, Card, Spinner } from '../ui/Primitives';
import { UploadIcon } from '../ui/Icons';
import HelpTip from '../help/HelpTip';

const ACCEPTED_EXTENSIONS = ['pdf', 'doc', 'docx', 'odt', 'rtf', 'txt', 'json'];
const ACCEPT_ATTRIBUTE = ACCEPTED_EXTENSIONS.map((extension) => `.${extension}`).join(',');
const DEFAULT_MAX_BYTES = 10 * 1024 * 1024;

function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 KB';
  }

  const megabytes = bytes / (1024 * 1024);
  if (megabytes >= 1) {
    return `${megabytes.toFixed(megabytes >= 10 ? 0 : 1)} MB`;
  }

  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function getExtension(fileName) {
  const parts = String(fileName || '').toLowerCase().split('.');
  return parts.length > 1 ? parts.pop() : '';
}

function getErrorMessage(error) {
  if (error?.name === 'AbortError') {
    return 'The import was cancelled. Your original document was not changed.';
  }

  if (typeof error?.message === 'string' && error.message.trim()) {
    return error.message.trim();
  }

  return 'We could not import this document. Check the file and try again.';
}

export default function ImportPanel({
  csrfToken,
  onImport,
  onImported,
  onCancel,
  disabled = false,
  maxBytes = DEFAULT_MAX_BYTES,
}) {
  const inputRef = useRef(null);
  const abortControllerRef = useRef(null);
  const progressTimerRef = useRef(null);
  const mountedRef = useRef(true);

  const [file, setFile] = useState(null);
  const [status, setStatus] = useState('empty');
  const [progress, setProgress] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [message, setMessage] = useState('');
  const [warnings, setWarnings] = useState([]);

  const clearProgressTimer = useCallback(() => {
    if (progressTimerRef.current) {
      window.clearInterval(progressTimerRef.current);
      progressTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
      clearProgressTimer();
      abortControllerRef.current?.abort();
    };
  }, [clearProgressTimer]);

  const validateFile = useCallback(
    (candidate) => {
      if (!candidate) {
        return 'Choose a document to import.';
      }

      const extension = getExtension(candidate.name);
      if (!ACCEPTED_EXTENSIONS.includes(extension)) {
        return 'Choose a PDF, DOC, DOCX, ODT, RTF, TXT, or JSON file.';
      }

      if (candidate.size <= 0) {
        return 'This file is empty. Choose a document that contains your CV.';
      }

      if (candidate.size > maxBytes) {
        return `This file is larger than the ${formatFileSize(maxBytes)} import limit.`;
      }

      return '';
    },
    [maxBytes],
  );

  const selectFile = useCallback(
    (candidate) => {
      if (disabled || status === 'uploading') {
        return;
      }

      const validationMessage = validateFile(candidate);
      setWarnings([]);
      setProgress(0);

      if (validationMessage) {
        setFile(null);
        setStatus('error');
        setMessage(validationMessage);
        if (inputRef.current) {
          inputRef.current.value = '';
        }
        return;
      }

      setFile(candidate);
      setStatus('ready');
      setMessage('');
    },
    [disabled, status, validateFile],
  );

  const handleInputChange = (event) => {
    selectFile(event.target.files?.[0] || null);
  };

  const handleDragEnter = (event) => {
    event.preventDefault();
    event.stopPropagation();

    if (!disabled && status !== 'uploading') {
      setIsDragging(true);
    }
  };

  const handleDragOver = (event) => {
    event.preventDefault();
    event.stopPropagation();

    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = disabled ? 'none' : 'copy';
    }

    if (!disabled && status !== 'uploading') {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (event) => {
    event.preventDefault();
    event.stopPropagation();

    if (!event.currentTarget.contains(event.relatedTarget)) {
      setIsDragging(false);
    }
  };

  const handleDrop = (event) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);

    if (disabled || status === 'uploading') {
      return;
    }

    selectFile(event.dataTransfer.files?.[0] || null);
  };

  const startImport = useCallback(async () => {
    if (!file || disabled || status === 'uploading') {
      return;
    }

    const validationMessage = validateFile(file);
    if (validationMessage) {
      setStatus('error');
      setMessage(validationMessage);
      return;
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    clearProgressTimer();
    setStatus('uploading');
    setMessage('');
    setWarnings([]);
    setProgress(8);

    progressTimerRef.current = window.setInterval(() => {
      setProgress((current) => {
        if (current >= 90) {
          return current;
        }

        const increment = current < 45 ? 8 : current < 75 ? 4 : 2;
        return Math.min(90, current + increment);
      });
    }, 400);

    try {
      const formData = new FormData();
      formData.append('document', file);

      const response = await apiRequest('/api/documents/import', {
        method: 'POST',
        body: formData,
        csrfToken,
        signal: controller.signal,
      });

      if (!mountedRef.current) {
        return;
      }

      clearProgressTimer();
      setProgress(100);
      setStatus('success');

      const responseWarnings = Array.isArray(response?.warnings) ? response.warnings : [];
      setWarnings(responseWarnings);
      setMessage(
        responseWarnings.length > 0
          ? 'Your document was imported. Review the highlighted details before saving.'
          : 'Your document was imported and is ready to review.',
      );

      const importedDocument = response?.document || response?.cv || response?.data || response;
      const callback = onImport || onImported;
      if (typeof callback === 'function') {
        callback(importedDocument, responseWarnings);
      }
    } catch (error) {
      if (!mountedRef.current) {
        return;
      }

      clearProgressTimer();
      setProgress(0);
      setStatus(error?.name === 'AbortError' ? 'cancelled' : 'error');
      setMessage(getErrorMessage(error));
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
    }
  }, [
    clearProgressTimer,
    csrfToken,
    disabled,
    file,
    onImport,
    onImported,
    status,
    validateFile,
  ]);

  const cancelImport = () => {
    abortControllerRef.current?.abort();
    clearProgressTimer();
    setProgress(0);
    setStatus('cancelled');
    setMessage('The import was cancelled. You can retry with the same file.');
    if (typeof onCancel === 'function') {
      onCancel();
    }
  };

  const resetImporter = () => {
    abortControllerRef.current?.abort();
    clearProgressTimer();
    setFile(null);
    setStatus('empty');
    setProgress(0);
    setMessage('');
    setWarnings([]);
    setIsDragging(false);

    if (inputRef.current) {
      inputRef.current.value = '';
    }
  };

  const dropZoneClassName = [
    'import-dropzone',
    isDragging ? 'import-dropzone--active' : '',
    disabled ? 'import-dropzone--disabled' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const isUploading = status === 'uploading';

  return (
    <Card className="import-panel">
      <section className="import-panel__content" aria-labelledby="import-panel-title">
        <div className="section-heading-row">
          <div className="section-heading-copy">
            <h2 id="import-panel-title">Import an existing CV</h2>
            <p>
              Bring in your current document and we will organise its content into an
              ATS-friendly draft that you can review and edit.
            </p>
          </div>
          <HelpTip
            label="Document import help"
            content="For the best result, use a text-based document with clear headings such as Experience, Education, and Skills. Scanned image-only PDFs may contain less usable text."
          >
            For the best result, use a text-based document with clear headings such as
            Experience, Education, and Skills. Scanned image-only PDFs may contain less
            usable text.
          </HelpTip>
        </div>

        <div
          className={dropZoneClassName}
          onDragEnter={handleDragEnter}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          aria-disabled={disabled || isUploading}
        >
          <UploadIcon className="icon icon--large" aria-hidden="true" />
          <div className="import-dropzone__copy">
            <p className="import-dropzone__title">
              {isDragging ? 'Drop your document here' : 'Drag your CV here'}
            </p>
            <p id="import-file-guidance" className="text-muted">
              PDF, DOC, DOCX, ODT, RTF, TXT, or JSON, up to {formatFileSize(maxBytes)}.
            </p>
          </div>

          <label
            className={[
              'button',
              'button--secondary',
              disabled || isUploading ? 'button--disabled' : '',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            Choose document
            <input
              ref={inputRef}
              className="visually-hidden"
              type="file"
              name="document"
              accept={ACCEPT_ATTRIBUTE}
              onChange={handleInputChange}
              aria-describedby="import-file-guidance"
              disabled={disabled || isUploading}
            />
          </label>
        </div>

        <div className="import-panel__status" aria-live="polite">
          {status === 'empty' && (
            <div className="import-empty-state">
              <p className="text-muted">
                No document selected. Your file is only used to create this CV draft and
                the original upload is not retained.
              </p>
            </div>
          )}

          {status === 'ready' && file && (
            <div className="import-file-summary">
              <div className="user-content">
                <p className="import-file-summary__name">{file.name}</p>
                <p className="text-muted">{formatFileSize(file.size)} ready to import</p>
              </div>
              <div className="button-group">
                <Button type="button" onClick={startImport} disabled={disabled}>
                  Import document
                </Button>
                <Button type="button" variant="secondary" onClick={resetImporter}>
                  Choose another
                </Button>
              </div>
            </div>
          )}

          {status === 'uploading' && file && (
            <div className="import-progress">
              <div className="import-progress__heading">
                <div className="user-content">
                  <p className="import-file-summary__name">{file.name}</p>
                  <p className="text-muted">Uploading and structuring your CV…</p>
                </div>
                <Spinner label="Importing document" />
              </div>
              <progress
                className="progress"
                value={progress}
                max="100"
                aria-label={`Import progress: ${progress}%`}
              >
                {progress}%
              </progress>
              <div className="button-group">
                <Button type="button" variant="secondary" onClick={cancelImport}>
                  Cancel import
                </Button>
              </div>
            </div>
          )}

          {status === 'success' && (
            <div className="import-result">
              <Alert variant="success" title="Import complete">
                {message}
              </Alert>

              {warnings.length > 0 && (
                <Alert variant="warning" title="Details to review">
                  <ul className="compact-list">
                    {warnings.map((warning, index) => (
                      <li key={`${String(warning)}-${index}`}>{String(warning)}</li>
                    ))}
                  </ul>
                </Alert>
              )}

              <div className="button-group">
                <Button type="button" variant="secondary" onClick={resetImporter}>
                  Import another document
                </Button>
              </div>
            </div>
          )}

          {(status === 'error' || status === 'cancelled') && (
            <div className="import-result">
              <Alert
                variant={status === 'cancelled' ? 'warning' : 'danger'}
                title={status === 'cancelled' ? 'Import cancelled' : 'Import unsuccessful'}
              >
                {message}
              </Alert>
              <div className="button-group">
                {file && (
                  <Button type="button" onClick={startImport} disabled={disabled}>
                    Retry import
                  </Button>
                )}
                <Button type="button" variant="secondary" onClick={resetImporter}>
                  Choose another document
                </Button>
              </div>
            </div>
          )}
        </div>
      </section>
    </Card>
  );
}