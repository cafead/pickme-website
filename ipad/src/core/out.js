// Everything that leaves the app: calls, WhatsApp, sharing, files and paper.
import { Linking, Platform, Share } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { BASE, authHeader } from './api';
import { covered, settled } from './layer';

const web = Platform.OS === 'web';
const digits = (p) => String(p || '').replace(/\D/g, '');
const nepal = (p) => { const d = digits(p); return d.length === 10 ? `977${d}` : d; };
export const openUrl = (u) => Linking.openURL(u).catch(() => { throw new Error('This could not be opened on the iPad.'); });
// An iPad has no phone line: this uses her iPhone when both are signed in to the same Apple account, or FaceTime asks.
export const call = (phone) => openUrl(`tel:${digits(phone).length === 10 ? '+977' : ''}${digits(phone)}`);
export const whatsapp = (phone, text = '') => openUrl(`https://wa.me/${nepal(phone)}${text ? `?text=${encodeURIComponent(text)}` : ''}`);
export const maps = (lat, lng) => openUrl(`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`);
export const shareText = async (message, url) => { await settled(); return Share.share(url ? { message, url } : { message }); };

const A4 = { width: 595, height: 842 }; // expo-print starts from US Letter
// Paper: html is a whole page. AirPrint's own window opens; closing it is not a fault.
// `size`: other paper than A4, in points. A panel has to be put aside first (core/layer.js, useAside): AirPrint's window cannot
// stand over one and would never come. If one is open all the same, the share window opens with the page; it has Print as well.
export async function printHtml(html, landscape = false, size) {
  const paper = size || (landscape ? { width: 842, height: 595 } : A4);
  await settled();
  if (!web && covered()) return sharePdf(html, 'Pick Me', paper);
  try { await Print.printAsync({ html, ...paper, orientation: landscape ? 'landscape' : 'portrait' }); } catch (e) { if (!/did not complete|cancel/i.test(String(e && e.message))) throw new Error('The iPad could not print this. Check that the printer is on and on the same Wi-Fi.'); }
  return undefined;
}
const share = async (uri, more) => { await settled(); return Sharing.shareAsync(uri, more); };
const safe = (name) => String(name || 'Pick Me').replace(/[^\w .-]+/g, ' ').trim().slice(0, 80);
export async function sharePdf(html, name, size) {
  if (web) return printHtml(html, false, size);
  const made = await Print.printToFileAsync({ html, ...(size || A4) });
  const f = new File(Paths.cache, `${safe(name)}.pdf`);
  if (f.exists) f.delete();
  await new File(made.uri).move(f);
  return share(f.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
}
// A text file (CSV, notes) made here.
export async function shareFile(text, name, mimeType = 'text/plain') {
  if (web) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: mimeType })); a.download = name; a.click(); return undefined; }
  const f = new File(Paths.cache, safe(name));
  if (f.exists) f.delete();
  await f.create(); await f.write(text);
  return share(f.uri, { mimeType });
}
// A file kept on the cafe's server (a backup, a CSV, a scan): fetched with the iPad's sign-in, then iPadOS's share window.
export async function shareFromServer(path, name) {
  if (web) { window.open(BASE + path); return undefined; }
  const f = new File(Paths.cache, safe(name));
  if (f.exists) f.delete();
  const got = await File.downloadFileAsync(BASE + path, f, { headers: authHeader(), idempotent: true });
  return share(got.uri);
}
