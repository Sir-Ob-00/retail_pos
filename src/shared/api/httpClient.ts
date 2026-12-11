export interface ApiErrorPayload {
  error?: {
    code?: string
    message?: string
    fieldErrors?: Record<string, string | string[]>
  }
  code?: string
  message?: string
  fieldErrors?: Record<string, string | string[]>
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly fieldErrors?: Record<string, string | string[]>

  constructor(
    message: string,
    status: number,
    code = 'REQUEST_FAILED',
    fieldErrors?: Record<string, string | string[]>,
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.fieldErrors = fieldErrors
  }
}

export function getApiBaseUrl(): string {
  const configured =
    typeof import.meta !== 'undefined'
      ? (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_API_BASE_URL
      : undefined
  const base = (configured || '/api/v1').trim()
  return base.replace(/\/+$/, '')
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  token?: string
  headers?: Record<string, string>
  signal?: AbortSignal
}

export function extractErrorMessage(cause: unknown, fallback: string): string {
  if (cause instanceof ApiError && cause.message.trim()) {
    return cause.message
  }
  if (cause instanceof Error && cause.message.trim()) {
    return cause.message
  }
  return fallback
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const { method = 'GET', body, token, headers = {}, signal } = options
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  const url = `${getApiBaseUrl()}${normalizedPath}`

  const requestHeaders: Record<string, string> = {
    Accept: 'application/json',
    ...headers,
  }

  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData
  if (body !== undefined && !isFormData && !requestHeaders['Content-Type']) {
    requestHeaders['Content-Type'] = 'application/json'
  }
  if (token) {
    requestHeaders.Authorization = `Bearer ${token}`
  }

  let response: Response
  try {
    response = await fetch(url, {
      method,
      headers: requestHeaders,
      body: body === undefined ? undefined : isFormData ? (body as FormData) : JSON.stringify(body),
      credentials: 'include',
      signal,
    })
  } catch {
    throw new ApiError(
      'Unable to reach the authentication server. Check your connection and try again.',
      0,
      'NETWORK_ERROR',
    )
  }

  const contentType = response.headers.get('content-type') || ''
  const isJson = contentType.includes('application/json')
  let payload: unknown = null

  if (response.status !== 204) {
    try {
      payload = isJson ? await response.json() : await response.text()
    } catch {
      payload = null
    }
  }

  if (!response.ok) {
    const data = (payload && typeof payload === 'object' ? payload : {}) as ApiErrorPayload
    const message =
      data.error?.message ||
      data.message ||
      (typeof payload === 'string' && payload.trim() ? payload.trim() : null) ||
      `Request failed (${response.status}).`
    const code = data.error?.code || data.code || `HTTP_${response.status}`
    const fieldErrors = data.error?.fieldErrors || data.fieldErrors
    throw new ApiError(message, response.status, code, fieldErrors)
  }

  return payload as T
}
