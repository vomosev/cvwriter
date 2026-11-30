"use client";

import { useEffect, useRef, useState } from "react";
import { useAuth } from "../auth/AuthProvider";
import { Alert, Button, Modal, Spinner } from "../ui/Primitives";
import {
  DownloadIcon,
  ErrorIcon,
  SuccessIcon,
  WarningIcon,
} from "../ui/Icons";
import * as apiClient from "../../src/lib/apiClient";

const EXPORT_FORMATS = [
  {
    value: "pdf",
    label: "PDF",
    description: "Best for sharing a polished, fixed-layout CV.",
    extension: "pdf",
    contentType: "application/pdf",
  },
  {
    value: "docx",
    label: "DOCX",
    description: "Editable in Microsoft Word and compatible office apps.",
    extension: "docx",
    contentType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  },
  {
    value: "txt",
    label: "Plain text",
    description: "Useful for job portals and simple ATS text fields.",
    extension: "txt",
    contentType: "text/plain;charset=utf-8",
  },
  {
    value: "json",
    label: "JSON",
    description: "A structured backup that can be imported again later.",
    extension: "json",
    contentType: "application/json",
  },
];

function sanitizeFilename(value) {
  const normalized = String(value || "cv")
    .trim()
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^\.+|\.+$/g, "");

  return normalized || "cv";
}

function filenameFromDisposition(disposition) {
  if (!disposition) {
    return "";
  }

  const encodedMatch = disposition.match(/filename\*=UTF-8''([^;]+)/i);
  if (encodedMatch) {
    try {
      return decodeURIComponent(encodedMatch[1].replace(/["']/g, ""));
    } catch {
      return encodedMatch[1].replace(/["']/g, "");
    }
  }

  const plainMatch = disposition.match(/filename="?([^";]+)"?/i);
  return plainMatch ? plainMatch[1].trim() : "";
}

async function requestBinary(path, options) {
  if (typeof apiClient.requestBinary === "function") {
    return apiClient.requestBinary(path, options);
  }

  if (typeof apiClient.downloadBinary === "function") {
    return apiClient.downloadBinary(path, options);
  }

  if (typeof apiClient.apiRequest === "function") {
    return apiClient.apiRequest(path, {
      ...options,
      binary: true,
      parseAs: "blob",
      responseType: "blob",
    });
  }

  if (typeof apiClient.request === "function") {
    return apiClient.request(path, {
      ...options,
      binary: true,
      parseAs: "blob",
      responseType: "blob",
    });
  }

  throw Object.assign(new Error("The download service is unavailable."), {
    code: "API_UNAVAILABLE",
    unavailable: true,
  });
}

async function normalizeBinaryResult(result, format) {
  if (result instanceof Blob) {
    return { blob: result, filename: "" };
  }

  if (result instanceof Response) {
    if (!result.ok) {
      let message = "The CV could not be exported.";
      try {
        const errorBody = await result.json();
        message = errorBody?.error?.message || errorBody?.message || message;
      } catch {
        // The response did not contain a JSON error body.
      }

      throw Object.assign(new Error(message), { status: result.status });
    }

    return {
      blob: await result.blob(),
      filename: filenameFromDisposition(
        result.headers.get("content-disposition")
      ),
    };
  }

  if (result?.blob instanceof Blob) {
    return {
      blob: result.blob,
      filename:
        result.filename ||
        filenameFromDisposition(
          result.headers?.get?.("content-disposition") ||
            result.headers?.["content-disposition"]
        ),
    };
  }

  if (result?.data instanceof Blob) {
    return {
      blob: result.data,
      filename:
        result.filename ||
        filenameFromDisposition(
          result.headers?.get?.("content-disposition") ||
            result.headers?.["content-disposition"]
        ),
    };
  }

  if (result instanceof ArrayBuffer || ArrayBuffer.isView(result)) {
    return {
      blob: new Blob([result], { type: format.contentType }),
      filename: "",
    };
  }

  if (
    result?.data instanceof ArrayBuffer ||
    ArrayBuffer.isView(result?.data)
  ) {
    return {
      blob: new Blob([result.data], { type: format.contentType }),
      filename: result.filename || "",
    };
  }

  throw new Error("The export service returned an invalid download.");
}

function isUnavailableError(error) {
  return Boolean(
    error?.unavailable ||
      error?.code === "API_UNAVAILABLE" ||
      error?.code === "NETWORK_ERROR" ||
      error?.code === "ECONNREFUSED" ||
      error?.status === 0 ||
      error instanceof TypeError
  );
}

export function ExportModal({
  open,
  isOpen,
  onClose,
  cvId,
  documentId,
  id,
  title,
  cvTitle,
}) {
  const visible = Boolean(open ?? isOpen);
  const resolvedId = cvId || documentId || id;
  const resolvedTitle = cvTitle || title || "My CV";
  const { user, csrfToken, loading: authLoading } = useAuth();
  const [selectedFormat, setSelectedFormat] = useState("pdf");
  const [status, setStatus] = useState("idle");
  const [message, setMessage] = useState("");
  const abortControllerRef = useRef(null);
  const objectUrlRef = useRef("");

  const revokeObjectUrl = () => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = "";
    }
  };

  useEffect(() => {
    if (visible) {
      setStatus("idle");
      setMessage("");
    } else {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      revokeObjectUrl();
    }
  }, [visible]);

  useEffect(
    () => () => {
      abortControllerRef.current?.abort();
      revokeObjectUrl();
    },
    []
  );

  const goToAuthentication = (destination) => {
    const returnTo =
      typeof window === "undefined"
        ? "/dashboard"
        : `${window.location.pathname}${window.location.search}`;
    window.location.assign(
      `${destination}?returnTo=${encodeURIComponent(returnTo)}`
    );
  };

  const handleExport = async () => {
    if (!user || !resolvedId || status === "loading") {
      return;
    }

    const format =
      EXPORT_FORMATS.find((item) => item.value === selectedFormat) ||
      EXPORT_FORMATS[0];

    abortControllerRef.current?.abort();
    revokeObjectUrl();

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setStatus("loading");
    setMessage(`Preparing your ${format.label} file.`);

    try {
      const result = await requestBinary(
        `/api/cvs/${encodeURIComponent(resolvedId)}/exports`,
        {
          method: "POST",
          body: { format: format.value },
          json: { format: format.value },
          csrfToken,
          signal: controller.signal,
        }
      );

      const binary = await normalizeBinaryResult(result, format);

      if (!binary.blob.size) {
        throw new Error("The generated export was empty. Please try again.");
      }

      const filename =
        binary.filename ||
        `${sanitizeFilename(resolvedTitle)}.${format.extension}`;
      const objectUrl = URL.createObjectURL(binary.blob);
      objectUrlRef.current = objectUrl;

      const downloadLink = document.createElement("a");
      downloadLink.href = objectUrl;
      downloadLink.download = filename;
      downloadLink.rel = "noopener";
      document.body.appendChild(downloadLink);
      downloadLink.click();
      downloadLink.remove();

      window.setTimeout(() => {
        if (objectUrlRef.current === objectUrl) {
          revokeObjectUrl();
        } else {
          URL.revokeObjectURL(objectUrl);
        }
      }, 0);

      setStatus("success");
      setMessage(
        `${format.label} export created. Check your browser downloads.`
      );
    } catch (error) {
      if (error?.name === "AbortError") {
        return;
      }

      if (isUnavailableError(error)) {
        setStatus("unavailable");
        setMessage(
          "The export service cannot be reached right now. Your CV remains saved, so you can try again shortly."
        );
      } else {
        setStatus("error");
        setMessage(
          error?.message ||
            "We could not create this export. Choose a format and try again."
        );
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
    }
  };

  const handleClose = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    revokeObjectUrl();
    onClose?.();
  };

  return (
    <Modal
      open={visible}
      isOpen={visible}
      onClose={handleClose}
      title="Download your CV"
      aria-describedby="export-modal-description"
    >
      <div className="export-modal">
        <div className="prose-block">
          <p id="export-modal-description">
            Choose a recruiter-friendly format. Your saved CV content is used
            to generate the file securely when you request it.
          </p>
        </div>

        {authLoading ? (
          <div className="state-panel" role="status" aria-live="polite">
            <Spinner label="Checking your account" />
            <p>Checking whether downloads are available for your account.</p>
          </div>
        ) : !user ? (
          <div className="state-panel" role="status">
            <WarningIcon />
            <div className="prose-block">
              <h3>Sign in to download</h3>
              <p>
                You can create, edit, and preview a CV as a guest. Create an
                account or sign in to download PDF, DOCX, text, and JSON files.
              </p>
            </div>
            <div className="button-group">
              <Button
                type="button"
                onClick={() => goToAuthentication("/signup")}
              >
                Create account
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => goToAuthentication("/login")}
              >
                Sign in
              </Button>
            </div>
          </div>
        ) : (
          <>
            <fieldset className="export-format-fieldset" disabled={status === "loading"}>
              <legend>Export format</legend>
              <div className="export-format-grid">
                {EXPORT_FORMATS.map((format) => (
                  <label
                    className="export-format-option"
                    key={format.value}
                  >
                    <input
                      type="radio"
                      name="export-format"
                      value={format.value}
                      checked={selectedFormat === format.value}
                      onChange={() => {
                        setSelectedFormat(format.value);
                        setStatus("idle");
                        setMessage("");
                      }}
                    />
                    <span className="export-format-content">
                      <span className="export-format-label">
                        {format.label}
                      </span>
                      <span className="export-format-description">
                        {format.description}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="export-status" aria-live="polite">
              {status === "idle" && (
                <Alert variant="info">
                  Select a format, then generate your download. PDF is a strong
                  default for applications unless a recruiter requests an
                  editable file.
                </Alert>
              )}

              {status === "loading" && (
                <div className="state-panel" role="status">
                  <Spinner label="Generating export" />
                  <p>{message}</p>
                </div>
              )}

              {status === "success" && (
                <Alert variant="success">
                  <span className="alert-icon" aria-hidden="true">
                    <SuccessIcon />
                  </span>
                  <span>{message}</span>
                </Alert>
              )}

              {status === "unavailable" && (
                <Alert variant="warning">
                  <span className="alert-icon" aria-hidden="true">
                    <WarningIcon />
                  </span>
                  <span>{message}</span>
                </Alert>
              )}

              {status === "error" && (
                <Alert variant="danger">
                  <span className="alert-icon" aria-hidden="true">
                    <ErrorIcon />
                  </span>
                  <span>{message}</span>
                </Alert>
              )}
            </div>

            {!resolvedId && (
              <Alert variant="warning">
                Save this CV before requesting a download.
              </Alert>
            )}

            <div className="modal-actions">
              <Button
                type="button"
                variant="secondary"
                onClick={handleClose}
                disabled={status === "loading"}
              >
                Close
              </Button>
              <Button
                type="button"
                onClick={handleExport}
                loading={status === "loading"}
                disabled={!resolvedId || status === "loading"}
              >
                <DownloadIcon />
                <span>
                  {status === "loading" ? "Generating" : "Download CV"}
                </span>
              </Button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}

export default ExportModal;