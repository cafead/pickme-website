import React, { useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { S } from '../../core/theme';
import { useNav } from '../../nav/context';
import { Columns, Load, Screen, ask } from '../../ui';
import { START } from './choices';
import { usePictures } from './data';
import Composer from './Composer';
import Gallery from './Gallery';
import NotOn from './NotOn';

const KEY = 'photos:draft';
// go('photos', 'main', { words, at }) opens it with words already written; `change` starts from a made picture.
export default function Photos({ params, push }) {
  const live = usePictures();
  const [draft, setDraft] = useState(START);
  const top = useRef(null);
  const { width } = useNav();
  const up = () => { if (top.current && top.current.scrollTo) top.current.scrollTo({ y: 0, animated: true }); };
  const latest = useRef(START);
  latest.current = draft;
  const put = (next) => setDraft((was) => { const now = { ...was, ...next }; AsyncStorage.setItem(KEY, JSON.stringify(now)).catch(() => {}); return now; });
  useEffect(() => { AsyncStorage.getItem(KEY).then((t) => { const was = { ...START, ...(t ? JSON.parse(t) : {}) }; if (t) setDraft(was); return was; }).catch(() => START).then((was) => { if (params.words || params.change) take(was); }); }, []);
  // Words she has written and not used yet are not replaced without asking.
  async function take(was = latest.current) {
    const { change = '', startUrl = '', shape } = params; let { words = '' } = params;
    const own = (was.words || '').trim();
    if (own && own !== words.trim() && own !== (was.made || '').trim() && !(await ask('Use the new words?', `Your own words in the box would go: "${own.slice(0, 90)}${own.length > 90 ? '…' : ''}"`, 'Use the new words', { no: 'Keep my words' }))) {
      if (!change) return;
      words = was.words;
    }
    put({ words, what: '', change, startUrl, start: '', ...(shape ? { shape } : {}) });
    up();
  }
  const first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } if (params.words || params.change) take(); }, [params.at, params.words, params.change]);
  return (
    <Screen title="Photo maker" note="Pictures for posts and designs, from a few words" live={live} scrollRef={top}>
      <Load of={live} rows={6}>{(d) => (
        <>
          {d.on ? null : <NotOn />}
          {/* side by side, the new pictures appear at the top of the right column */}
          <Columns share={0.82} gap={S.lg} left={<Composer d={d} draft={draft} put={put} onMade={() => { if (width >= 928) up(); }} />} right={<Gallery d={d} open={(id) => push('picture', { id })} />} />
        </>
      )}</Load>
    </Screen>
  );
}
