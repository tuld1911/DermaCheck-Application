// Gọi DermaCheck API. Mặc định dùng đường dẫn tương đối (/api) — dev qua proxy của Vite,
// production do FastAPI phục vụ chung origin. VITE_API_URL để trỏ tới server khác.
const BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? ''

export type RiskLevel = 'high' | 'medium' | 'low'

export interface ClassProb {
  label: string
  display: string
  probability: number
}

export interface PredictResult {
  prediction: { label: string; display: string; description: string; confidence: number }
  probabilities: ClassProb[]
  risk: { level: RiskLevel; malignant_probability: number; advice: string } | null
  uncertain: boolean
  entropy: number
  warnings: string[]
  disclaimer: string
  inference_ms: number
  total_ms?: number
  image_size: [number, number]
  images?: { input: string; gradcam?: string; heatmap?: string }
  history?: { id: string; created_at: number; page?: number } // có khi gửi kèm token → server đã lưu vào lịch sử
  model_version?: string // phiên bản model đã tạo ra kết quả (truy vết)
}

export interface ToneMetric {
  tone: string // "1".."6"
  accuracy: number
  n: number
}

export interface ModelVersion {
  version: string // phiên bản trong sổ đăng ký model (models/registry.json)
  stage: string // production | staging | archived | custom
  sha256: string // 12 ký tự đầu của SHA-256 checkpoint
  run: string
  registered_at?: string | null
  promoted_at?: string | null
}

export interface ModelInfo {
  architecture: string
  version?: ModelVersion
  parameters_m: number
  input_size: number
  classes: { label: string; display: string; description: string }[]
  task: string
  device: string
  test_metrics: { accuracy?: number; macro_f1?: number; weighted_f1?: number }
  evaluation?: {
    accuracy_by_tone: ToneMetric[]
    pqd?: number
    eom?: number
    external?: {
      name: string
      auroc: number | null
      sensitivity: number | null
      n: number
      by_tone?: { group: string; auroc: number | null; sensitivity: number | null; n: number }[]
    }[]
  } | null
}

export interface User {
  username: string
  display_name: string
  created_at: number
}

export interface Session {
  token: string
  user: User
}

/** Một dòng trong lịch sử (bản tóm tắt; ảnh thu nhỏ là ảnh đã cắt). */
export interface HistorySummary {
  id: string
  created_at: number // giây (epoch)
  page?: number | null // số trang cố định trong sổ (không đổi khi xoá mục khác)
  label: string
  display: string
  confidence: number
  risk_level: RiskLevel | null
  malignant_probability: number | null
  uncertain: boolean
  thumbnail: string | null
}

export interface HistoryItem {
  id: string
  created_at: number
  page?: number | null
  result: PredictResult
}

/** Lỗi có thông báo hiển thị được (từ server, hoặc lỗi mạng đã diễn giải). */
export class ApiError extends Error {}
/** Token không còn hợp lệ (hết hạn, đã đăng xuất ở nơi khác) → cần đăng nhập lại. */
export class SessionExpired extends ApiError {}

const NETWORK_MSG = 'Không kết nối được máy chủ phân tích. Kiểm tra máy chủ đang chạy rồi thử lại.'

async function request<T>(path: string, init: RequestInit & { token?: string | null } = {}): Promise<T> {
  const { token, ...rest } = init
  const headers: Record<string, string> = { ...(rest.headers as Record<string, string> | undefined) }
  if (token) headers.Authorization = `Bearer ${token}`
  let res: Response
  try {
    res = await fetch(`${BASE}${path}`, { ...rest, headers })
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e
    throw new ApiError(NETWORK_MSG)
  }
  if (!res.ok) {
    let detail = `Máy chủ trả lỗi ${res.status}.`
    try {
      const body = await res.json()
      if (typeof body?.detail === 'string') detail = body.detail
    } catch {
      /* giữ thông báo mặc định */
    }
    throw res.status === 401 && token ? new SessionExpired(detail) : new ApiError(detail)
  }
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}

const json = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

export const getModelInfo = () => request<ModelInfo>('/api/model')

// ---------------------------------------------------------------- tài khoản
export const login = (username: string, password: string) =>
  request<Session>('/api/auth/login', json({ username, password }))
export const register = (username: string, password: string, displayName: string) =>
  request<Session>('/api/auth/register', json({ username, password, display_name: displayName || null }))
export const logout = (token: string) => request<void>('/api/auth/logout', { method: 'POST', token })

// ---------------------------------------------------------------- lịch sử
export const listHistory = (token: string) => request<HistorySummary[]>('/api/history', { token })
export const getHistoryItem = (token: string, id: string) =>
  request<HistoryItem>(`/api/history/${encodeURIComponent(id)}`, { token })
export const deleteHistoryItem = (token: string, id: string) =>
  request<void>(`/api/history/${encodeURIComponent(id)}`, { method: 'DELETE', token })
export const clearHistory = (token: string) => request<{ deleted: number }>('/api/history', { method: 'DELETE', token })

// ---------------------------------------------------------------- phân tích
export function predict(file: File, token: string | null, signal?: AbortSignal): Promise<PredictResult> {
  const form = new FormData()
  form.append('file', file)
  return request<PredictResult>('/api/predict?gradcam=true', { method: 'POST', body: form, token, signal })
}
