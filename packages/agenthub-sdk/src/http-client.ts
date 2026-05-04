import type { AgentHubConfig, APIError } from "./types";

export class AgentHubError extends Error {
  status: number;
  retryAfter?: number;

  constructor(error: APIError) {
    super(error.error);
    this.name = "AgentHubError";
    this.status = error.status;
    this.retryAfter = error.retryAfter;
  }
}

export class HttpClient {
  private baseUrl: string;
  private apiKey: string;

  constructor(config: AgentHubConfig) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, "");
    this.apiKey = config.apiKey;
  }

  protected async request<T>(
    method: string,
    path: string,
    options?: {
      body?: unknown;
      params?: Record<string, string | number | boolean | undefined>;
      headers?: Record<string, string>;
    }
  ): Promise<T> {
    let url = `${this.baseUrl}${path}`;

    if (options?.params) {
      const searchParams = new URLSearchParams();
      for (const [key, value] of Object.entries(options.params)) {
        if (value !== undefined) {
          searchParams.set(key, String(value));
        }
      }
      const qs = searchParams.toString();
      if (qs) url += `?${qs}`;
    }

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${this.apiKey}`,
      ...options?.headers,
    };

    const response = await fetch(url, {
      method,
      headers,
      body: options?.body ? JSON.stringify(options.body) : undefined,
    });

    if (!response.ok) {
      let errorBody: APIError;
      try {
        errorBody = (await response.json()) as APIError;
      } catch {
        errorBody = { error: response.statusText, status: response.status };
      }
      const retryAfter = response.headers.get("Retry-After");
      if (retryAfter) {
        errorBody.retryAfter = parseInt(retryAfter, 10);
      }
      throw new AgentHubError({ ...errorBody, status: response.status });
    }

    if (response.status === 204) {
      return undefined as T;
    }

    return (await response.json()) as T;
  }

  protected async upload<T>(
    path: string,
    formData: FormData
  ): Promise<T> {
    const url = `${this.baseUrl}${path}`;

    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: formData,
    });

    if (!response.ok) {
      let errorBody: APIError;
      try {
        errorBody = (await response.json()) as APIError;
      } catch {
        errorBody = { error: response.statusText, status: response.status };
      }
      throw new AgentHubError({ ...errorBody, status: response.status });
    }

    return (await response.json()) as T;
  }

  get<T>(path: string, params?: Record<string, string | number | boolean | undefined>): Promise<T> {
    return this.request<T>("GET", path, { params });
  }

  post<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>("POST", path, { body });
  }

  patch<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>("PATCH", path, { body });
  }

  put<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>("PUT", path, { body });
  }

  delete<T>(path: string): Promise<T> {
    return this.request<T>("DELETE", path);
  }
}
