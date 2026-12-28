// One letter: her words at the left, the finished A4 page at the right. A touch on the paper goes to that text box; the
// signature and the stamp can be pulled to their place. It saves by itself.
import React, { useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import BoldIcon from 'lucide-react-native/icons/bold';
import ItalicIcon from 'lucide-react-native/icons/italic';
import UnderlineIcon from 'lucide-react-native/icons/underline';
import ListIcon from 'lucide-react-native/icons/list';
import { S, useC } from '../../../core/theme';
import { refresh, useLive } from '../../../core/live';
import { act, Btn, Card, Empty, Field, IconBtn, Load, Pill, Press, Screen, Seg, Toggle, Txt, Icons as I } from '../../../ui';
import { Bench } from '../page/Bench';
import { Nudge } from '../page/controls';
import { Preview } from '../page/Preview';
import { printPaper, sharePaper } from '../page/print';
import { FIRST, LIST, markWords, placeOf, placeText, toHtml, toText, todayLine } from './model';
import { useLetterPage } from './letterHtml';
import { useLetter } from './useLetter';
import { AddScan, againLetter, copyLetter, deleteLetter, heldBack } from './Actions';
import { Marks } from './Marks';
import { titleOf } from './Letters';
import Scan from './Scan';

const web = Platform.OS === 'web'; // a browser's text box does not grow by itself, the iPad's does
const rows = (t, least) => (web ? { numberOfLines: Math.max(least, t.split('\n').reduce((n, x) => n + 1 + Math.floor(x.length / 44), 1)) } : {});
const LINES = new Set(['to', 'text', 'close', 'details', 'lhContact']);
const START = new Set(['to', 'subject', 'text']); // the first words of a new letter are chosen at a touch, so typing replaces them
const ENDING = [['close', 'Closing words'], ['sigLabel', 'Under the signature'], ['details', 'Name and job'], ['stampLabel', 'Under the stamp']];
const HEAD = [['lhName', 'Name of the cafe'], ['lhTag', 'Line under the name'], ['lhContact', 'Address and numbers'], ['refLabel', 'Word before the number'], ['dateLabel', 'Word before the date'], ['subjectLabel', 'Word before the subject'], ['foot', 'Line at the bottom of the page']];
const SAYS = { saved: 'Saved', waiting: 'Saving', offline: 'No internet. Your words are kept on this iPad and saved later.', fault: 'Not saved yet. The iPad tries again by itself.', gone: 'This letter was deleted. Your words are kept on this iPad.' };

// The page for any letter: a scan has no words to write, only its details.
export default function Letter({ params, back, push }) {
  const list = useLive(LIST(), 60);
  const { live, l, ...rest } = useLetter(params.id, {
    again: (words) => act(() => againLetter(words), 'A new letter with your words'),
    leave: (made) => { refresh(LIST()); back(); if (made) push('letter', { id: made.id }); },
  });
  const known = l || live.data;
  if (known && known.kind === 'scan') return <Scan l={known} live={live} back={back} push={push} list={list.data} />;
  const assets = list.data ? list.data.assets : null;
  if (!l) return <Screen title="Letter" back={back} live={live}><Load of={live.data ? { data: null } : live} rows={8}>{() => null}</Load></Screen>;
  return <Editor l={l} live={live} assets={assets} back={back} push={push} {...rest} />;
}

function Editor({ l, live, assets, back, push, state, round, setPart, setOpt, save, drop }) {
  const C = useC();
  const page = useLetterPage(l, assets);
  const o = l.opts; const d = { ...FIRST, ...l.doc };
  const [words, setWords] = useState({}); // what is in the boxes, so her marks and spaces stay as she types them
  const [open, setOpen] = useState({});
  const [sheet, setSheet] = useState('');
  const [fit, setFit] = useState(null);
  const [pick, setPick] = useState('');
  const boxes = useRef({}); const sel = useRef({ start: 0, end: 0 }); const jump = useRef('');
  useEffect(() => { setWords({}); }, [round]);
  const show = (k) => (words[k] !== undefined ? words[k] : toText(d[k]));
  const type = (k, v) => { setWords((w) => ({ ...w, [k]: v })); setPart(k, toHtml(k, v)); };
  const mark = (m) => { const t = show('text'); type('text', m === '-' ? asPoints(t, sel.current) : markWords(t, sel.current, m)); };
  const go = (k) => {
    setPick(k);
    const part = ENDING.some((x) => x[0] === k) ? 'end' : HEAD.some((x) => x[0] === k) ? 'head' : '';
    if (part && !open[part]) { jump.current = k; setOpen((x) => ({ ...x, [part]: true })); } else if (boxes.current[k]) boxes.current[k].focus();
  };
  useEffect(() => { const k = jump.current; jump.current = ''; if (k && boxes.current[k]) boxes.current[k].focus(); }, [open]);
  const box = (k, label, more = {}) => <Field key={k} ref={(r) => { boxes.current[k] = r; }} label={label} value={show(k)} onChangeText={(v) => type(k, v)} onFocus={() => setPick(k)} multiline={LINES.has(k)} box={{ overflow: 'hidden' }} selectTextOnFocus={START.has(k) && show(k) === toText(FIRST[k])} {...(LINES.has(k) ? rows(show(k), k === 'text' ? 12 : 3) : {})} testID={`part-${k}`} {...more} />;
  const place = (k, next) => setPart(k, placeText({ ...placeOf(l.doc, k), ...next }));
  const moved = (k, x, y) => { const p = placeOf(l.doc, k); place(k, { x: p.x + x, y: p.y + y }); };
  const fold = (id, title, note, body) => (
    <Card>
      <Press still onPress={() => setOpen((x) => ({ ...x, [id]: !x[id] }))} label={title} state={{ expanded: Boolean(open[id]) }} testID={`fold-${id}`} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: S.sm }}>
        <View style={{ flex: 1 }}><Txt t="head" accessibilityRole="header">{title}</Txt>{note ? <Txt t="small" c="faint">{note}</Txt> : null}</View>{open[id] ? <I.ChevronUp size={18} color={C.faint} /> : <I.ChevronDown size={18} color={C.faint} />}
      </Press>
      {open[id] ? <View style={{ gap: S.md, marginTop: S.md }}>{body}</View> : null}
    </Card>);
  const mover = (k, name) => {
    const p = placeOf(l.doc, k); const usual = !p.x && !p.y && p.size === 100;
    return (
      <View key={k}>
        <Txt t="strong">{name}</Txt>
        <Nudge label="To the right" value={p.x} unit="mm" step={1} min={-150} max={150} digits={1} onChange={(x) => place(k, { x })} />
        <Nudge label="Down" value={p.y} unit="mm" step={1} min={-250} max={80} digits={1} onChange={(y) => place(k, { y })} />
        <Nudge label="Size" value={p.size} unit="%" step={5} min={30} max={250} digits={0} onChange={(size) => place(k, { size })} last />
        {usual ? null : <Btn kind="quiet" small title="Back to its usual place" label={`${name}: back to its usual place`} onPress={() => setPart(k, '0,0,100')} style={{ alignSelf: 'flex-start' }} testID={`usual-${k}`} />}
      </View>);
  };
  const out = (run) => act(async () => { save(); if (await heldBack(l, fit)) return; await run(page.html(), page.name); });
  const none = assets && ((o.sig && !assets.signature) || (o.stamp && !assets.stamp && !assets.stampScan));
  const actions = <><IconBtn icon={I.Share} label="Share as a PDF" disabled={!page.ready} onPress={() => out(sharePaper)} testID="letter-share" /><Btn kind="main" icon={I.Printer} title="Print" disabled={!page.ready} onPress={() => out(printPaper)} testID="letter-print" /></>;
  return (
    <Screen title={titleOf(l)} note={SAYS[state]} back={() => { save(); back(); }} live={live} scroll={false} wide actions={actions} testID={`letter-${state}`}>
      <Bench editName="Write" wide={0.54}
        paper={page.error ? <Empty icon={I.FileText} title="The page cannot be shown now" text={page.error} action="Try again" onAction={page.again} /> : <Preview parts={page.parts} body={page.body} pick={pick} onTap={go} onMoved={moved} onFit={setFit} style={{ flex: 1 }} />}
        under={<View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: S.sm }}>{!fit ? null : fit.over ? <Pill tone="bad" text="Too long for one page. Shorten it." /> : fit.size < 12 ? <Pill tone="warn" text={`Text made smaller (${fit.size} instead of 12) to stay on one page`} /> : <Pill tone="ok" text="One A4 page" />}{state === 'offline' || state === 'fault' ? <Txt t="small" c="warn" style={{ flex: 1, minWidth: 180 }}>{SAYS[state]}</Txt> : null}</View>}>
        <Card style={{ gap: S.md }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.md }}>
            {box('ref', 'Number', { style: { flexGrow: 1, flexBasis: 110 }, autoCorrect: false })}
            {box('date', 'Date', { style: { flexGrow: 3, flexBasis: 275 }, right: show('date') === todayLine() ? null : <Btn kind="quiet" small title="Today" label="Put today's date" onPress={() => type('date', todayLine())} /> })}
          </View>
          {box('to', 'To')}
          {box('subject', 'Subject')}
          <View style={{ gap: S.xs }}>
            {box('text', 'The letter', { onSelectionChange: (e) => { sel.current = e.nativeEvent.selection; }, scrollEnabled: false })}
            <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}><IconBtn icon={BoldIcon} label="Bold" onPress={() => mark('*')} testID="mark-bold" /><IconBtn icon={ItalicIcon} label="Slanted" onPress={() => mark('_')} /><IconBtn icon={UnderlineIcon} label="Underlined" onPress={() => mark('~')} /><IconBtn icon={ListIcon} label="Points" onPress={() => mark('-')} /><Txt t="small" c="faint" style={{ flex: 1, minWidth: 160 }}>Choose words, then a button. An empty line starts a new paragraph.</Txt></View>
          </View>
        </Card>
        <Card>
          <Txt t="head" accessibilityRole="header">Signature and stamp</Txt>
          <Toggle title="Signature" value={o.sig} onChange={(v) => setOpt('sig', v)} />
          <Toggle title="Stamp" value={o.stamp} onChange={(v) => setOpt('stamp', v)} last />
          <View style={{ gap: S.sm }}>
            {o.stamp ? <Seg options={[['vector', 'Drawn stamp'], ['scan', 'Real stamp']]} value={o.stampKind} onChange={(v) => setOpt('stampKind', v)} /> : null}
            {o.sig || o.stamp ? <Seg options={[['blue', 'Blue ink'], ['black', 'Black ink']]} value={o.ink} onChange={(v) => setOpt('ink', v)} /> : null}
            {none ? <Txt t="small" c="warn">A picture is missing. Add it once, then every letter can use it.</Txt> : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}><Btn small title={none ? 'Add the pictures' : 'Change the pictures'} onPress={() => setSheet('marks')} />{o.sig || o.stamp ? <Btn small icon={I.Move} title={open.place ? 'Hide place and size' : 'Place and size'} onPress={() => setOpen((x) => ({ ...x, place: !x.place }))} testID="place" /> : null}</View>
            {open.place ? <View style={{ gap: S.md }}><Txt t="small" c="soft">Pull them on the paper with a finger, or set them here.</Txt>{o.sig ? mover('sigPos', 'Signature') : null}{o.stamp ? mover('stampPos', 'Stamp') : null}</View> : null}
          </View>
        </Card>
        {fold('end', 'Ending', 'Closing words, name and job', ENDING.map(([k, t]) => box(k, t)))}
        {fold('head', 'Letterhead', 'New letters carry on with it', HEAD.map(([k, t]) => box(k, t)))}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
          <Btn icon={I.Copy} title="Make a copy" onPress={() => act(async () => { await save(); const c = await copyLetter(l); if (c) push('letter', { id: c.id }); })} testID="copy" />
          <Btn icon={I.ScanLine} title="Add the signed copy" onPress={() => setSheet('scan')} />
          <Btn kind="bad" icon={I.Trash2} title="Delete" label="Delete this letter" onPress={() => act(async () => { if (await deleteLetter(l)) { drop(); back(); } })} testID="delete" />
        </View>
      </Bench>
      <Marks open={sheet === 'marks'} onClose={() => setSheet('')} assets={assets || {}} />
      <AddScan open={sheet === 'scan'} letter={l} onClose={() => setSheet('')} onDone={(x) => push('letter', { id: x.id })} />
    </Screen>
  );
}
// Turns the chosen lines into points, or back into plain lines.
function asPoints(t, { start, end }) {
  const a = t.lastIndexOf('\n', start - 1) + 1; let b = t.indexOf('\n', end); if (b < 0) b = t.length;
  const lines = t.slice(a, b).split('\n'); const all = lines.every((x) => !x.trim() || /^\s*- /.test(x));
  return t.slice(0, a) + lines.map((x) => (!x.trim() ? x : all ? x.replace(/^\s*- /, '') : /^\s*- /.test(x) ? x : `- ${x}`)).join('\n') + t.slice(b);
}
