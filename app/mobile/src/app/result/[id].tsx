import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { ApiError } from '../../api'
import type { HistoryItem } from '../../api'
import { InkProgress } from '../../components/booklet'
import { ResultCard } from '../../components/ResultCard'
import { Button, Screen } from '../../components/Screen'
import { confirmDelete } from '../../confirm'
import { useStore } from '../../store'
import { C, F } from '../../theme'

export default function SavedResultScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const { getHistoryItem, removeHistory, model, history } = useStore()
  const [item, setItem] = useState<HistoryItem | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    let alive = true
    getHistoryItem(id)
      .then((r) => { if (alive) { setItem(r); setError(null) } })
      .catch((e) => { if (alive) setError(e instanceof ApiError ? e.message : 'Không tải được kết quả.') })
    return () => { alive = false }
  }, [id, attempt, getHistoryItem])

  const page = item?.page ?? history.find((h) => h.id === id)?.page ?? null

  function remove() {
    confirmDelete('Xoá kết quả này?', 'Kết quả sẽ bị xoá vĩnh viễn khỏi lịch sử của bạn trên máy chủ.', async () => {
      setDeleting(true)
      try {
        await removeHistory(id)
        if (router.canGoBack()) router.back()
        else router.replace('/')
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Không xoá được kết quả.')
        setDeleting(false)
      }
    })
  }

  if (error && !item) {
    return (
      <Screen>
        <View style={s.errorBlock}>
          <Text style={s.errorTitle}>Không mở được kết quả</Text>
          <Text style={s.text}>{error}</Text>
          <Button label="Thử lại" kind="secondary" icon="refresh-cw" onPress={() => setAttempt((n) => n + 1)} />
        </View>
      </Screen>
    )
  }
  if (!item) {
    return (
      <Screen>
        <View style={s.loading} accessibilityLiveRegion="polite"><InkProgress /><Text style={s.text}>Đang tải kết quả…</Text></View>
      </Screen>
    )
  }
  return (
    <Screen>
      <ResultCard result={item.result} architecture={model?.architecture} createdAt={item.created_at} page={page} showPhoto />
      {!!error && <Text style={s.inlineError}>{error}</Text>}
      <Button label="Xoá kết quả này" kind="danger" icon="trash-2" onPress={remove} busy={deleting} />
    </Screen>
  )
}

const s = StyleSheet.create({
  text: { fontFamily: F.body, fontSize: 15, color: C.ink2, lineHeight: 22 },
  errorBlock: { gap: 8, padding: 14, borderWidth: 1, borderColor: C.high, backgroundColor: C.sheet },
  errorTitle: { fontFamily: F.serifSemi, fontSize: 18, color: C.high },
  loading: { gap: 10, paddingVertical: 8 },
  inlineError: { fontFamily: F.medium, fontSize: 14, color: C.high },
})
