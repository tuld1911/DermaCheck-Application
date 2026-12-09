// Đăng nhập: bìa sổ màu xanh với nhãn dán chứa ô nhập tài khoản. Liên kết nhỏ để tạo tài khoản;
// dòng đổi địa chỉ máy chủ chỉ hiện khi không kết nối được.
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { ApiError } from '../api'
import { BrandMark } from '../components/booklet'
import { Button, Field, Notice } from '../components/Screen'
import { useStore } from '../store'
import { C, F } from '../theme'

type Mode = 'login' | 'register'

export default function LoginScreen() {
  const router = useRouter()
  const { conn, signIn, signUp, signedOutReason } = useStore()
  const [mode, setMode] = useState<Mode>('login')
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const register = mode === 'register'

  const canSubmit = username.trim().length >= 3 && password.length >= (register ? 6 : 1)

  async function submit() {
    if (!canSubmit) return
    setBusy(true)
    setError(null)
    try {
      if (register) await signUp(username, password, displayName)
      else await signIn(username, password)
      // Stack.Protected tự chuyển vào app khi đã có phiên
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Đã có lỗi không xác định.')
      setBusy(false)
    }
  }

  return (
    <SafeAreaView style={s.safe}>
      <KeyboardAvoidingView style={s.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
          <View style={s.brand}>
            <BrandMark size={40} />
            <Text style={s.word} accessibilityRole="header">DermaCheck</Text>
            <Text style={s.sub}>Sổ kiểm tra da · nguyên mẫu nghiên cứu</Text>
          </View>

          <View style={s.plate}>
            <View style={s.plateInner}>
              {!!signedOutReason && !register && <Notice icon="info">{signedOutReason}</Notice>}
              <Field label="Tên đăng nhập" value={username} onChangeText={setUsername}
                textContentType="username" autoComplete="username" returnKeyType="next"
                hint={register ? 'Chữ thường không dấu, số, dấu chấm hoặc gạch dưới (3–32 ký tự).' : undefined} />
              {register && (
                <Field label="Tên hiển thị (không bắt buộc)" value={displayName} onChangeText={setDisplayName}
                  autoCapitalize="words" textContentType="name" />
              )}
              <Field label="Mật khẩu" value={password} onChangeText={setPassword} secure
                textContentType={register ? 'newPassword' : 'password'}
                autoComplete={register ? 'new-password' : 'current-password'}
                returnKeyType="go" onSubmitEditing={submit}
                hint={register ? 'Ít nhất 6 ký tự.' : undefined} />
              {!!error && <Text style={s.error} accessibilityRole="alert">{error}</Text>}
              <Button label={register ? 'Tạo tài khoản' : 'Đăng nhập'} onPress={submit} busy={busy} disabled={!canSubmit} />
              <Pressable onPress={() => { setMode(register ? 'login' : 'register'); setError(null) }}
                accessibilityRole="button" style={s.switch}>
                <Text style={s.switchText}>
                  {register ? 'Đã có tài khoản? ' : 'Chưa có tài khoản? '}
                  <Text style={s.switchLink}>{register ? 'Đăng nhập' : 'Tạo tài khoản'}</Text>
                </Text>
              </Pressable>
            </View>
          </View>

          {conn === 'down' && (
            <Pressable onPress={() => router.push('/settings')} accessibilityRole="button" style={s.server}>
              <Text style={s.serverText}>Không kết nối được máy chủ · <Text style={s.serverLink}>Đổi địa chỉ</Text></Text>
            </Pressable>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.cover },
  flex: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 20, gap: 28, maxWidth: 440, width: '100%', alignSelf: 'center' },
  brand: { alignItems: 'center', gap: 8 },
  word: { fontFamily: F.serifBold, fontSize: 34, lineHeight: 44, color: C.onCover },
  sub: { fontFamily: F.body, fontSize: 14, color: C.onCover2 },
  // nhãn dán trên bìa: viền xanh đậm, một đường kẻ mảnh bên trong
  plate: { backgroundColor: C.sheet, borderWidth: 1, borderColor: C.coverDeep, padding: 4 },
  plateInner: { borderWidth: 1, borderColor: C.ruleStrong, paddingHorizontal: 16, paddingTop: 18, paddingBottom: 6, gap: 14 },
  error: { fontFamily: F.medium, fontSize: 14, color: C.high, lineHeight: 20 },
  switch: { alignSelf: 'center', minHeight: 44, justifyContent: 'center' },
  switchText: { fontFamily: F.body, fontSize: 15, color: C.ink2 },
  switchLink: { fontFamily: F.semibold, color: C.cover, textDecorationLine: 'underline' },
  server: { alignSelf: 'center', minHeight: 44, justifyContent: 'center' },
  serverText: { fontFamily: F.body, fontSize: 14, color: C.onCover },
  serverLink: { fontFamily: F.semibold, textDecorationLine: 'underline' },
})
