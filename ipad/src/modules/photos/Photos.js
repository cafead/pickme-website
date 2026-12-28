import React, { useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { S } from '../../core/theme';
import { useNav } from '../../nav/context';
import { Columns, Load, Screen } from '../../ui';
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
  const put = (next) => setDraft((was) => { const now = { ...was, ...next }; AsyncStorage.setItem(KEY, JSON.stringify(now)).catch(() => {}); return now; });
  useEffect(() => { AsyncStorage.getItem(KEY).then((t) => { if (t) setDraft((was) => ({ ...was, ...JSON.parse(t) })); }).catch(() => {}).finally(() => { if (params.words || params.change) take(); }); }, []);
  function take() {
    const { words = '', change = '', startUrl = '', shape } = params;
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
