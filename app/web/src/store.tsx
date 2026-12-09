// Trạng thái dùng chung (giống bản mobile): kết nối, mô hình, phiên đăng nhập, lịch sử theo người dùng.
// Web không có Keychain → token lưu trong localStorage (nguyên mẫu; triển khai thật nên dùng cookie HttpOnly + HTTPS).
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import * as api from './api'
import type { HistoryItem, HistorySummary, ModelInfo, PredictResult, Session } from './api'

const KEY = { session: 'dermacheck.session', guide: 'dermacheck.guideSeen' }

const storage = {
  get(k: string) { try { return localStorage.getItem(k) } catch { return null } },
  set(k: string, v: string) { try { localStorage.setItem(k, v) } catch { /* chế độ riêng tư */ } },
  del(k: string) { try { localStorage.removeItem(k) } catch { /* bỏ qua */ } },
}

function savedSession(): Session | null {
  try {
    const raw = storage.get(KEY.session)
    return raw ? (JSON.parse(raw) as Session) : null
  } catch {
    return null
  }
}

type Conn = 'checking' | 'ok' | 'down'
type Load = 'idle' | 'loading' | 'error'

interface Store {
  conn: Conn
  model: ModelInfo | null
  session: Session | null
  signedOutReason: string | null
  guideSeen: boolean
  history: HistorySummary[]
  historyLoad: Load
  historyError: string | null
  setGuideSeen: (seen: boolean) => void
  signIn: (username: string, password: string) => Promise<void>
  signUp: (username: string, password: string, displayName: string) => Promise<void>
  signOut: () => void
  refreshHistory: () => Promise<void>
  analyze: (file: File, signal?: AbortSignal) => Promise<PredictResult>
  getHistoryItem: (id: string) => Promise<HistoryItem>
  removeHistory: (id: string) => Promise<void>
  clearHistory: () => Promise<void>
}

const Ctx = createContext<Store | null>(null)

export function useStore(): Store {
  const s = useContext(Ctx)
  if (!s) throw new Error('useStore phải nằm trong <StoreProvider>')
  return s
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [conn, setConn] = useState<Conn>('checking')
  const [model, setModel] = useState<ModelInfo | null>(null)
  const [session, setSession] = useState<Session | null>(savedSession)
  const [signedOutReason, setReason] = useState<string | null>(null)
  const [guideSeen, setGuide] = useState(() => storage.get(KEY.guide) === '1')
  const [history, setHistory] = useState<HistorySummary[]>([])
  // có phiên đã lưu → lịch sử bắt đầu ở trạng thái đang tải (effect khởi động chỉ cập nhật state sau khi có kết quả)
  const [historyLoad, setLoad] = useState<Load>(() => (savedSession() ? 'loading' : 'idle'))
  const [historyError, setHistoryError] = useState<string | null>(null)

  const dropSession = useCallback((reason: string | null) => {
    setSession(null)
    setHistory([])
    setLoad('idle')
    setReason(reason)
    storage.del(KEY.session)
  }, [])

  /** Bọc lời gọi cần đăng nhập: token hết hạn → tự đăng xuất kèm lý do. */
  const authed = useCallback(async <T,>(fn: () => Promise<T>): Promise<T> => {
    try {
      return await fn()
    } catch (e) {
      if (e instanceof api.SessionExpired) dropSession(e.message)
      throw e
    }
  }, [dropSession])

  const loadHistory = useCallback(async (s: Session) => {
    setLoad('loading')
    setHistoryError(null)
    try {
      setHistory(await authed(() => api.listHistory(s.token)))
      setLoad('idle')
    } catch (e) {
      setHistoryError(e instanceof api.ApiError ? e.message : 'Không tải được lịch sử.')
      setLoad('error')
    }
  }, [authed])

  // Khởi động: thông tin mô hình + lịch sử của phiên đã lưu (phiên chỉ bị xoá khi máy chủ báo token hết hạn)
  useEffect(() => {
    api.getModelInfo().then((m) => { setModel(m); setConn('ok') }).catch(() => setConn('down'))
    const s = savedSession()
    if (!s) return
    api.listHistory(s.token)
      .then((h) => { setHistory(h); setLoad('idle') })
      .catch((e) => {
        if (e instanceof api.SessionExpired) { dropSession(e.message); return }
        setHistoryError(e instanceof api.ApiError ? e.message : 'Không tải được lịch sử.')
        setLoad('error')
      })
  }, [dropSession])

  const startSession = useCallback(async (s: Session) => {
    setSession(s)
    setReason(null)
    storage.set(KEY.session, JSON.stringify(s))
    await loadHistory(s)
  }, [loadHistory])

  const value = useMemo<Store>(() => ({
    conn, model, session, signedOutReason, guideSeen, history, historyLoad, historyError,
    setGuideSeen: (seen) => {
      setGuide(seen)
      storage.set(KEY.guide, seen ? '1' : '0')
    },
    signIn: async (username, password) => startSession(await api.login(username, password)),
    signUp: async (username, password, displayName) =>
      startSession(await api.register(username, password, displayName)),
    signOut: () => {
      const token = session?.token
      dropSession(null)
      if (token) api.logout(token).catch(() => undefined) // mất mạng vẫn đăng xuất trên trình duyệt
    },
    refreshHistory: async () => {
      if (session) await loadHistory(session)
    },
    analyze: async (file, signal) => {
      const r = await authed(() => api.predict(file, session?.token ?? null, signal))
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
    getHistoryItem: (id) => {
      if (!session) return Promise.reject(new api.SessionExpired('Hãy đăng nhập lại.'))
      return authed(() => api.getHistoryItem(session.token, id))
    },
    removeHistory: async (id) => {
      if (!session) return
      await authed(() => api.deleteHistoryItem(session.token, id))
      setHistory((h) => h.filter((x) => x.id !== id))
    },
    clearHistory: async () => {
      if (!session) return
      await authed(() => api.clearHistory(session.token))
      setHistory([])
    },
  }), [conn, model, session, signedOutReason, guideSeen, history, historyLoad, historyError,
    authed, dropSession, loadHistory, startSession])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
