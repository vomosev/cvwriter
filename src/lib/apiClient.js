const PRODUCTION_API_BASE_URL = "https://cvwriter-api.arx-app.com:4120";
const DEFAULT_UNAVAILABLE_MESSAGE =
  "The CV Writer service is temporarily unavailable. Your draft is safe locally; please try again shortly.";

function trimTrailingSlashes(value) {
  return String(value || "").trim().replace(/\/+$/, "");
}

function configuredBaseUrl() {
  const configured =
    typeof process !== "undefined"
      ? process.env.NEXT_PUBLIC_API_BASE_URL
      : undefined;

  return trimTrailingSlashes(configured) || PRODUCTION_API_BASE_URL;
}

export const API_BASE_URL = configuredBaseUrl();

export class ApiError extends Error {
  constructor(
    message,
    {
      status = 0,
      code = "API_ERROR",
      details = null,
      unavailable = false,
      retryable = false,
      cause,
    } = {},
  ) {
    super(message || "The request could not be completed.");
    this.name = "ApiError";
    this.status = Number.isFinite(Number(status)) ? Number(status) : 0;
    this.code = code || "API_ERROR";
    this.details = details;
    this.unavailable = Boolean(unavailable);
    this.retryable = Boolean(retryable);

    if (cause !== undefined) {
      this.cause = cause;
    }
  }

  toJSON() {
    return {
      name: this.name,
      message: this.message,
      status: this.status,
      code: this.code,
      details: this.details,
      unavailable: this.unavailable,
      retryable: this.retryable,
    };
  }
}

export function getApiBaseUrl() {
  return API_BASE_URL;
}

export function buildApiUrl(path) {
  if (typeof path !== "string" || !path.trim()) {
    throw new ApiError("An API endpoint is required.", {
      code: "INVALID_API_ENDPOINT",
    });
  }

  const endpoint = path.trim();

  if (/^https?:\/\//i.test(endpoint)) {
    return endpoint;
  }

  return `${API_BASE_URL}/${endpoint.replace(/^\/+/, "")}`;
}

function isFormData(value) {
  return typeof FormData !== "undefined" && value instanceof FormData;
}

function isUrlSearchParams(value) {
  return (
    typeof URLSearchParams !== "undefined" &&
    value instanceof URLSearchParams
  );
}

function isBlob(value) {
  return typeof Blob !== "undefined" && value instanceof Blob;
}

function isArrayBuffer(value) {
  return (
    typeof ArrayBuffer !== "undefined" &&
    (value instanceof ArrayBuffer || ArrayBuffer.isView(value))
  );
}

function shouldSerializeAsJson(body) {
  return (
    body !== null &&
    typeof body === "object" &&
    !isFormData(body) &&
    !isUrlSearchParams(body) &&
    !isBlob(body) &&
    !isArrayBuffer(body)
  );
}

function makeHeaders(input) {
  const headers = {};

  if (!input) {
    return headers;
  }

  if (typeof input.forEach === "function") {
    input.forEach((value, key) => {
      headers[key] = value;
    });
    return headers;
  }

  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined && value !== null) {
      headers[key] = String(value);
    }
  }

  return headers;
}

function hasHeader(headers, targetName) {
  const normalizedTarget = targetName.toLowerCase();
  return Object.keys(headers).some(
    (name) => name.toLowerCase() === normalizedTarget,
  );
}

function setHeader(headers, name, value) {
  const existingName = Object.keys(headers).find(
    (key) => key.toLowerCase() === name.toLowerCase(),
  );

  if (existingName) {
    headers[existingName] = value;
  } else {
    headers[name] = value;
  }
}

function contentTypeIsJson(contentType) {
  const normalized = String(contentType || "").toLowerCase();
  return (
    normalized.includes("application/json") ||
    normalized.includes("+json") ||
    normalized.includes("application/problem+json")
  );
}

async function parseResponsePayload(response) {
  if (response.status === 204 || response.status === 205) {
    return null;
  }

  const contentType = response.headers.get("content-type") || "";

  if (contentTypeIsJson(contentType)) {
    try {
      return await response.json();
    } catch (error) {
      throw new ApiError("The service returned an unreadable response.", {
        status: response.status,
        code: "INVALID_API_RESPONSE",
        retryable: response.status >= 500,
        cause: error,
      });
    }
  }

  const text = await response.text();
  return text || null;
}

function errorMessageFromPayload(payload, status) {
  if (payload && typeof payload === "object") {
    if (
      payload.error &&
      typeof payload.error === "object" &&
      typeof payload.error.message === "string"
    ) {
      return payload.error.message;
    }

    if (typeof payload.message === "string") {
      return payload.message;
    }

    if (typeof payload.error === "string") {
      return payload.error;
    }
  }

  if (typeof payload === "string" && payload.trim()) {
    return payload.trim();
  }

  if (status === 400) return "Please check the submitted information.";
  if (status === 401) return "Please sign in to continue.";
  if (status === 403) return "You do not have permission to do that.";
  if (status === 404) return "The requested item could not be found.";
  if (status === 409) return "That request conflicts with existing data.";
  if (status === 413) return "The selected file or request is too large.";
  if (status === 415) return "That document format is not supported.";
  if (status === 422) return "Some submitted information is not valid.";
  if (status === 429) return "Too many requests. Please wait and try again.";
  if (status >= 500) return DEFAULT_UNAVAILABLE_MESSAGE;

  return "The request could not be completed.";
}

function errorCodeFromPayload(payload, status) {
  if (payload && typeof payload === "object") {
    if (
      payload.error &&
      typeof payload.error === "object" &&
      typeof payload.error.code === "string"
    ) {
      return payload.error.code;
    }

    if (typeof payload.code === "string") {
      return payload.code;
    }
  }

  if (status === 401) return "AUTHENTICATION_REQUIRED";
  if (status === 403) return "FORBIDDEN";
  if (status === 404) return "NOT_FOUND";
  if (status === 409) return "CONFLICT";
  if (status === 413) return "PAYLOAD_TOO_LARGE";
  if (status === 415) return "UNSUPPORTED_MEDIA_TYPE";
  if (status === 422) return "VALIDATION_ERROR";
  if (status === 429) return "RATE_LIMITED";
  if (status >= 500) return "API_UNAVAILABLE";

  return "API_ERROR";
}

function errorDetailsFromPayload(payload) {
  if (!payload || typeof payload !== "object") {
    return null;
  }

  if (
    payload.error &&
    typeof payload.error === "object" &&
    payload.error.details !== undefined
  ) {
    return payload.error.details;
  }

  if (payload.details !== undefined) {
    return payload.details;
  }

  if (payload.errors !== undefined) {
    return payload.errors;
  }

  return null;
}

function normalizeThrownError(error) {
  if (error instanceof ApiError) {
    return error;
  }

  if (error && error.name === "AbortError") {
    return new ApiError("The request was cancelled.", {
      code: "REQUEST_ABORTED",
      retryable: true,
      cause: error,
    });
  }

  return new ApiError(DEFAULT_UNAVAILABLE_MESSAGE, {
    code: "API_UNAVAILABLE",
    unavailable: true,
    retryable: true,
    cause: error,
  });
}

async function performFetch(path, options = {}) {
  if (typeof fetch !== "function") {
    throw new ApiError(DEFAULT_UNAVAILABLE_MESSAGE, {
      code: "API_UNAVAILABLE",
      unavailable: true,
      retryable: true,
    });
  }

  const {
    method = "GET",
    body,
    csrfToken,
    headers: inputHeaders,
    signal,
    ...fetchOptions
  } = options;

  const normalizedMethod = String(method || "GET").toUpperCase();
  const headers = makeHeaders(inputHeaders);
  let requestBody = body;

  if (!hasHeader(headers, "Accept")) {
    setHeader(headers, "Accept", "application/json");
  }

  if (csrfToken) {
    setHeader(headers, "X-CSRF-Token", csrfToken);
  }

  if (shouldSerializeAsJson(body)) {
    requestBody = JSON.stringify(body);

    if (!hasHeader(headers, "Content-Type")) {
      setHeader(headers, "Content-Type", "application/json");
    }
  }

  if (isFormData(body)) {
    for (const name of Object.keys(headers)) {
      if (name.toLowerCase() === "content-type") {
        delete headers[name];
      }
    }
  }

  try {
    return await fetch(buildApiUrl(path), {
      ...fetchOptions,
      method: normalizedMethod,
      headers,
      body:
        normalizedMethod === "GET" || normalizedMethod === "HEAD"
          ? undefined
          : requestBody,
      credentials: "include",
      signal,
    });
  } catch (error) {
    throw normalizeThrownError(error);
  }
}

async function throwForErrorResponse(response) {
  let payload = null;

  try {
    payload = await parseResponsePayload(response);
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
  }

  const unavailable = response.status >= 500;
  throw new ApiError(errorMessageFromPayload(payload, response.status), {
    status: response.status,
    code: errorCodeFromPayload(payload, response.status),
    details: errorDetailsFromPayload(payload),
    unavailable,
    retryable:
      unavailable || response.status === 408 || response.status === 429,
  });
}

export async function apiRequest(path, options = {}) {
  const response = await performFetch(path, options);

  if (!response.ok) {
    await throwForErrorResponse(response);
  }

  return parseResponsePayload(response);
}

function decodeFilename(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function filenameFromDisposition(disposition) {
  if (!disposition) {
    return null;
  }

  const encodedMatch = disposition.match(
    /filename\*\s*=\s*(?:UTF-8'')?([^;]+)/i,
  );

  if (encodedMatch) {
    return decodeFilename(encodedMatch[1].trim().replace(/^"|"$/g, ""));
  }

  const plainMatch = disposition.match(
    /filename\s*=\s*(?:"([^"]+)"|([^;]+))/i,
  );

  if (!plainMatch) {
    return null;
  }

  return String(plainMatch[1] || plainMatch[2] || "")
    .trim()
    .replace(/[\r\n]/g, "");
}

export async function apiDownload(path, options = {}) {
  const response = await performFetch(path, {
    method: "POST",
    ...options,
  });

  if (!response.ok) {
    await throwForErrorResponse(response);
  }

  let blob;

  try {
    blob = await response.blob();
  } catch (error) {
    throw new ApiError("The downloaded file could not be read.", {
      status: response.status,
      code: "INVALID_DOWNLOAD",
      retryable: true,
      cause: error,
    });
  }

  return {
    blob,
    filename:
      filenameFromDisposition(response.headers.get("content-disposition")) ||
      "cv-download",
    contentType:
      response.headers.get("content-type") ||
      blob.type ||
      "application/octet-stream",
    size: blob.size,
  };
}

export async function apiRequestResult(path, options = {}) {
  try {
    const data = await apiRequest(path, options);
    return { ok: true, data, error: null };
  } catch (error) {
    return {
      ok: false,
      data: null,
      error: normalizeThrownError(error),
    };
  }
}

export function isApiUnavailable(error) {
  return (
    error instanceof ApiError &&
    (error.unavailable ||
      error.code === "API_UNAVAILABLE" ||
      error.status >= 500)
  );
}

export function normalizeApiError(error) {
  return normalizeThrownError(error);
}

export const request = apiRequest;
export const downloadApiFile = apiDownload;