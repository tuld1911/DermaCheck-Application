import { Alert, Platform } from 'react-native'

/** Hộp xác nhận cho thao tác xoá (Alert trên điện thoại, window.confirm trên web). */
export function confirmDelete(title: string, message: string, onOk: () => void, okLabel = 'Xoá') {
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n${message}`)) onOk()
    return
  }
  Alert.alert(title, message, [{ text: 'Huỷ', style: 'cancel' }, { text: okLabel, style: 'destructive', onPress: onOk }])
}
