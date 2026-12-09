// Tài khoản và máy chủ: đăng xuất, địa chỉ máy chủ phân tích, xem lại hướng dẫn, xoá lịch sử.
import Constants from 'expo-constants'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { FieldRow } from '../components/booklet'
import { Button, Field, Screen, Section } from '../components/Screen'
import { confirmDelete } from '../confirm'
import { DEFAULT_URL, formatDate, useStore } from '../store'
import { C, F } from '../theme'

export default function SettingsScreen() {
  const router = useRouter()
  const { apiUrl, conn, model, setApiUrl, session, signOut, history, clearHistory, setGuideSeen } = useStore()
  const [draft, setDraft] = useState(apiUrl)
  const [saving, setSaving] = useState(false)
  // địa chỉ đã lưu được nạp bất đồng bộ → đồng bộ ô nhập khi nó đổi (cập nhật trong lúc render, không dùng effect)
  const [shownUrl, setShownUrl] = useState(apiUrl)
  if (shownUrl !== apiUrl) {
    setShownUrl(apiUrl)
    setDraft(apiUrl)
  }

  async function save() {
    setSaving(true)
    await setApiUrl(draft)
    setSaving(false)
  }

  async function logOut() {
    await signOut()
    router.replace('/login') // Cài đặt không nằm trong nhóm được bảo vệ → tự chuyển về màn đăng nhập
  }

  const user = session?.user

  return (
    <Screen>
      {user && (
        <Section title={user.display_name}>
          <FieldRow label="Tên đăng nhập">@{user.username}</FieldRow>
          <FieldRow label="Ngày tạo">{formatDate(user.created_at)}</FieldRow>
          <FieldRow label="Số lần kiểm tra đã lưu">{String(history.length)}</FieldRow>
          <Button label="Đăng xuất" kind="secondary" icon="log-out" onPress={logOut} style={s.gapTop} />
        </Section>
      )}

      <Section title="Máy chủ phân tích">
        <View style={s.status}>
          <View style={[s.dot, { backgroundColor: conn === 'ok' ? C.low : conn === 'down' ? C.high : C.medium }]} />
          <Text style={s.statusText}>
            {conn === 'ok' ? `Đã kết nối · ${model?.version?.version ?? model?.architecture.split('.')[0]} · ${model?.device}`
              : conn === 'down' ? 'Chưa kết nối được' : 'Đang kiểm tra…'}
          </Text>
        </View>
        <Field label="Địa chỉ máy chủ" value={draft} onChangeText={setDraft} keyboardType="url" placeholder={DEFAULT_URL} />
        <Button label="Lưu và kiểm tra kết nối" onPress={save} busy={saving} />
        <Text style={s.small}>Điện thoại và máy chủ phải cùng mạng Wi-Fi. Gợi ý địa chỉ:</Text>
        <FieldRow label="Điện thoại thật">http://&lt;IP máy chủ&gt;:8000</FieldRow>
        <FieldRow label="iPhone">http://&lt;tên máy&gt;.local:8000</FieldRow>
        <FieldRow label="Máy ảo Android">http://10.0.2.2:8000</FieldRow>
        {user && <Text style={s.small}>Tài khoản thuộc về từng máy chủ: đổi sang máy chủ khác sẽ cần đăng nhập lại.</Text>}
      </Section>

      {user && (
        <Section title="Dữ liệu của bạn">
          <Text style={s.small}>
            Ảnh và kết quả được lưu trên máy chủ theo tài khoản này. Bạn có thể xoá từng kết quả trong lịch sử, hoặc xoá
            tất cả cùng lúc.
          </Text>
          <Button label="Xem lại hướng dẫn chụp ảnh" kind="quiet" icon="book-open"
            onPress={async () => { await setGuideSeen(false); router.push('/guide') }} />
          <Button label={`Xoá toàn bộ lịch sử (${history.length})`} kind="danger" icon="trash-2"
            disabled={!history.length}
            onPress={() => confirmDelete('Xoá toàn bộ lịch sử?',
              `${history.length} kết quả của tài khoản ${user.username} sẽ bị xoá vĩnh viễn trên máy chủ.`,
              () => { clearHistory().catch(() => undefined) })} />
        </Section>
      )}

      <Text style={s.version}>DermaCheck {Constants.expoConfig?.version ?? ''} · nguyên mẫu nghiên cứu</Text>
    </Screen>
  )
}

const s = StyleSheet.create({
  gapTop: { marginTop: 8 },
  small: { fontFamily: F.body, fontSize: 14, color: C.ink2, lineHeight: 20 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { fontFamily: F.body, fontSize: 14, color: C.ink, flex: 1 },
  version: { fontFamily: F.body, fontSize: 12, color: C.ink3, textAlign: 'center' },
})
