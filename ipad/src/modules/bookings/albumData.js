// Guest photo albums ("Guest moments" on the website): what an album is, how long it shows, and sending its photos.
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { saveContent } from '../../core/content';
import { choosePhoto, sendPhoto } from '../../core/photo';
import { addDays, adLabel, today } from '../../core/format';

export const MAX = 30;
// 'now' | 'soon' | 'over', and the words for it. The first day counts as day one.
export function stateOf(a) {
  const t = today(); const start = a.date || t; const end = addDays(start, Math.max(1, Number(a.days) || 1));
  if (!(a.photos || []).length) return ['soon', 'No photos yet, not shown'];
  if (t < start) return ['soon', `Starts on ${adLabel(start)}`];
  if (t >= end) return ['over', `Ended, hidden since ${adLabel(end)}`];
  const left = Math.round((Date.parse(end) - Date.parse(t)) / 864e5);
  return ['now', left === 1 ? 'On the website, last day today' : `On the website, ${left} days left`];
}
export const TONE = { now: 'ok', soon: 'blue', over: 'plain' };

// With downloads on, the photo also goes up in full size, and a smaller copy is what the page shows.
export const pick = (download, room, camera) => choosePhoto(download ? { many: room, side: 100000, quality: 0.95, camera } : { many: room, side: 1800, camera });
async function pageSize(p) {
  if (Math.max(p.width, p.height) <= 1800) return p;
  const m = ImageManipulator.manipulate(p.uri); m.resize(p.width >= p.height ? { width: 1800 } : { height: 1800 });
  return { uri: (await (await m.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.82 })).uri, type: 'image/jpeg' };
}
// Sends them one after another. Each sent photo keeps its address in `sent`, so trying again goes on where it stopped.
export async function sendAll(list, download, say) {
  for (let i = 0; i < list.length; i += 1) {
    const p = list[i];
    if (!p.sent) {
      say(`Sending photo ${i + 1} of ${list.length}`);
      const image = (await sendPhoto(download ? await pageSize(p) : p, '/api/admin/upload?moment=1')).url;
      p.sent = { image, full: download ? (await sendPhoto(p, '/api/admin/upload-full')).url : '' };
    }
  }
  say('');
  return list.map((p) => p.sent);
}
// Changes one album in the newest version of the website's content.
export const editAlbum = (id, edit, note) => saveContent((c) => {
  const a = ((c.moments || {}).albums || []).find((x) => x.id === id);
  if (!a) throw new Error('This album was deleted on another device.');
  edit(a);
}, note);
export const addAlbum = (album) => saveContent((c) => { c.moments = { ...c.moments, albums: [album, ...((c.moments || {}).albums || [])] }; }, `New album: ${album.title}`);
export const dropAlbums = (ids, note) => saveContent((c) => { c.moments.albums = c.moments.albums.filter((a) => !ids.includes(a.id)); }, note);
