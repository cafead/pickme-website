// Making the finished file. What it can be made as depends on the design; iPadOS's own window then saves or sends it.
import React, { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { S, useC } from '../../core/theme';
import { done, wrong } from '../../core/haptic';
import { refresh } from '../../core/live';
import { Btn, Card, Chips, Row, Section, Sheet, Txt, act, toast, Icons as I } from '../../ui';
import { LIB, hand } from './files';
import { call, put, tap, useLink } from './link';

const PICTURE = [['png', 'PNG picture', 'The sharpest. Best for Instagram and Facebook.', I.Image], ['jpg', 'JPG picture', 'A smaller file. Good for WhatsApp.', I.Image], ['png2', 'Large PNG', 'Twice the size, for a printer or a big screen.', I.Image], ['pdf', 'PDF', 'For printing. Links and QR codes can be tapped in it.', I.FileText], ['json', 'Design file', 'To open and change in the studio, here or on the website.', I.Folder]];
const REEL = [['mp4-1080', 'Video, 1080p', 'The right size for Instagram, TikTok and Facebook.', I.Video], ['mp4-4k', 'Video, 4K', 'Four times the detail. It takes much longer.', I.Video], ['jpg', 'Cover picture', 'The picture at the play line, as a JPG.', I.Image], ['json', 'Design file', 'To open and change in the studio, here or on the website.', I.Folder]];

function Making({ now, title }) {
  const C = useC();
  return (
    <View style={{ gap: S.lg, alignItems: 'center', paddingVertical: S.xxxl }}>
      <Txt t="figure">{Math.round((now ? now.p : 0) * 100)}%</Txt>
      <View style={{ width: '80%', height: 8, borderRadius: 4, backgroundColor: C.line }}><View style={{ height: 8, borderRadius: 4, backgroundColor: C.gold, width: `${Math.round((now ? now.p : 0) * 100)}%` }} /></View>
      <Txt c="soft" center accessibilityLiveRegion="polite">{(now && now.text) || 'Starting'}</Txt>
      {/video/i.test(title) ? <><Txt t="small" c="faint" center>Keep this page open until it is done.</Txt><Btn title="Stop" onPress={() => { tap('stopMaking'); }} /></> : null}
    </View>
  );
}
export function ShareOut({ open, onClose, state, sizes }) {
  const C = useC();
  const now = useLink('making');
  const [busy, setBusy] = useState('');
  const [made, setMade] = useState(null);
  const [warn, setWarn] = useState([]);
  const [others, setOthers] = useState([]);
  useEffect(() => { if (open) { setMade(null); setOthers([]); call('check').then(setWarn).catch(() => setWarn([])); } }, [open]);
  const fit = () => act(async () => setWarn(await call('fitWords')), 'The words are smaller now. Undo brings them back.');
  const run = async (kind, title) => {
    setBusy(title); put('making', null);
    if (Platform.OS !== 'web') activateKeepAwakeAsync('studio').catch(() => {});
    try {
      const r = await call('make', kind);
      setMade({ ...r, title }); done();
      setBusy('');
      await hand(r.name);
    } catch (e) { setBusy(''); if (/stopped|abort/i.test(e.message)) toast('Stopped. No file was made.'); else { wrong(); toast(e.message, 'bad'); } } finally { deactivateKeepAwake('studio').catch(() => {}); }
  };
  const more = async () => { setBusy('sizes'); try { const n = await call('sizes', others); if (n) { toast(n === 1 ? 'One more size is in My designs.' : `${n} more sizes are in My designs.`); setOthers([]); refresh(LIB); } } catch (e) { toast(e.message, 'bad'); } setBusy(''); };
  const list = state.reel ? REEL : PICTURE;
  return (
    <Sheet open={open} onClose={() => { if (busy) { tap('stopMaking'); return; } onClose(); }} title="Save or share">
      {busy ? <Making now={now} title={busy} /> : (
        <>
          {made ? <Card style={{ gap: S.sm }}><Txt t="strong">{made.title} is ready</Txt><Txt t="small" c="soft">{made.name}, {made.size < 1e6 ? `${Math.max(1, Math.round(made.size / 1e3))} KB` : `${(made.size / 1e6).toFixed(1)} MB`}{made.webm ? '. This device made a WebM video; Instagram needs an MP4.' : ''}</Txt><Btn icon={I.Share} title="Open the share window again" onPress={() => hand(made.name).catch((e) => toast(e.message, 'bad'))} /></Card> : null}
          {warn.length ? <Section title="Before you share">{warn.map(({ text, fix }) => (
            <View key={text} style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>{fix ? <I.TriangleAlert size={18} color={C.warn} /> : <I.Info size={18} color={C.goldText} />}<Txt t="small" c={fix ? 'warn' : 'soft'} style={{ flex: 1 }}>{text}</Txt>{fix ? <Btn small title="Make the words fit" onPress={fit} testID="fit-words" /> : null}</View>))}</Section> : null}
          <Card pad={S.md}>{list.map(([kind, title, sub, Icon], i) => <Row key={kind} icon={Icon} title={title} sub={sub} onPress={() => run(kind, title)} last={i === list.length - 1} testID={`make-${kind}`} />)}</Card>
          <Txt t="small" c="faint">In the window that opens, choose Save {state.reel ? 'Video' : 'Image'} to put it in the iPad&apos;s Photos, or send it with Instagram, WhatsApp, Mail or AirDrop.</Txt>
          {!state.reel && sizes ? <Section title="Other sizes" note="Copies of this design in other shapes, saved in My designs."><Chips many options={sizes.filter((z) => z.w !== state.w || z.h !== state.h).map((z) => [z.id, z.name])} value={others} onChange={setOthers} /><Btn title={others.length > 1 ? `Make ${others.length} sizes` : 'Make this size'} disabled={!others.length} onPress={more} /></Section> : null}
        </>
      )}
    </Sheet>
  );
}
