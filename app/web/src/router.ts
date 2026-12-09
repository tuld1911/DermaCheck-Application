// Điều hướng bằng #hash (không cần thư viện, không cần cấu hình server cho từng đường dẫn).
import { useSyncExternalStore } from 'react'

export type Route =
  | { name: 'history' }
  | { name: 'check' }
  | { name: 'result'; id: string }
  | { name: 'about' }
  | { name: 'account' }
  | { name: 'guide' }
  | { name: 'login' }

export function parse(hash: string): Route {
  const path = hash.replace(/^#/, '') || '/'
  const m = path.match(/^\/result\/([^/]+)$/)
  if (m) return { name: 'result', id: decodeURIComponent(m[1]) }
  switch (path) {
    case '/check': return { name: 'check' }
    case '/about': return { name: 'about' }
    case '/account': return { name: 'account' }
    case '/guide': return { name: 'guide' }
    case '/login': return { name: 'login' }
    default: return { name: 'history' }
  }
}

function subscribe(cb: () => void) {
  window.addEventListener('hashchange', cb)
  return () => window.removeEventListener('hashchange', cb)
}

export function useRoute(): Route {
  return parse(useSyncExternalStore(subscribe, () => window.location.hash, () => ''))
}

export function go(path: string) {
  window.location.hash = path
}
