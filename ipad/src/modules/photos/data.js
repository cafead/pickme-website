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
export async function make({ words, many, quality, start, change, ...choices }) {
  const r = await post(`${PATH}/make`, { id: newId('j'), words, many, quality, start, change, choices });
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
