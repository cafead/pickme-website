// The design studio (owner's task: everything the website's studio has, as real iPad screens). The first page lists designs
// and templates; opening one fills the screen. The drawing page stays loaded behind both, so going back and forth is quick.
import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View, useWindowDimensions } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { S, useC } from '../../core/theme';
import { Active, refresh } from '../../core/live';
import { useNav } from '../../nav/context';
import { Txt, ask, toast } from '../../ui';
import { Editor, WIDE, room } from './Editor';
import { Engine } from './Engine';
import { Home } from './Home';
import { Naming, Newer } from './Naming';
import { LIB } from './files';
import { call, peek, tap, useLink } from './link';
import { keeper } from '../../core/drafts';

// A design that was not saved when she was signed out from another place. It opens again with the studio.
let left = null; let showing = false;
const KEY = 'studio:open';
const ipad = keeper(KEY, 'Design studio', { value: () => left || (showing && peek('ready') ? call('unsaved') : null), load: (d) => { left = d; showing = false; } });
const disk = AsyncStorage.getItem(KEY).then((t) => { if (t && !left) left = JSON.parse(t); }).catch(() => {});

export default function Studio({ params }) {
  const C = useC();
  const on = useContext(Active);
  const { setBare } = useNav();
  const inset = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const state = useLink('state'), lists = useLink('lists');
  const [open, setOpen] = useState(false);
  const [wait, setWait] = useState(false);
  const [tool, setTool] = useState('');
  const [bars, setBars] = useState(170);
  useEffect(() => { setBare(on && open); return () => { if (on && open) setBare(false); }; }, [on, open, setBare]);

  // start('blank', 'story'), start('template', id, 'photo'), start('open', 'designs', id), start('design', text, name)
  const start = useCallback(async (how, ...args) => {
    setWait(true); setOpen(true); setTool('');
    try {
      if (how !== 'here') { const r = await call(how, ...args); if (r && r.ok === false) throw new Error('This design could not be opened. Check the internet and try again.'); }
      if (how === 'blank' || how === 'photo') { setTool(args[0] === 'reel' ? 'photos' : how === 'photo' ? 'text' : width >= WIDE ? 'photos' : ''); if (args[0] === 'reel') tap('tab', 'photos'); else if (how === 'photo') tap('tab', 'text'); }
    } catch (e) { toast(e.message, 'bad'); setOpen(false); }
    setWait(false);
  }, [width]);
  // Another page may send a photo here. Each time once: turning the iPad must not start it again.
  const given = useRef(null);
  useEffect(() => { if (params && params.photo && given.current !== params) { given.current = params; start('photo', params.photo, params.name || ''); } }, [params, start]);
  useEffect(() => { showing = open; }, [open]);
  useEffect(() => { disk.then(async () => { if (!left) return; const d = left; await start('goOn', d); if (left === d) { left = null; ipad.write(null); toast('This design was not saved when you were signed out. Here it is again.'); } }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const lost = useLink('lost');
  useEffect(() => { if (!lost) return; setTool(''); setOpen(false); toast('The iPad needed the memory and closed the studio. This design was not saved yet, so it is gone.', 'bad'); }, [lost]);
  const back = async () => {
    try { await call('leave'); } catch (e) {
      if (!await ask('Leave without saving?', `${e.message} The last changes would be lost.`, 'Leave without saving', { no: 'Stay here' })) return;
      await call('drop').catch(() => {});
    }
    tap('tab', 'none'); setTool(''); setOpen(false); refresh(LIB);
  };
  const box = room({ width, height, inset, tool, reel: Boolean(state && state.reel), bars });
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Engine hidden={!open} style={{ position: 'absolute', ...(open ? box : { left: 0, top: 0, width: '100%', height: '100%' }) }} />
      {!open ? <View style={{ flex: 1, backgroundColor: C.bg }}><Home start={start} /></View> : null}
      {open && state && !wait ? <Editor state={state} sizes={lists && lists.sizes} width={width} height={height} tool={tool} setTool={setTool} onBack={back} bars={bars} onBars={setBars} /> : null}
      {open && (!state || wait) ? <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', gap: S.md }}><ActivityIndicator color={C.gold} /><Txt c="soft">Opening the design</Txt></View> : null}
      <Naming />
      <Newer />
    </View>
  );
}
