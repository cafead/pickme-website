// The two jobs that change the cafe's secret key: her own password, and signing everybody out. From that moment every
// sign-in is void, also this iPad's, so the app signs itself in again at once with the password she typed.
import * as api from '../../core/api';
import { refresh } from '../../core/live';
import { IPADS } from './data';

const post = (path, body, token) => { api.setToken(token); const p = api.post(path, body); api.setToken(''); return p; };
// While it runs the app keeps no token: a refused password (401) or a list asked meanwhile would otherwise sign the iPad out.
async function quietly(run) {
  const mine = api.getToken();
  try { return await run(mine); } catch (e) { if (!api.getToken()) api.setToken(mine); throw e; }
}
// The second owner's change keeps every sign-in; the first owner's voids them all.
export const changePassword = ({ second, signIn, current, next }) => quietly(async (mine) => {
  if (second) { await post('/api/desk/me/password', { current, next }, mine); api.setToken(mine); return; }
  await post('/api/admin/password', { current, next }, mine);
  await signIn('', next);
  await tidy();
});
export const signOutEverywhere = ({ username, password, signIn }) => quietly(async (mine) => {
  await api.post('/api/ipad/login', { username, password, device: 'Checking the password' }); // wrong password: stops here, nothing changed
  await post('/api/admin/signout-all', {}, mine);
  await signIn(username, password);
  await tidy();
});
// The sign-ins from before are void: they leave the list of iPads.
async function tidy() {
  const d = await api.get(IPADS);
  await Promise.all(d.rows.filter((r) => r.id !== d.here).map((r) => api.post(`${IPADS}/${r.id}/out`).catch(() => {})));
  refresh(IPADS);
}
