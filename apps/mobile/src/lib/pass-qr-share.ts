import * as FileSystem from 'expo-file-system';
import { Share } from 'react-native';

/** Share pass QR PNG (from react-native-qrcode-svg toDataURL). */
export async function sharePassQrImage(dataUrl: string, title: string) {
  const base64 = dataUrl.replace(/^data:image\/\w+;base64,/, '');
  const path = `${FileSystem.cacheDirectory ?? ''}gumasta-pass-${Date.now()}.png`;
  await FileSystem.writeAsStringAsync(path, base64, {
    encoding: FileSystem.EncodingType.Base64,
  });
  await Share.share({
    url: path,
    message: title,
    title: 'Monthly pass QR',
  });
}
