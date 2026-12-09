// Lấy ảnh từ camera hoặc thư viện, cắt vuông, thu nhỏ trước khi gửi lên máy chủ.
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import * as ImagePicker from 'expo-image-picker'

const MAX_SIDE = 1280 // thu nhỏ ảnh điện thoại (12MP+) trước khi gửi
const MIN_SIDE = 300 // dưới mức này mô hình khó nhìn rõ tổn thương

export type Source = 'camera' | 'library'
export type Picked = { uri: string; lowRes: boolean }
export type PickOutcome = Picked | { error: string } | null // null = người dùng huỷ

async function downscale(uri: string, w: number, h: number): Promise<string> {
  try {
    const ctx = ImageManipulator.manipulate(uri)
    if (Math.max(w, h) > MAX_SIDE) ctx.resize(w >= h ? { width: MAX_SIDE, height: null } : { width: null, height: MAX_SIDE })
    const ref = await ctx.renderAsync()
    return (await ref.saveAsync({ format: SaveFormat.JPEG, compress: 0.9 })).uri
  } catch {
    return uri // không thu nhỏ được thì gửi ảnh gốc
  }
}

export async function pickImage(source: Source): Promise<PickOutcome> {
  const perm = source === 'camera'
    ? await ImagePicker.requestCameraPermissionsAsync()
    : await ImagePicker.requestMediaLibraryPermissionsAsync()
  if (!perm.granted) {
    return {
      error: source === 'camera'
        ? 'Chưa có quyền dùng camera. Hãy cho phép trong Cài đặt của điện thoại.'
        : 'Chưa có quyền truy cập thư viện ảnh. Hãy cho phép trong Cài đặt của điện thoại.',
    }
  }
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, allowsEditing: true, aspect: [1, 1] }
  let res: ImagePicker.ImagePickerResult
  try {
    res = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts)
  } catch {
    // vd iOS Simulator không có camera → launchCameraAsync ném lỗi
    return {
      error: source === 'camera'
        ? 'Không mở được camera trên thiết bị này. Hãy chọn ảnh từ thư viện.'
        : 'Không mở được thư viện ảnh.',
    }
  }
  if (res.canceled || !res.assets?.[0]) return null
  const a = res.assets[0]
  return { uri: await downscale(a.uri, a.width, a.height), lowRes: a.width > 0 && Math.min(a.width, a.height) < MIN_SIDE }
}
