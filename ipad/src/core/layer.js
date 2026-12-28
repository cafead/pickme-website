// Whatever stands over the whole app (kit's Sheet, a photo on the full screen) is a Layer. iPadOS refuses to open one while
// another one from the same page is still open or sliding away, and then shows nothing at all. So one rule here for all of
// them: a Layer waits until the one before it is gone. Layers inside a Layer (a panel opened from a panel) are fine.
import React, { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Modal, Platform } from 'react-native';

// How long iPadOS slides a panel in or out, with a little room. A browser needs none (a test sets PM_SLIDE to try the waiting).
const SLIDE = Platform.OS === 'web' ? (typeof window !== 'undefined' && window.PM_SLIDE) || 0 : 600;
const live = new Set(); // { up: the layer it stands on, at: since when it is open }
let closedAt = 0;
const Above = React.createContext(null);
const Up = React.createContext(true); // false while the panel around it is still sliding in: iPadOS gives no keyboard then
export const useUp = () => useContext(Up);
const wait = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
const left = (since) => Math.max(0, SLIDE - (Date.now() - since));
export const covered = () => live.size > 0;
// Before one of iPadOS's own windows (share, print, camera, files): until no panel is sliding away any more.
export async function settled() { if (SLIDE) { await wait(30); while (left(closedAt)) await wait(left(closedAt)); } }

export default function Layer({ open, onShow, children, ...rest }) {
  const up = useContext(Above);
  const me = useRef(null); if (!me.current) me.current = { up, at: 0 };
  const [turn, setTurn] = useState(false); const [there, setThere] = useState(false);
  const on = Boolean(open);
  // Its end is written down before any other layer of the same moment asks whether it may open.
  useLayoutEffect(() => (on ? () => { if (live.delete(me.current)) closedAt = Date.now(); } : undefined), [on]);
  useEffect(() => {
    if (!on) { setTurn(false); setThere(false); return undefined; }
    let t;
    const ask = () => {
      const other = [...live].some((l) => l !== me.current && l.up === up);
      const more = Math.max(left(closedAt), up ? left(up.at) : 0);
      if (other || more) { t = setTimeout(ask, other ? 60 : more); return; }
      me.current.at = Date.now(); live.add(me.current); setTurn(true);
    };
    ask();
    return () => clearTimeout(t);
  }, [on, up]);
  return (
    <Modal visible={on && turn} onShow={(e) => { setThere(true); if (onShow) onShow(e); }} {...rest}>
      <Above.Provider value={me.current}><Up.Provider value={there}>{children}</Up.Provider></Above.Provider>
    </Modal>
  );
}
// const [away, aside] = useAside();  <Sheet open={open && !away}>  aside(run): the panel goes away, run() opens a window that
// cannot stand over a panel (AirPrint), and the panel comes back as it was.
export function useAside() {
  const [away, setAway] = useState(false);
  const aside = async (run) => { if (!SLIDE) return run(); setAway(true); try { await settled(); return await run(); } finally { setAway(false); } };
  return [away, aside];
}
