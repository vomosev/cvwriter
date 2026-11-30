"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import * as apiClient from "../../src/lib/apiClient";

const AuthContext = createContext(undefined);

function getRequestFunction() {
  const request =
    apiClient.apiRequest ||
    apiClient.requestJson ||
    apiClient.apiFetch ||
    apiClient.request ||
    (typeof apiClient.default === "function" ? apiClient.default : null);

  if (typeof request !== "function") {
    throw new Error("The API client is unavailable.");
  }

  return request;
}

async function parseResponse(value) {
  if (
    typeof Response !== "undefined" &&
    value instanceof Response
  ) {
    if (!value.ok) {
      let message = `The request failed with status ${value.status}.`;

      try {
        const body = await value.json();
        message = body?.error?.message || body?.message || message;
      } catch {
        // The response did not contain JSON.
      }

      throw new Error(message);
    }

    if (value.status === 204) {
      return null;
    }

    return value.json();
  }

  return value;
}

async function makeRequest(operation, path, options = {}) {
  const operationHandler = apiClient[operation];

  if (typeof operationHandler === "function") {
    if (operation === "getSession") {
      return parseResponse(
        await operationHandler({ signal: options.signal }),
      );
    }

    if (operation === "logout") {
      return parseResponse(
        await operationHandler({
          csrfToken: options.csrfToken,
          signal: options.signal,
        }),
      );
    }

    return parseResponse(
      await operationHandler(options.body, {
        csrfToken: options.csrfToken,
        signal: options.signal,
      }),
    );
  }

  const request = getRequestFunction();

  return parseResponse(
    await request(path, {
      method: options.method || "GET",
      body: options.body,
      csrfToken: options.csrfToken,
      signal: options.signal,
    }),
  );
}

function normalizeSession(payload) {
  const root =
    payload?.data && typeof payload.data === "object"
      ? payload.data
      : payload || {};

  const session =
    root.session && typeof root.session === "object"
      ? root.session
      : root;

  const authenticated =
    session.authenticated ?? root.authenticated ?? Boolean(session.user || root.user);

  return {
    user: authenticated
      ? session.user || root.user || session.account || root.account || null
      : null,
    csrfToken:
      session.csrfToken ||
      root.csrfToken ||
      session.csrf_token ||
      root.csrf_token ||
      null,
  };
}

function getErrorMessage(error) {
  if (error?.name === "AbortError") {
    return "";
  }

  if (typeof error?.friendlyMessage === "string") {
    return error.friendlyMessage;
  }

  if (typeof error?.message === "string" && error.message.trim()) {
    return error.message;
  }

  return "The CV Writer service is temporarily unavailable. You can still work on an anonymous draft and try again later.";
}

function normalizeLoginInput(credentials, password) {
  if (typeof credentials === "string") {
    return {
      email: credentials.trim().toLowerCase(),
      password: typeof password === "string" ? password : "",
    };
  }

  return {
    ...(credentials || {}),
    email:
      typeof credentials?.email === "string"
        ? credentials.email.trim().toLowerCase()
        : "",
  };
}

function normalizeSignupInput(details, password, fullName) {
  if (typeof details === "string") {
    return {
      email: details.trim().toLowerCase(),
      password: typeof password === "string" ? password : "",
      fullName: typeof fullName === "string" ? fullName.trim() : "",
    };
  }

  return {
    ...(details || {}),
    email:
      typeof details?.email === "string"
        ? details.email.trim().toLowerCase()
        : "",
    fullName:
      typeof details?.fullName === "string"
        ? details.fullName.trim()
        : typeof details?.name === "string"
          ? details.name.trim()
          : "",
  };
}

export function AuthProvider({ children, showStatus = false }) {
  const [user, setUser] = useState(null);
  const [csrfToken, setCsrfToken] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const mountedRef = useRef(false);
  const csrfTokenRef = useRef(null);

  const applySession = useCallback((payload) => {
    const session = normalizeSession(payload);

    csrfTokenRef.current = session.csrfToken;
    setUser(session.user);
    setCsrfToken(session.csrfToken);

    return {
      ...payload,
      user: session.user,
      csrfToken: session.csrfToken,
    };
  }, []);

  const refresh = useCallback(
    async ({ signal, silent = false } = {}) => {
      if (!silent && mountedRef.current) {
        setLoading(true);
      }

      if (mountedRef.current) {
        setError("");
      }

      try {
        const payload = await makeRequest(
          "getSession",
          "/api/auth/session",
          { signal },
        );

        if (mountedRef.current) {
          return applySession(payload);
        }

        return payload;
      } catch (requestError) {
        if (requestError?.name === "AbortError") {
          throw requestError;
        }

        if (mountedRef.current) {
          csrfTokenRef.current = null;
          setUser(null);
          setCsrfToken(null);
          setError(getErrorMessage(requestError));
        }

        throw requestError;
      } finally {
        if (!silent && mountedRef.current) {
          setLoading(false);
        }
      }
    },
    [applySession],
  );

  const ensureCsrfToken = useCallback(async () => {
    if (csrfTokenRef.current) {
      return csrfTokenRef.current;
    }

    const payload = await makeRequest(
      "getSession",
      "/api/auth/session",
    );
    const session = normalizeSession(payload);

    if (mountedRef.current) {
      applySession(payload);
    }

    if (!session.csrfToken) {
      throw new Error(
        "A secure session could not be established. Please refresh and try again.",
      );
    }

    return session.csrfToken;
  }, [applySession]);

  const login = useCallback(
    async (credentials, password) => {
      setLoading(true);
      setError("");

      try {
        const token = await ensureCsrfToken();
        const payload = await makeRequest(
          "login",
          "/api/auth/login",
          {
            method: "POST",
            body: normalizeLoginInput(credentials, password),
            csrfToken: token,
          },
        );

        return applySession(payload);
      } catch (requestError) {
        const message = getErrorMessage(requestError);
        setError(message);
        throw requestError;
      } finally {
        if (mountedRef.current) {
          setLoading(false);
        }
      }
    },
    [applySession, ensureCsrfToken],
  );

  const signup = useCallback(
    async (details, password, fullName) => {
      setLoading(true);
      setError("");

      try {
        const token = await ensureCsrfToken();
        const payload = await makeRequest(
          "signup",
          "/api/auth/signup",
          {
            method: "POST",
            body: normalizeSignupInput(details, password, fullName),
            csrfToken: token,
          },
        );

        return applySession(payload);
      } catch (requestError) {
        const message = getErrorMessage(requestError);
        setError(message);
        throw requestError;
      } finally {
        if (mountedRef.current) {
          setLoading(false);
        }
      }
    },
    [applySession, ensureCsrfToken],
  );

  const logout = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const token = await ensureCsrfToken();
      const payload = await makeRequest(
        "logout",
        "/api/auth/logout",
        {
          method: "POST",
          csrfToken: token,
        },
      );

      const session = normalizeSession(payload);

      if (session.csrfToken) {
        return applySession(payload);
      }

      csrfTokenRef.current = null;
      setUser(null);
      setCsrfToken(null);

      return payload;
    } catch (requestError) {
      const message = getErrorMessage(requestError);
      setError(message);
      throw requestError;
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  }, [applySession, ensureCsrfToken]);

  useEffect(() => {
    mountedRef.current = true;
    const controller = new AbortController();

    refresh({ signal: controller.signal }).catch((requestError) => {
      if (requestError?.name !== "AbortError" && mountedRef.current) {
        setLoading(false);
      }
    });

    return () => {
      mountedRef.current = false;
      controller.abort();
    };
  }, [refresh]);

  const value = useMemo(
    () => ({
      user,
      csrfToken,
      loading,
      error,
      refresh,
      login,
      signup,
      logout,
      isAuthenticated: Boolean(user),
      clearError: () => setError(""),
    }),
    [
      user,
      csrfToken,
      loading,
      error,
      refresh,
      login,
      signup,
      logout,
    ],
  );

  return (
    <AuthContext.Provider value={value}>
      {showStatus && loading ? (
        <div className="auth-status" role="status" aria-live="polite">
          Checking your secure session…
        </div>
      ) : null}
      {showStatus && error ? (
        <div className="auth-status alert alert--warning" role="alert">
          {error}
        </div>
      ) : null}
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider.");
  }

  return context;
}

export default AuthProvider;