// Nút "Kiểm tra vùng da" + bảng chọn nguồn ảnh (chụp / thư viện) trượt từ dưới lên.
import Feather from '@expo/vector-icons/Feather'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { pickImage } from '../capture'
import type { Picked, Source } from '../capture'
import { C, F } from '../theme'
import type { IconName } from './Screen'

/** Mở bảng chọn → lấy ảnh → gọi onPicked. Lỗi quyền / camera → onError. */
export function useCapture(onPicked: (p: Picked) => void, onError: (msg: string) => void) {
  const [open, setOpen] = useState(false)

  function choose(source: Source) {
    setOpen(false)
    // đợi bảng đóng hẳn rồi mới mở camera/thư viện (iOS không cho mở hai màn trình bày chồng nhau)
    setTimeout(async () => {
      const r = await pickImage(source)
      if (!r) return
      if ('error' in r) onError(r.error)
      else onPicked(r)
    }, 350)
  }

  const sheet = <CaptureSheet visible={open} onClose={() => setOpen(false)} onChoose={choose} />
  return { openSheet: () => setOpen(true), sheet }
}

function CaptureSheet({ visible, onClose, onChoose }: {
  visible: boolean
  onClose: () => void
  onChoose: (s: Source) => void
}) {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={s.backdrop} onPress={onClose} accessibilityLabel="Đóng" />
      <View style={[s.sheet, { paddingBottom: 12 + insets.bottom }]}>
        <View style={s.grip} />
        <Text style={s.title} accessibilityRole="header">Kiểm tra một vùng da</Text>
        <Option icon="camera" title="Chụp ảnh" sub="Đặt vết cần kiểm tra giữa khung, cách 10–20 cm" onPress={() => onChoose('camera')} />
        <Option icon="image" title="Chọn từ thư viện" sub="Ảnh đã chụp sẵn, rõ nét, không qua bộ lọc" onPress={() => onChoose('library')} />
        <Pressable hitSlop={8} accessibilityRole="link" style={s.linkRow}
          onPress={() => { onClose(); router.push('/guide') }}>
          <Feather name="book-open" size={16} color={C.cover} />
          <Text style={s.link}>Cách chụp để kết quả đáng tin hơn</Text>
        </Pressable>
        <Pressable onPress={onClose} accessibilityRole="button" style={s.cancel}>
          <Text style={s.cancelText}>Huỷ</Text>
        </Pressable>
      </View>
    </Modal>
  )
}

function Option({ icon, title, sub, onPress }: { icon: IconName; title: string; sub: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title}
      style={({ pressed }) => [s.option, pressed && s.pressed]}>
      <Feather name={icon} size={22} color={C.cover} />
      <View style={s.optBody}>
        <Text style={s.optTitle}>{title}</Text>
        <Text style={s.optSub}>{sub}</Text>
      </View>
      <Feather name="chevron-right" size={20} color={C.ink3} />
    </Pressable>
  )
}

/** Nút cố định ở cuối màn Lịch sử: nút bìa sổ trên một dải giấy có đường kẻ, không bóng đổ. */
export function CaptureButton({ onPress }: { onPress: () => void }) {
  return (
    <View style={s.dock} pointerEvents="box-none">
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Kiểm tra vùng da: chụp ảnh hoặc chọn từ thư viện"
        style={({ pressed }) => [s.dockBtn, pressed && { backgroundColor: C.coverDeep }]}>
        <Feather name="camera" size={20} color={C.onCover} />
        <Text style={s.dockText}>Kiểm tra vùng da</Text>
      </Pressable>
    </View>
  )
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(22,35,58,0.45)' },
  sheet: { backgroundColor: C.paper, borderTopLeftRadius: 12, borderTopRightRadius: 12, paddingHorizontal: 16, paddingTop: 8 },
  grip: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: C.ruleStrong, marginBottom: 12 },
  title: { fontFamily: F.serifBold, fontSize: 22, lineHeight: 30, color: C.ink, paddingBottom: 10,
    borderBottomWidth: 1, borderBottomColor: C.cover },
  option: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 4,
    borderBottomWidth: 1, borderBottomColor: C.rule, minHeight: 72 },
  pressed: { backgroundColor: C.paper2 },
  optBody: { flex: 1, gap: 2 },
  optTitle: { fontFamily: F.serifSemi, fontSize: 18, lineHeight: 25, color: C.ink },
  optSub: { fontFamily: F.body, fontSize: 14, color: C.ink2, lineHeight: 19 },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48 },
  link: { fontFamily: F.semibold, fontSize: 15, color: C.cover },
  cancel: { alignItems: 'center', justifyContent: 'center', minHeight: 48, borderTopWidth: 1, borderTopColor: C.rule },
  cancelText: { fontFamily: F.semibold, fontSize: 16, color: C.ink2 },
  // dải giấy liền chiều ngang sau nút: các dòng lịch sử cuộn khuất dưới dải, không lộ qua khe
  dock: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 14,
    backgroundColor: C.paper, borderTopWidth: 1, borderTopColor: C.rule },
  dockBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, height: 52, borderRadius: 4,
    backgroundColor: C.cover },
  dockText: { fontFamily: F.semibold, fontSize: 17, color: C.onCover },
})
