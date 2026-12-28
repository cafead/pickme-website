// Signed in once (owner: "she would never have to log in again"). The sign-in is renewed at every opening; it ends only when
// Arpana signs out here, or this iPad is signed out from another iPad or the website's admin.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as Device from 'expo-device';
import * as api from './api';
import * as secret from './secret';
import { forgetAll } from './live';
import { forgetNotes } from './notes';
import { forgetOutbox } from './outbox';
import { VERSION } from './version';

const KEY = 'pm_ipad_token';
const WHO = 'pm_ipad_who';
const Ctx = createContext(null);
// iPadOS calls every iPad just "iPad", so the model stands behind its name.
const device = () => { const [name, model] = [Device.deviceName || '', Device.modelName || '']; return !name ? model || 'iPad' : model && !name.includes(model) ? `${name}, ${model}` : name; };
export function SessionProvider({ children }) {
  const [state, setState] = useState({ ready: false, in: false, name: '', second: false, why: '' });
  const out = useCallback(async (why) => {
    api.setToken('');
    await Promise.all([secret.drop(KEY), secret.drop(WHO), forgetAll(), forgetNotes(), forgetOutbox()]).catch(() => {});
    setState({ ready: true, in: false, name: '', second: false, why: why || '' });
  }, []);
  const keep = useCallback(async (r) => {
    if (r.token) { api.setToken(r.token); await secret.write(KEY, r.token); }
    await secret.write(WHO, JSON.stringify({ name: r.name, second: r.second }));
    setState({ ready: true, in: true, name: r.name, second: Boolean(r.second), why: '' });
  }, []);
  useEffect(() => {
    api.whenSignedOut(() => out('This iPad was signed out from another place. Sign in again to go on.'));
    (async () => {
      let t = null; let who = {};
      try { t = await secret.read(KEY); who = JSON.parse((await secret.read(WHO)) || '{}'); } catch (e) { /* first opening */ }
      if (!t) { setState((s) => ({ ...s, ready: true })); return; }
      api.setToken(t);
      setState({ ready: true, in: true, name: who.name || 'Arpana', second: Boolean(who.second), why: '' });
      try { await keep(await api.post('/api/admin/ipad/open', { device: device(), version: VERSION })); } catch (e) { /* no internet: goes on with the sign-in it has */ }
    })();
  }, [keep, out]);
  const value = useMemo(() => ({
    ...state,
    signIn: async (username, password) => keep(await api.post('/api/ipad/login', { username, password, device: device(), version: VERSION })),
    signOut: async () => {
      try { const d = await api.get('/api/admin/ipad/devices'); if (d.here) await api.post(`/api/admin/ipad/devices/${d.here}/out`); } catch (e) { /* signed out here anyway */ }
      await out('');
    },
  }), [state, keep, out]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useSession = () => useContext(Ctx);
