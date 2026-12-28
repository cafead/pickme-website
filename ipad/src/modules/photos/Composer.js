import React, { useState } from 'react';
import { View } from 'react-native';
import { S, R, useC } from '../../core/theme';
import { request } from '../../core/api';
import { choosePhoto, sendPhoto } from '../../core/photo';
import { done } from '../../core/haptic';
import { Btn, Chips, Field, IconBtn, Icons, Press, Section, Seg, Stepper, Txt, act, toast } from '../../ui';
import { BACKGROUND, QUALITY, SEASON, STYLE, WHAT, nameOf } from './choices';
import { PATH, make, running } from './data';
import Shapes from './Shapes';
import Shot from './Shot';

const Part = ({ title, children }) => <View style={{ gap: S.sm }}><Txt t="small" c="soft" style={{ fontWeight: '600' }}>{title}</Txt>{children}</View>;

// Words and choices in, pictures out. `draft` is kept by the page (and on the iPad), so nothing written is lost.
export default function Composer({ d, draft, put, onMade }) {
  const C = useC();
  const [more, setMore] = useState(false);
  const [before, setBefore] = useState(null); // her own words, while Claude's are in the box
  const [fault, setFault] = useState(''); // of the better words, under the box
  const [stop, setStop] = useState(''); // why no picture is made, above the gold button
  const from = draft.start || draft.change;
  const ready = Boolean(draft.words.trim() || draft.what || from);
  const busy = running(d);
  const free = d.left[draft.quality];
  const one = (key) => (v) => put({ [key]: draft[key] === v ? '' : v }); // a second tap takes the choice off again

  const better = async () => {
    setFault('');
    try {
      const { text } = await request(`${PATH}/words`, { method: 'POST', body: { words: draft.words, choices: draft }, timeout: 60000 });
      setBefore(draft.words); put({ words: text });
    } catch (e) { setFault(e.message); }
  };
  const photo = (camera) => act(async () => {
    const p = await choosePhoto({ camera, side: 1024, quality: 0.9 });
    if (!p) return;
    const { start } = await sendPhoto(p, `${PATH}/start`);
    put({ start, startUrl: `${PATH}/file/${start}`, change: '' });
  });
  const go = async () => {
    setStop('');
    try { await make(draft); put({ made: draft.words }); done(); setBefore(null); toast(draft.many > 1 ? 'The pictures are being made' : 'The picture is being made'); onMade(); } catch (e) { setStop(e.message); }
  };

  return (
    <Section title="A new picture" gap={S.lg}>
      <View style={{ gap: S.xs }}>
        <Field label="What should it show?" multiline maxLength={700} value={draft.words} onChangeText={(words) => { setFault(''); setStop(''); put({ words }); }} placeholder="Iced latte with chocolate, morning light" error={fault} hint="English or Nepali. A few words are enough." testID="photo-words" />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: S.sm }}>
          {d.claude ? <Btn kind="quiet" small icon={Icons.Sparkles} title="Make better words" disabled={!draft.words.trim() && !draft.what} onPress={better} testID="photo-better" /> : null}
          {from ? null : <><Btn kind="quiet" small icon={Icons.Image} title="Start from my photo" disabled={!d.on} onPress={() => photo(false)} /><Btn kind="quiet" small icon={Icons.Camera} title="Take a photo" disabled={!d.on} onPress={() => photo(true)} /></>}
          {before !== null ? <Btn kind="quiet" small title="Back to my words" onPress={() => { put({ words: before }); setBefore(null); }} testID="photo-mine" /> : null}
        </View>
      </View>
      <Part title="Or choose"><Chips options={WHAT} value={draft.what} onChange={one('what')} /></Part>
      {from ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, backgroundColor: C.sunk, borderRadius: R.md, padding: S.sm }}>
          <Shot url={draft.startUrl} style={{ width: 64, height: 64, borderRadius: R.sm }} />
          <View style={{ flex: 1 }}><Txt t="strong">{draft.change ? 'Starting from this picture' : 'Starting from your photo'}</Txt><Txt t="small" c="soft">Say above what should be different.</Txt></View>
          <IconBtn icon={Icons.X} label="Start without the photo" onPress={() => put({ start: '', startUrl: '', change: '' })} />
        </View>
      ) : null}
      <Part title="For"><Shapes value={draft.shape} onChange={(shape) => put({ shape })} /></Part>
      <View style={{ gap: S.lg }}>
        <Press still onPress={() => setMore(!more)} label={more ? 'Close the other choices' : 'More choices: style, background, season, quality, how many'} state={{ expanded: more }} testID="photo-more" style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, minHeight: 44 }}>
          <View style={{ flex: 1 }}><Txt t="strong">More choices</Txt>{!more ? <Txt t="small" c="goldText">{[nameOf(STYLE, draft.style), nameOf(BACKGROUND, draft.background), nameOf(SEASON, draft.season), nameOf(QUALITY, draft.quality), draft.many > 1 ? `${draft.many} pictures` : '1 picture'].filter(Boolean).join(', ')}</Txt> : null}</View>
          {more ? <Icons.ChevronUp size={20} color={C.faint} /> : <Icons.ChevronDown size={20} color={C.faint} />}
        </Press>
        {more ? <><Part title="Style"><Chips options={STYLE} value={draft.style} onChange={(style) => put({ style })} /></Part><Part title="Background"><Chips options={BACKGROUND} value={draft.background} onChange={one('background')} /></Part><Part title="Season or festival"><Chips options={SEASON} value={draft.season} onChange={one('season')} /></Part>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: S.md, justifyContent: 'space-between' }}>
        <Seg options={QUALITY} value={draft.quality} onChange={(quality) => put({ quality })} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.xs }}><Txt t="small" c="soft">Pictures</Txt><Stepper value={draft.many} min={1} max={4} label="pictures" onChange={(many) => put({ many })} /></View>
      </View></> : null}
      </View>
      <View style={{ gap: S.sm }}>
        {stop ? <Txt t="small" c="bad" accessibilityLiveRegion="polite" testID="photo-stop">{stop}</Txt> : null}
        <Btn kind="main" icon={Icons.WandSparkles} title={draft.many > 1 ? `Make ${draft.many} pictures` : 'Make the picture'} disabled={!d.on || !ready || busy || free < 1} busy={busy} onPress={go} testID="photo-make" />
        {d.on ? <Txt t="small" c={free < draft.many ? 'warn' : 'faint'} center>{free ? `About ${free} more free ${free === 1 ? 'picture' : 'pictures'} today in this quality` : draft.quality === 'fine' && d.left.quick ? 'None left today in the finest quality. Quick still works.' : 'Used up for today. New ones come at 5:45 AM.'}</Txt> : null}
      </View>
    </Section>
  );
}
