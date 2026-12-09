// Gọi DermaCheck API từ mobile. Cùng định dạng JSON với bản web.
import { File } from 'expo-file-system'
import { Platform } from 'react-native'

export type RiskLevel = 'high' | 'medium' | 'low'

export interface PredictResult {
  prediction: { label: string; display: string; description: string; confidence: number }
  probabilities: { label: string; display: string; probability: number }[]
  risk: { level: RiskLevel; malignant_probability: number; advice: string } | null
  uncertain: boolean
  warnings: string[]
  disclaimer: string
  inference_ms: number
  total_ms?: number
  images?: { input: string; gradcam?: string }
  history?: { id: string; created_at: number; page?: number } // có khi gửi kèm token → server đã lưu vào lịch sử
  model_version?: string // phiên bản model đã tạo ra kết quả (truy vết)
}

export interface ToneSens {
  group: string // "12" | "34" | "56"
  auroc: number | null
  sensitivity: number | null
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
  device: string
  classes: { label: string; display: string; description: string }[]
  test_metrics: { accuracy?: number; macro_f1?: number }
  evaluation?: {
    accuracy_by_tone: { tone: string; accuracy: number; n: number }[]
    external?: { name: string; auroc: number | null; sensitivity: number | null; n: number; by_tone?: ToneSens[] }[]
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

/** Một dòng trong lịch sử (bản tóm tắt, ảnh thu nhỏ là ảnh đã cắt). */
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
/** Token không còn hợp lệ (hết hạn, đã đăng xuất ở nơi khác, đổi máy chủ) → cần đăng nhập lại. */
export class SessionExpired extends ApiError {}

const NETWORK_MSG =
  'Không kết nối được máy chủ phân tích. Kiểm tra địa chỉ máy chủ trong Cài đặt và điện thoại cùng mạng Wi-Fi.'

async function request<T>(url: string, init: RequestInit & { token?: string | null }, timeoutMs: number): Promise<T> {
  const { token, ...rest } = init
  const headers: Record<string, string> = { ...(rest.headers as Record<string, string> | undefined) }
  if (token) headers.Authorization = `Bearer ${token}`
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(url, { ...rest, headers, signal: ctrl.signal })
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
  } catch (e) {
    if (e instanceof ApiError) throw e
    console.warn(`[api] ${rest.method ?? 'GET'} ${url} thất bại:`, e) // lỗi thật hiện trong log Metro
    throw new ApiError(NETWORK_MSG)
  } finally {
    clearTimeout(timer)
  }
}

const json = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

export function getModelInfo(base: string): Promise<ModelInfo> {
  return request<ModelInfo>(`${base}/api/model`, {}, 6000)
}

// ---------------------------------------------------------------- tài khoản
export function login(base: string, username: string, password: string): Promise<Session> {
  return request<Session>(`${base}/api/auth/login`, json({ username, password }), 15000)
}

export function register(base: string, username: string, password: string, displayName: string): Promise<Session> {
  return request<Session>(`${base}/api/auth/register`,
    json({ username, password, display_name: displayName || null }), 15000)
}

export function logout(base: string, token: string): Promise<void> {
  return request<void>(`${base}/api/auth/logout`, { method: 'POST', token }, 6000)
}

export function getMe(base: string, token: string): Promise<User> {
  return request<User>(`${base}/api/auth/me`, { token }, 6000)
}

// ---------------------------------------------------------------- lịch sử
export function listHistory(base: string, token: string): Promise<HistorySummary[]> {
  return request<HistorySummary[]>(`${base}/api/history`, { token }, 15000)
}

export function getHistoryItem(base: string, token: string, id: string): Promise<HistoryItem> {
  return request<HistoryItem>(`${base}/api/history/${encodeURIComponent(id)}`, { token }, 15000)
}

export function deleteHistoryItem(base: string, token: string, id: string): Promise<void> {
  return request<void>(`${base}/api/history/${encodeURIComponent(id)}`, { method: 'DELETE', token }, 10000)
}

export function clearHistory(base: string, token: string): Promise<{ deleted: number }> {
  return request<{ deleted: number }>(`${base}/api/history`, { method: 'DELETE', token }, 10000)
}

// ---------------------------------------------------------------- phân tích
export async function predict(base: string, uri: string, token: string | null): Promise<PredictResult> {
  const form = new FormData()
  if (Platform.OS === 'web') {
    const blob = await (await fetch(uri)).blob()
    form.append('file', blob, 'lesion.jpg')
  } else {
    // Expo SDK 57 thay fetch toàn cục bằng expo/fetch: không nhận kiểu RN {uri, name, type} trong FormData
    // (ném lỗi trước khi gửi), nhưng nhận File của expo-file-system (cài đặt Blob, có bytes()).
    form.append('file', new File(uri), 'lesion.jpg')
  }
  return request<PredictResult>(`${base}/api/predict?gradcam=true`, { method: 'POST', body: form, token }, 30000)
}
