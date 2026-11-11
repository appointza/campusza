import axios, { AxiosInstance, AxiosResponse } from 'axios';
import { getApiBaseUrl } from '@/utils/environment.util';
import { clearAuthSession, readAuthSession } from '@/utils/auth-session';

const apiClient: AxiosInstance = axios.create({
  headers: {
    'Content-Type': 'application/json',
  },
});

function enrichActionRequestItem(item: Record<string, unknown>) {
  const session = readAuthSession();
  if (!session) return item;

  const next = { ...item };
  const emailKeys = ["email", "Email", "actoremail", "useremail"];
  const hasEmail = emailKeys.some((k) => {
    const v = next[k];
    return v != null && String(v).trim() !== "";
  });
  if (!hasEmail && session.email?.trim()) {
    next.email = session.email.trim();
  }

  const orgKeys = ["organizationid", "organizationId", "organization_id", "organisationid"];
  const hasOrg = orgKeys.some((k) => {
    const v = next[k];
    return v != null && String(v).trim() !== "";
  });
  if (!hasOrg && session.organizationId?.trim()) {
    next.organizationid = session.organizationId.trim();
  }

  return next;
}

// Request interceptor — SPA has no server session cookie; stamp email/org on API payloads.
apiClient.interceptors.request.use(
  (config) => {
    config.baseURL = getApiBaseUrl();
    const data = config.data;
    if (data && typeof data === "object" && data !== null && "item" in data) {
      const body = data as { item?: unknown };
      if (body.item && typeof body.item === "object" && body.item !== null) {
        body.item = enrichActionRequestItem(body.item as Record<string, unknown>);
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor
let authRedirectPending = false;

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    if ((status === 401 || status === 403) && readAuthSession()) {
      clearAuthSession();
      const path = window.location.pathname + window.location.search;
      if (!authRedirectPending && !path.startsWith('/signin')) {
        authRedirectPending = true;
        const returnParam = encodeURIComponent(path);
        window.location.assign(`/signin?return=${returnParam}`);
      }
    }
    return Promise.reject(error);
  }
);

// Generic response wrapper to match server's ActionRes
export interface ActionRes<T> {
    item: T;
}

export interface ActionReq<T> {
    item: T;
}

export default apiClient;
