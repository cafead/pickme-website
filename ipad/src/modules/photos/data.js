import { Platform } from 'react-native';
import { BASE, authHeader, post } from '../../core/api';
import { refresh, useLive } from '../../core/live';
import { newId } from '../../core/format';
import { shareFromServer } from '../../core/out';

export const PATH = '/api/admin/photo-maker';
export const running = (d) => Boolean(d && (d.jobs || []).some((j) => !j.ended));
// Asked every 2 seconds while pictures are being made, else once a minute.
export function usePictures() {
  const live = useLive(PATH, 60);
  useLive(running(live.data) ? PATH : null, 2);
  return live;
}
let job = { of: '', id: '' }; // kept until the answer is there, so a second press makes the same pictures and not more
export async function make({ words, many, quality, start, change, made, ...choices }) { // `made` is only the page's own mark
  const of = JSON.stringify([words, many, quality, start, change, choices]);
  if (job.of !== of) job = { of, id: newId('j') };
  const r = await post(`${PATH}/make`, { id: job.id, words, many, quality, start, change, choices });
  job = { of: '', id: '' };
  await refresh(PATH);
  return r;
}
// The picture as the website, the menu and the design studio know it: '/uploads/…'
export const useFor = async (id, what) => (await post(`${PATH}/pictures/${id}/use`, { for: what })).url;
export async function share(r) {
  const name = `Pick Me picture ${r.id.slice(0, 4)}.jpg`;
  if (Platform.OS !== 'web') return shareFromServer(r.url, name);
  const blob = await (await fetch(BASE + r.url, { headers: authHeader() })).blob(); // a browser needs the sign-in too
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  return undefined;
}
