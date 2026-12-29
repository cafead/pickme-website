// Signed in once (owner: "she would never have to log in again"). The sign-in is renewed at every opening; it ends only when
// Arpana signs out here, or this iPad is signed out from another iPad or the website's admin.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as Device from 'expo-device';
import * as api from './api';
import * as secret from './secret';
import { forgetAll } from './live';
import { bringBack, putAway } from './drafts';
import { forgetNotes } from './notes';
import { forgetOutbox } from './outbox';
import { VERSION } from './version';

const KEY = 'pm_ipad_token';
const WHO = 'pm_ipad_who';
const WHERE = 'pm_ipad_where'; // 'review' while the reviewer's made-up cafe is used; written and dropped with the sign-in
const LEFT = 'pm_ipad_left'; // signed out without internet: the cafe is told with the next connection
const Ctx = createContext(null);
async function call(path, token, method = 'GET', base = api.BASE) {
  const stop = new AbortController(); const t = setTimeout(() => stop.abort(), 15000);
  try { return await fetch(base + path, { method, signal: stop.signal, headers: { Accept: 'application/json', 'X-PM-Auth': token } }); } finally { clearTimeout(t); }
}
// Ends this sign-in at the cafe's server, which also stops this iPad's notices. false = the cafe could not be reached.
async function tell(token, base = api.BASE) {
  try {
    const r = await call('/api/admin/ipad/devices', token, 'GET', base);
    if (r.status === 401) return true; // already out
    if (!r.ok) return false;
    const { here } = await r.json();
    if (!here) return true;
    const a = await call(`/api/admin/ipad/devices/${here}/out`, token, 'POST', base);
    return a.ok || a.status === 404 || a.status === 401;
  } catch (e) { return false; }
}
const left = async () => JSON.parse((await secret.read(LEFT)) || '[]');
let telling = false;
async function tellLeft() {
  if (telling) return; telling = true;
  try {
    const gone = [];
    for (const t of await left()) if (await tell(...(typeof t === 'string' ? [t, api.HOME] : [t.t, t.at]))) gone.push(t);
    if (gone.length) { const still = (await left()).filter((t) => !gone.some((g) => (g.t || g) === (t.t || t))); await (still.length ? secret.write(LEFT, JSON.stringify(still)) : secret.drop(LEFT)); }
  } catch (e) { /* next time */ } finally { telling = false; }
}
setInterval(tellLeft, 30000);
// iPadOS calls every iPad just "iPad", so the model stands behind its name.
const device = () => { const [name, model] = [Device.deviceName || '', Device.modelName || '']; return !name ? model || 'iPad' : model && !name.includes(model) ? `${name}, ${model}` : name; };
// Whose unsaved changes these are (drafts.js).
const owner = (r, review) => `${review ? 'review ' : ''}${r.second ? `owner ${r.owner || r.name}` : 'main'}`;
export function SessionProvider({ children }) {
  const [state, setState] = useState({ ready: false, in: false, name: '', second: false, why: '', turn: 0 });
  const out = useCallback(async (why) => {
    api.setToken('');
    let n = 0;
    try { const [who, where] = await Promise.all([secret.read(WHO), secret.read(WHERE)]); if (who) n = await putAway(owner(JSON.parse(who), where === 'review')); } catch (e) { /* signs out anyway */ }
    api.goTo(false);
    await Promise.all([secret.drop(KEY), secret.drop(WHO), secret.drop(WHERE), forgetAll(), forgetNotes(), forgetOutbox()]).catch(() => {});
    setState({ ready: true, in: false, name: '', second: false, why: [why, why && n ? 'What you had not saved is kept on this iPad and comes back when you sign in.' : ''].filter(Boolean).join(' '), turn: 0 });
  }, []);
  // `turn` moves with every new sign-in, so what belongs to a sign-in (the notices) is set up again.
  const enter = useCallback((r, at) => setState({ ready: true, in: true, name: r.name, second: Boolean(r.second), why: '', turn: at }), []);
  const store = useCallback(async (r) => {
    if (r.token) { api.setToken(r.token); await secret.write(KEY, r.token); }
    await secret.write(WHO, JSON.stringify({ name: r.name, second: r.second, owner: r.owner }));
  }, []);
  useEffect(() => {
    api.whenSignedOut(() => out('This iPad was signed out from another place. Sign in again to go on.'));
    (async () => {
      let t = null; let who = {};
      try { api.goTo((await secret.read(WHERE)) === 'review'); t = await secret.read(KEY); who = JSON.parse((await secret.read(WHO)) || '{}'); } catch (e) { /* first opening */ }
      if (!t) { setState((s) => ({ ...s, ready: true })); return; }
      api.setToken(t);
      setState({ ready: true, in: true, name: who.name || 'Arpana', second: Boolean(who.second), why: '', turn: 0 });
      try { const r = await api.post('/api/admin/ipad/open', { device: device(), version: VERSION }); await store(r); enter(r, 0); } catch (e) { /* no internet: goes on with the sign-in it has */ }
    })();
  }, [enter, store, out]);
  const value = useMemo(() => ({
    ...state,
    signIn: async (username, password) => {
      const review = api.isReview(username);
      api.goTo(review);
      try {
        const r = await api.post('/api/ipad/login', { username: review ? '' : username, password, device: device(), version: VERSION });
        // The iPad could not keep the sign-in: said in plain words, and nothing of it stays, here or at the cafe.
        try { if (review) await secret.write(WHERE, 'review'); await store(r); } catch (e) {
          api.setToken(''); tell(r.token, api.BASE);
          await Promise.all([KEY, WHO, WHERE].map((k) => secret.drop(k).catch(() => {})));
          throw new Error('Your password is right, but this iPad could not keep you signed in. Restart the iPad and try again.');
        }
        await bringBack(owner(r, review)); // by login, not by name: a name can be changed
        enter(r, Date.now());
      } catch (e) { api.goTo(false); throw e; }
    },
    signOut: async () => {
      const token = api.getToken(); const base = api.BASE;
      const told = await tell(token);
      await out(told ? '' : 'Signed out here. No internet: the cafe has not been told yet. It is told by itself when the internet is back and the app is open.');
      if (!told) { try { await secret.write(LEFT, JSON.stringify([...(await left()), { t: token, at: base }].slice(-5))); } catch (e) { /* signed out here anyway */ } }
    },
  }), [state, enter, store, out]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useSession = () => useContext(Ctx);
// Who switches on what costs money: Dipendra, and he is not told so about himself.
export const useSwitchOn = () => (useSession().second ? 'Its key has to be set on Railway first.' : 'Dipendra has to switch it on.');
