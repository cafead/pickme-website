// What a message says, in short: links and names inside a text, one line for the list, sizes and days.
import { Icons as I } from '../../ui';
import { dayName, dayOf, time, today } from '../../core/format';
import { Ban } from './icons';

export const dur = (s) => `${Math.floor((s || 0) / 60)}:${String(Math.floor((s || 0) % 60)).padStart(2, '0')}`;
export const size = (n) => (!n ? '' : n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);
export const when = (iso) => (!iso ? '' : dayOf(iso) === today() ? time(iso) : dayName(dayOf(iso)).replace(/, .*/, ''));
export const first = (name) => String(name || '').split(' ')[0];
export const initials = (name) => String(name || '').trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase();

// The server's one-line texts begin with an emoji for photos, files and so on; the app shows its own icon instead.
const SIGN = { '📷': I.Camera, '🎤': I.Mic, '📄': I.FileText, '📍': I.MapPin, '🚫': Ban };
export function short(text) {
  const t = String(text || ''); const sign = Object.keys(SIGN).find((e) => t.startsWith(e));
  return sign ? { Icon: SIGN[sign], text: t.slice(sign.length).trim() } : { Icon: null, text: t };
}
// The same line for a message this iPad holds (quotes, what VoiceOver reads, the text to search in).
export function lineOf(m) {
  if (m.deleted) return 'This message was deleted';
  const more = m.text ? `: ${m.text}` : '';
  if (m.voice) return `Voice message, ${dur(m.voice.dur)}`;
  if (m.pics && m.pics.length) return `${m.pics.length > 1 ? `${m.pics.length} photos` : 'Photo'}${more}`;
  if (m.file) return `${m.file.name}${more}`;
  if (m.loc) return `Location${m.loc.label ? `: ${m.loc.label}` : ''}`;
  return m.text || '';
}

// One to three emojis alone are shown big, without a bubble.
const EMO = /^(?:\p{Extended_Pictographic}|\p{Emoji_Presentation}|\p{Emoji_Modifier}|\p{Regional_Indicator}|\uFE0F|\u200D|\s)+$/u;
export function bigEmoji(text) {
  const t = String(text || '').trim();
  if (!t || t.length > 24 || !EMO.test(t)) return false;
  return [...t.replace(/\S\u200D/gu, '').replace(/[\uFE0F\u200D\s]|\p{Emoji_Modifier}/gu, '')].length <= 3;
}

const PART = /(https?:\/\/[^\s<>"]+|www\.[^\s<>"]+\.[a-z]{2,}[^\s<>"]*|(?:\+?977[- ]?)?9[678]\d{8}|@[\p{L}\p{N}_.-]{2,30})/gu;
// 'Call 9800000001' gives [{ t: 'Call ' }, { t: '9800000001', tel }]; also url and at (a name).
export function parts(text) {
  const s = String(text || ''); const out = []; let last = 0;
  for (const m of s.matchAll(PART)) {
    const word = m[0].replace(/[.,!?)]+$/, '');
    if (m.index > last) out.push({ t: s.slice(last, m.index) });
    out.push(word[0] === '@' ? { t: word, at: true } : /^[+9]/.test(word) ? { t: word, tel: word } : { t: word, url: /^www/.test(word) ? `https://${word}` : word });
    last = m.index + word.length;
  }
  if (last < s.length) out.push({ t: s.slice(last) });
  return out;
}
export const firstUrl = (text) => (parts(text).find((p) => p.url) || {}).url || '';
