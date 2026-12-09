// Trạng thái dùng chung: máy chủ, kết nối, mô hình, phiên đăng nhập, lịch sử phân tích (lưu trên máy chủ theo người dùng).
import AsyncStorage from '@react-native-async-storage/async-storage'
import Constants from 'expo-constants'
import * as SecureStore from 'expo-secure-store'
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { Platform } from 'react-native'
import * as api from './api'
import type { HistorySummary, ModelInfo, PredictResult, Session } from './api'

const KEY = { url: 'dermacheck.apiUrl', guide: 'dermacheck.guideSeen', session: 'dermacheck.session' }

export const DEFAULT_URL = Platform.OS === 'web'
  ? 'http://localhost:8000'
  : ((Constants.expoConfig?.extra as { apiUrl?: string } | undefined)?.apiUrl ?? 'http://192.168.1.10:8000')

// Địa chỉ mặc định của các bản trước (server từng chạy trên PC). Nếu máy còn lưu đúng địa chỉ này thì coi như
// chưa từng tự đặt → chuyển sang DEFAULT_URL hiện tại, người dùng không phải sửa tay.
const LEGACY_DEFAULT_URLS = ['http://tuld.local:8000']

// Token đăng nhập: Keychain/Keystore trên điện thoại; trình duyệt không có → AsyncStorage (localStorage)
const secure = {
  get: (k: string) => (Platform.OS === 'web' ? AsyncStorage.getItem(k) : SecureStore.getItemAsync(k)),
  set: (k: string, v: string) => (Platform.OS === 'web' ? AsyncStorage.setItem(k, v) : SecureStore.setItemAsync(k, v)),
  del: (k: string) => (Platform.OS === 'web' ? AsyncStorage.removeItem(k) : SecureStore.deleteItemAsync(k)),
}

type Conn = 'checking' | 'ok' | 'down'
type Load = 'idle' | 'loading' | 'error'

interface Store {
  ready: boolean
  apiUrl: string
  conn: Conn
  model: ModelInfo | null
  guideSeen: boolean
  session: Session | null
  /** Thông báo khi bị đăng xuất tự động (phiên hết hạn) — màn đăng nhập hiển thị. */
  signedOutReason: string | null
  history: HistorySummary[]
  historyLoad: Load
  historyError: string | null
  setApiUrl: (url: string) => Promise<void>
  recheck: () => Promise<void>
  setGuideSeen: (seen: boolean) => Promise<void>
  signIn: (username: string, password: string) => Promise<void>
  signUp: (username: string, password: string, displayName: string) => Promise<void>
  signOut: () => Promise<void>
  refreshHistory: () => Promise<void>
  analyze: (uri: string) => Promise<PredictResult>
  removeHistory: (id: string) => Promise<void>
  clearHistory: () => Promise<void>
  getHistoryItem: (id: string) => Promise<api.HistoryItem>
}

const Ctx = createContext<Store | null>(null)

export function useStore(): Store {
  const s = useContext(Ctx)
  if (!s) throw new Error('useStore phải nằm trong <StoreProvider>')
  return s
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [apiUrl, setUrl] = useState(DEFAULT_URL)
  const [conn, setConn] = useState<Conn>('checking')
  const [model, setModel] = useState<ModelInfo | null>(null)
  const [guideSeen, setGuide] = useState(true)
  const [session, setSession] = useState<Session | null>(null)
  const [signedOutReason, setReason] = useState<string | null>(null)
  const [history, setHistory] = useState<HistorySummary[]>([])
  const [historyLoad, setLoad] = useState<Load>('idle')
  const [historyError, setHistoryError] = useState<string | null>(null)

  const check = useCallback(async (base: string) => {
    setConn('checking')
    try {
      setModel(await api.getModelInfo(base))
      setConn('ok')
    } catch {
      setConn('down')
    }
  }, [])

  const dropSession = useCallback(async (reason: string | null) => {
    setSession(null)
    setHistory([])
    setLoad('idle')
    setReason(reason)
    await secure.del(KEY.session)
  }, [])

  /** Bọc một lời gọi cần đăng nhập: token hết hạn → tự đăng xuất, kèm lý do. */
  const authed = useCallback(async <T,>(fn: () => Promise<T>): Promise<T> => {
    try {
      return await fn()
    } catch (e) {
      if (e instanceof api.SessionExpired) await dropSession(e.message)
      throw e
    }
  }, [dropSession])

  const loadHistory = useCallback(async (base: string, s: Session) => {
    setLoad('loading')
    setHistoryError(null)
    try {
      setHistory(await authed(() => api.listHistory(base, s.token)))
      setLoad('idle')
    } catch (e) {
      setHistoryError(e instanceof api.ApiError ? e.message : 'Không tải được lịch sử.')
      setLoad('error')
    }
  }, [authed])

  const startSession = useCallback(async (base: string, s: Session) => {
    setSession(s)
    setReason(null)
    await secure.set(KEY.session, JSON.stringify(s))
    await loadHistory(base, s)
  }, [loadHistory])

  // Khởi động: đọc cài đặt + phiên đã lưu. Phiên vẫn giữ khi mất mạng; chỉ xoá khi máy chủ báo token hết hạn.
  useEffect(() => {
    ;(async () => {
      const [[, url], [, guide]] = await AsyncStorage.multiGet([KEY.url, KEY.guide])
      const legacy = !!url && LEGACY_DEFAULT_URLS.includes(url)
      const base = url && !legacy ? url : DEFAULT_URL
      if (legacy) await AsyncStorage.removeItem(KEY.url)
      setUrl(base)
      setGuide(guide === '1')
      let saved: Session | null = null
      try {
        const raw = await secure.get(KEY.session)
        saved = raw ? (JSON.parse(raw) as Session) : null
      } catch {
        saved = null
      }
      if (saved) setSession(saved)
      setReady(true)
      check(base)
      if (saved) loadHistory(base, saved)
    })()
  }, [check, loadHistory])

  const value = useMemo<Store>(() => ({
    ready, apiUrl, conn, model, guideSeen, session, signedOutReason, history, historyLoad, historyError,
    setApiUrl: async (url) => {
      const base = url.trim().replace(/\/$/, '')
      setUrl(base)
      await AsyncStorage.setItem(KEY.url, base)
      await check(base)
      if (session) await loadHistory(base, session)
    },
    recheck: () => check(apiUrl),
    setGuideSeen: async (seen) => {
      setGuide(seen)
      await AsyncStorage.setItem(KEY.guide, seen ? '1' : '0')
    },
    signIn: async (username, password) => startSession(apiUrl, await api.login(apiUrl, username, password)),
    signUp: async (username, password, displayName) =>
      startSession(apiUrl, await api.register(apiUrl, username, password, displayName)),
    signOut: async () => {
      const token = session?.token
      await dropSession(null)
      if (token) api.logout(apiUrl, token).catch(() => undefined) // mất mạng vẫn đăng xuất trên máy
    },
    refreshHistory: async () => {
      if (session) await loadHistory(apiUrl, session)
    },
    analyze: async (uri) => {
      const r = await authed(() => api.predict(apiUrl, uri, session?.token ?? null))
      if (r.history) {
        const item: HistorySummary = {
          id: r.history.id, created_at: r.history.created_at, label: r.prediction.label,
          display: r.prediction.display, confidence: r.prediction.confidence,
          risk_level: r.risk?.level ?? null, malignant_probability: r.risk?.malignant_probability ?? null,
          uncertain: r.uncertain, thumbnail: r.images?.input ?? null,
        }
        setHistory((h) => [item, ...h.filter((x) => x.id !== item.id)])
      }
      return r
    },
    removeHistory: async (id) => {
      if (!session) return
      await authed(() => api.deleteHistoryItem(apiUrl, session.token, id))
      setHistory((h) => h.filter((x) => x.id !== id))
    },
    clearHistory: async () => {
      if (!session) return
      await authed(() => api.clearHistory(apiUrl, session.token))
      setHistory([])
    },
    getHistoryItem: (id) => {
      if (!session) return Promise.reject(new api.SessionExpired('Hãy đăng nhập lại.'))
      return authed(() => api.getHistoryItem(apiUrl, session.token, id))
    },
  }), [ready, apiUrl, conn, model, guideSeen, session, signedOutReason, history, historyLoad, historyError,
    check, dropSession, authed, loadHistory, startSession])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

/** created_at của server tính bằng giây. */
export function formatTime(sec: number): string {
  const d = new Date(sec * 1000)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getHours())}:${p(d.getMinutes())}`
}

export function formatDate(sec: number): string {
  const d = new Date(sec * 1000)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`
}

/** Nhãn nhóm ngày cho lịch sử: Hôm nay / Hôm qua / dd/mm/yyyy. */
export function dayLabel(sec: number, now = Date.now()): string {
  const d = new Date(sec * 1000)
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const diff = Math.round((start(new Date(now)) - start(d)) / 86400000)
  return diff === 0 ? 'Hôm nay' : diff === 1 ? 'Hôm qua' : formatDate(sec)
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  const last = parts[parts.length - 1] ?? '?'
  return last.charAt(0).toUpperCase() // tên tiếng Việt: chữ cái đầu của tên (từ cuối)
}
