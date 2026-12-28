// One letter while she writes. It saves by itself 1.2 seconds after the last key, sends only the parts she changed, and keeps
// them on the iPad until the server has them (no internet, app closed). When another device changed the letter meanwhile
// (the server says 'newer'), she chooses.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { get, put } from '../../../core/api';
import { change, refresh, useLive } from '../../../core/live';
import { signInNow } from '../../../core/drafts';
import { ask, toast } from '../../../ui';
import { LIST, OPTS, pathOf } from './model';

const KEEP = 'paper:letter:';
const none = (m) => !Object.keys(m.doc).length && !m.opts;
// Letters written without internet and left: sent when the list is opened again. One that was changed elsewhere waits to be opened.
export async function sendKept() {
  const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(KEEP));
  let n = 0;
  for (const k of keys) {
    const m = JSON.parse(await AsyncStorage.getItem(k)); const id = k.slice(KEEP.length);
    try { const l = await put(pathOf(id), m); await AsyncStorage.removeItem(k); change(pathOf(id), () => l); n += 1; } catch (e) { if (e.offline) break; if (e.status === 404 && !(Date.parse(m.base) > Date.now() - 60 * 86400e3)) await AsyncStorage.removeItem(k); } // deleted meanwhile: kept while it can be brought back
  }
  if (n) refresh(LIST());
}

// The letter was deleted elsewhere while she wrote: onGone.again(l) makes a new one with her words, onGone.leave(new one or null) goes on.
export function useLetter(id, onGone) {
  const live = useLive(pathOf(id), 0);
  const [l, setL] = useState(null);
  const [state, setState] = useState('saved'); // saved | waiting | offline | fault
  const [round, setRound] = useState(0); // goes up when the words came from elsewhere, so the text boxes take them
  const me = useRef({ mine: { doc: {}, opts: null }, base: '', busy: null, timer: null, l: null, on: true, asking: false, signIn: signInNow() }).current;
  const show = useCallback((x) => { me.l = x; if (me.on) setL(x); }, [me]);
  // Signed out meanwhile: what was not sent is put away for who wrote it (core/drafts.js), and nothing is written or sent any more.
  const over = () => me.signIn !== signInNow();
  const keep = () => !over() && (none(me.mine) ? AsyncStorage.removeItem(KEEP + id) : AsyncStorage.setItem(KEEP + id, JSON.stringify({ ...me.mine, opts: me.mine.opts || undefined, base: me.base }))).catch(() => {});

  const gone = useRef(onGone); gone.current = onGone;
  const lost = async () => {
    me.asking = true; setState('gone');
    const again = await ask('This letter was deleted', 'It was deleted on another device while you were writing.', 'Make a new letter with these words', { bad: false, no: 'Throw them away' });
    const made = again ? await gone.current.again(me.l) : null;
    me.asking = false;
    if (made || !again) { me.mine = { doc: {}, opts: null }; keep(); gone.current.leave(made); }
  };
  const save = useCallback(async (force = false) => {
    clearTimeout(me.timer);
    if (me.busy) await me.busy;
    if (none(me.mine) || me.asking || over()) return;
    const sent = me.mine;
    me.mine = { doc: {}, opts: null };
    me.busy = (async () => {
      try {
        const r = await put(pathOf(id), { doc: sent.doc, opts: sent.opts || undefined, base: me.base, force });
        me.base = r.updatedAt;
        // Parts another device wrote come back with the answer: the boxes take them. Her own words keep their place.
        const other = Object.keys(r.doc).some((k) => !(k in sent.doc) && !(k in me.mine.doc) && me.l && r.doc[k] !== me.l.doc[k]);
        show({ ...r, doc: { ...r.doc, ...me.mine.doc }, opts: me.mine.opts || r.opts });
        if (other && me.on) setRound((x) => x + 1);
        change(pathOf(id), () => r); refresh(LIST());
        if (none(me.mine) && me.on) setState('saved');
      } catch (e) {
        me.mine = { doc: { ...sent.doc, ...me.mine.doc }, opts: me.mine.opts || sent.opts };
        if (e.data && e.data.code === 'newer') me.asking = true;
        else if (e.status === 404) { if (me.on) me.gone = true; }
        else { if (me.on) setState(e.offline ? 'offline' : 'fault'); if (!e.offline && me.on) toast(e.message, 'bad'); me.timer = setTimeout(() => save(), 15000); }
      } finally { me.busy = null; keep(); }
    })();
    await me.busy;
    if (me.gone) { me.gone = false; await lost(); return; }
    if (!me.asking) return;
    const mine = me.on && await ask('This letter was changed on another device', 'Keep what you wrote here, or show the other one? What you did not touch stays as it is there.', 'Keep mine', { bad: false, no: 'Show the other' });
    me.asking = false;
    if (mine) await save(true);
    else if (me.on) {
      me.mine = { doc: {}, opts: null }; keep();
      try { const n = await get(pathOf(id)); me.base = n.updatedAt; change(pathOf(id), () => n); show(n); setRound((x) => x + 1); setState('saved'); } catch (e) { toast(e.message, 'bad'); }
    }
  }, [id, me, show]); // eslint-disable-line react-hooks/exhaustive-deps

  // The letter from the server is shown when nothing here waits to be saved; what was kept on the iPad goes over it first.
  useEffect(() => {
    if (!live.data || (me.base && (!none(me.mine) || me.busy || me.base === live.data.updatedAt))) return;
    const first = !me.l;
    (async () => {
      const t = first ? await AsyncStorage.getItem(KEEP + id).catch(() => null) : null;
      const kept = t ? JSON.parse(t) : null;
      me.base = (kept && kept.base) || live.data.updatedAt;
      if (kept) { me.mine = { doc: kept.doc || {}, opts: kept.opts || null }; setState('waiting'); save(); }
      show({ ...live.data, doc: { ...live.data.doc, ...me.mine.doc }, opts: { ...OPTS, ...(me.mine.opts || live.data.opts) } });
      setRound((n) => n + 1);
    })();
  }, [live.data]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    me.on = true;
    const s = AppState.addEventListener('change', (x) => { if (x !== 'active') save(); });
    return () => { me.on = false; s.remove(); save(); };
  }, [me, save]);

  const touch = () => { setState('waiting'); keep(); clearTimeout(me.timer); me.timer = setTimeout(() => save(), 1200); };
  const setPart = (k, html) => { me.mine = { ...me.mine, doc: { ...me.mine.doc, [k]: html } }; show({ ...me.l, doc: { ...me.l.doc, [k]: html } }); touch(); };
  const setOpt = (k, v) => { const opts = { ...me.l.opts, [k]: v }; me.mine = { ...me.mine, opts }; show({ ...me.l, opts }); touch(); };
  const drop = () => { clearTimeout(me.timer); me.mine = { doc: {}, opts: null }; keep(); }; // the letter is deleted: nothing more to send
  return { live, l, state, round, setPart, setOpt, save, drop };
}
