// Paper out of the iPad: AirPrint and PDF, always A4. (expo-print makes US Letter unless the size is given.)
import { Platform } from 'react-native';
import * as Print from 'expo-print';
import { File, Paths } from 'expo-file-system';
import { BASE, authHeader } from '../../../core/api';
import { settled } from '../../../core/layer';
import { sharePdf } from '../../../core/out';

const web = Platform.OS === 'web';
const A4 = { width: 595.28, height: 841.89, margins: { top: 0, right: 0, bottom: 0, left: 0 } };
const quiet = (e) => /did not complete|cancel/i.test(String(e && e.message)); // she closed the print window

async function start(uri) {
  await settled();
  try { await Print.printAsync({ uri }); } catch (e) { if (!quiet(e)) throw new Error('The iPad could not print this. Check that the printer is on and on the same Wi-Fi.'); }
}
export async function printPaper(html) {
  if (web) return inBrowser(html);
  let pdf;
  try { pdf = await Print.printToFileAsync({ html, ...A4 }); } catch (e) { throw new Error('The page could not be made ready for printing. Try again.'); }
  return start(pdf.uri);
}
export const sharePaper = (html, name) => (web ? inBrowser(html) : sharePdf(html, name, A4));
// A PDF that is kept on the cafe's server (a scanned letter).
export async function printFromServer(path, name) {
  if (web) return window.open(BASE + path);
  const f = new File(Paths.cache, `${name}.pdf`);
  if (f.exists) f.delete();
  const got = await File.downloadFileAsync(BASE + path, f, { headers: authHeader(), idempotent: true });
  return start(got.uri);
}
// On a computer (for checking): the page in a frame of its own. The tests catch it with window.__paper.
function inBrowser(html) {
  if (window.__paper) { window.__paper(html); return undefined; }
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;left:-9999px;width:794px;height:1123px;border:0';
  f.srcdoc = html;
  f.onload = () => { f.contentWindow.focus(); f.contentWindow.print(); setTimeout(() => f.remove(), 60000); };
  document.body.appendChild(f);
  return undefined;
}
