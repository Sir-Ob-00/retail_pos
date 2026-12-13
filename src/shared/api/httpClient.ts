export interface ApiFieldError {
  path: string
  message: string
}

export interface ApiErrorDetails {
  fields?: ApiFieldError[]
  attemptsRemaining?: number
  retryAfterSeconds?: number
  [key: string]: unknown
}

export interface ApiErrorPayload {
  error?: {
    code?: string
    message?: string
    details?: ApiErrorDetails
    retryable?: boolean
    requestId?: string
  }
  code?: string
  message?: string
  details?: ApiErrorDetails
}

export interface ApiSuccessEnvelope<T> {
  data: T
  meta?: {
    requestId?: string
    [key: string]: unknown
  }
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details?: ApiErrorDetails
  readonly retryable: boolean
  readonly requestId?: string

  constructor(
    message: string,
    status: number,
    code = 'REQUEST_FAILED',
    options?: {
      details?: ApiErrorDetails
      retryable?: boolean
      requestId?: string
    },
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = options?.details
    this.retryable = Boolean(options?.retryable)
    this.requestId = options?.requestId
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
  csrfToken?: string
  idempotencyKey?: string
  ifMatch?: string | number
  headers?: Record<string, string>
  signal?: AbortSignal
}

export function extractErrorMessage(cause: unknown, fallback: string): string {
  if (cause instanceof ApiError) {
    const fields = cause.details?.fields
    if (cause.code === 'VALIDATION_ERROR' && Array.isArray(fields) && fields.length > 0) {
      return fields
        .map((field) => (field.path ? `${field.path}: ${field.message}` : field.message))
        .join(' · ')
    }
    if (
      cause.code === 'INVALID_CODE' &&
      typeof cause.details?.attemptsRemaining === 'number'
    ) {
      const remaining = cause.details.attemptsRemaining
      return `${cause.message} (${remaining} ${remaining === 1 ? 'attempt' : 'attempts'} remaining).`
    }
    if (cause.message.trim()) {
      return cause.message
    }
  }
  if (cause instanceof Error && cause.message.trim()) {
    return cause.message
  }
  return fallback
}

export function unwrapEnvelope<T>(payload: T | ApiSuccessEnvelope<T>): T {
  if (
    payload &&
    typeof payload === 'object' &&
    'data' in payload &&
    (payload as ApiSuccessEnvelope<T>).data !== undefined
  ) {
    return (payload as ApiSuccessEnvelope<T>).data
  }
  return payload as T
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const {
    method = 'GET',
    body,
    token,
    csrfToken,
    idempotencyKey,
    ifMatch,
    headers = {},
    signal,
  } = options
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
  if (csrfToken) {
    requestHeaders['X-CSRF-Token'] = csrfToken
  }
  if (idempotencyKey) {
    requestHeaders['Idempotency-Key'] = idempotencyKey
  }
  if (ifMatch !== undefined && ifMatch !== null && String(ifMatch).trim() !== '') {
    requestHeaders['If-Match'] = String(ifMatch)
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
      { retryable: true },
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
    const errObj = data.error
    const message =
      errObj?.message ||
      data.message ||
      (typeof payload === 'string' && payload.trim() ? payload.trim() : null) ||
      `Request failed (${response.status}).`
    const code = errObj?.code || data.code || `HTTP_${response.status}`
    const details = errObj?.details || data.details
    const retryAfterHeader = response.headers.get('retry-after')
    const mergedDetails: ApiErrorDetails | undefined =
      details || (retryAfterHeader ? { retryAfterSeconds: Number(retryAfterHeader) || undefined } : undefined)

    throw new ApiError(message, response.status, code, {
      details: mergedDetails,
      retryable: errObj?.retryable ?? response.status === 429,
      requestId: errObj?.requestId || response.headers.get('x-request-id') || undefined,
    })
  }

  return payload as T
}
