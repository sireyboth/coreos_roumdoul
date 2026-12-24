// Phone: makes the file, then opens the share menu (Telegram, Mail, Save to Files...).
// The web preview uses share-file.ts.
import { File, Paths } from 'expo-file-system';
import { printToFileAsync } from 'expo-print';
import { shareAsync } from 'expo-sharing';
import { Platform } from 'react-native';

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** A file in the app's private cache. One left from an earlier export is replaced. */
function cacheFile(name: string): File {
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  return file;
}

async function share(file: File, mimeType: string): Promise<void> {
  try {
    await shareAsync(file.uri, { mimeType });
  } finally {
    // On Android the chosen app may still be reading the file here, so it stays in the cache,
    // which the phone empties by itself.
    if (Platform.OS === 'ios' && file.exists) file.delete();
  }
}

export async function sharePdf(html: string, name: string): Promise<void> {
  // A4 in points. iPhones take the margins from here, Android from the page's own @page style.
  const { uri } = await printToFileAsync({ html, width: 595, height: 842, margins: { top: 36, right: 36, bottom: 36, left: 36 } });
  // The print engine picks a random name; the person should see a useful one.
  const target = cacheFile(`${name}.pdf`);
  const file = new File(uri);
  await file.move(target);
  await share(target, 'application/pdf');
}

export async function shareExcel(bytes: Uint8Array, name: string): Promise<void> {
  const file = cacheFile(`${name}.xlsx`);
  await file.write(bytes);
  await share(file, XLSX);
}
