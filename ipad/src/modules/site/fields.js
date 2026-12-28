// Draws the boxes of a panel from its definition (f.js). Every kind of box is one line in KIND.
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { addDays, numOf } from '../../core/format';
import { S, R, useC } from '../../core/theme';
import { useContent } from '../../core/content';
import { act, Chips, Field, Section, Toggle, Txt } from '../../ui';
import { edit, editAll, saveNow } from './draft';
import { DateBox, RangeBox, TimeBox } from './Dates';
import Colour, { good } from './Colour';
import List from './List';
import Photo, { Named } from './Photo';
import Slide from './Slide';
import { blocksOf } from './f';
import { getAt, join, setAt } from './path';

const day = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '');
export const Seek = createContext(() => {}); // the pane scrolls to the box the search found

// Only a number that is allowed is kept; the box says what is wrong and keeps what she typed.
function Num({ f, value, put }) {
  const [t, setT] = useState(String(value ?? ''));
  const typed = useRef(value);
  useEffect(() => { if (value !== typed.current) { typed.current = value; setT(String(value ?? '')); } }, [value]);
  const min = f.min ?? 0; const max = f.max ?? 1000000;
  const n = numOf(t);
  const bad = t.trim() === '' ? (f.empty ? '' : 'Type a number.') : !Number.isFinite(n) ? 'Only numbers here.' : n < min || n > max ? `Between ${min} and ${max.toLocaleString('en-IN')}.` : !f.step && !Number.isInteger(n) ? 'A whole number, please.' : '';
  const type = (x) => {
    setT(x);
    const v = numOf(x);
    if (x.trim() === '') { if (f.empty) { typed.current = ''; put(''); } return; }
    if (Number.isFinite(v) && v >= min && v <= max && (f.step || Number.isInteger(v))) { typed.current = v; put(v); }
  };
  return <Field label={f.l} hint={f.say ? f.say(value) : f.hint} error={bad} value={t} onChangeText={type} keyboardType={min < 0 ? 'numbers-and-punctuation' : 'decimal-pad'} maxLength={12} selectTextOnFocus right={f.unit ? <Txt t="small" c="faint" style={{ position: 'absolute', right: S.md, pointerEvents: 'none' }}>{f.unit}</Txt> : null} />;
}
const words = (f, value, c) => (f.say ? f.say(value || '', c) : f.hint);
const KIND = {
  text: ({ f, value, put, c, item }) => <Field label={f.l} hint={words(f, value, c)} placeholder={typeof f.ph === 'function' ? f.ph(item, c) : f.ph} value={String(value ?? '')} onChangeText={put} {...f.input} />,
  area: ({ f, value, put, c, item }) => <Field label={f.l} hint={words(f, value, c)} placeholder={typeof f.ph === 'function' ? f.ph(item, c) : f.ph} value={String(value ?? '')} onChangeText={put} multiline numberOfLines={f.rows} />,
  lines: ({ f, value, put }) => { const l = String(value || '').split('\n'); const n = l.filter((x) => x.trim()).length; return <Field label={f.l} hint={`${n ? `${n} ${n === 1 ? 'line' : 'lines'}. ` : ''}Press return for a new one.${f.hint ? ` ${f.hint}` : ''}`} value={String(value ?? '')} onChangeText={put} multiline numberOfLines={Math.max(3, l.length)} />; },
  link: ({ f, value, put }) => { const v = String(value || ''); return <Field label={f.l} hint={f.hint} error={v && !/^(https?:\/\/|\/|#|mailto:|tel:)/i.test(v) ? 'A link starts with https://' : ''} value={v} onChangeText={(x) => put(x.trim())} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="https://" multiline={f.long} />; },
  num: Num,
  slide: ({ f, value, put }) => { const v = Number(value ?? f.normal ?? f.min); const say = f.say || ((x) => `${x}${f.unit ? ` ${f.unit}` : ''}`); return <Named name={f.l} value={say(v)}><Slide label={f.l} value={v} min={f.min} max={f.max} step={f.step || 1} say={say} onChange={put} />{f.hint ? <Txt t="small" c="faint">{f.hint}</Txt> : null}</Named>; },
  yes: ({ f, value, put, c, last }) => f.now ? <Quick f={f} value={value} c={c} last={last} /> : <Toggle title={f.l} note={f.hint} value={value === undefined ? f.def !== false : Boolean(value)} onChange={put} last={last} />,
  part: ({ f, c, last }) => { const s = getAt(c, `sections.@${f.id}`); return s ? <Toggle title={f.l} note={f.hint} value={s.show !== false} onChange={(v) => edit(`sections.@${f.id}.show`, v)} last={last} /> : null; },
  pick: ({ f, value, put, c, item }) => <Choice f={f}><Chips options={typeof f.options === 'function' ? f.options(c, item) : f.options} value={value ?? f.normal} onChange={put} /></Choice>,
  ticks: ({ f, value, put, c }) => <Choice f={f}><Chips many options={typeof f.options === 'function' ? f.options(c) : f.options} value={Array.isArray(value) ? value : []} onChange={put} /></Choice>,
  color: ({ f, value, put, c }) => <Colour label={f.l} hint={f.hint} value={value} onChange={put} on={f.on && getAt(c, f.on)} swatches={[...new Set(Object.values(c.theme || {}).filter(good).map((x) => x.toUpperCase()))]} />,
  photo: ({ f, value, put, c }) => <Photo label={f.l} hint={f.hint} value={value || ''} onChange={put} crops={c.crops} ratio={f.ratio} keep={f.keep} max={f.max} arch={f.arch} />,
  time: ({ f, value, put }) => <TimeBox label={f.l} hint={f.hint} value={value} onChange={put} clear={f.clear} testID={`time-${f.k}`} />,
  date: ({ f, value, put }) => <DateBox label={f.l} hint={f.hint} value={value} onChange={put} clear={f.clear} empty={f.ph} testID={`date-${f.k}`} />,
  range: ({ f, path, value, c, at }) => <RangeBox from={value} to={getAt(c, join(at, f.to))} hint={f.hint} testID={`range-${f.k}`} onChange={(a, b) => editAll((x) => setAt(setAt(x, path, a), join(at, f.to), b))} />,
  span: ({ f, path, value, c, at }) => { const n = Math.max(1, Number(getAt(c, join(at, f.days))) || 1); return <RangeBox from={value} to={day(value) ? addDays(value, n - 1) : ''} hint={f.hint} testID={`range-${f.k}`} onChange={(a, b) => editAll((x) => setAt(setAt(x, path, a), join(at, f.days), Math.round((Date.parse(b) - Date.parse(a)) / 864e5) + 1))} />; },
  list: ({ f, path, c, open }) => <View style={{ gap: S.sm }}>{f.l ? <Txt t="small" c="soft" style={{ fontWeight: '600' }}>{f.l}</Txt> : null}{f.hint ? <Txt t="small" c="faint">{f.hint}</Txt> : null}<List f={f} path={path} c={c} open={open} /></View>,
  own: ({ f, ...rest }) => <f.Piece f={f} {...rest} />,
};
// `now` = { change(content, on), said(on) }: saved the moment it is pressed, as the same switch under Quick switches (Start.js).
// Shows her choice while it is being sent, and goes back when it did not arrive.
export function Quick({ title, note, value, change, said, last, f, c }) {
  const web = useContent(60);
  const [now, setNow] = useState(null);
  if (f) { title = f.l; note = (f.now.note && f.now.note(c, web.data || {})) || f.hint; note = [note, 'Saved at once'].filter(Boolean).join('. '); value = f.now.value ? f.now.value(c) : value === undefined ? f.def !== false : Boolean(value); ({ change, said } = f.now); }
  const flip = async (on) => { setNow(on); const [name, words] = said(on); await act(() => saveNow((c) => change(c, on), `iPad: ${name}`), words); setNow(null); };
  return <Toggle title={title} note={note} value={now === null ? value : now} disabled={now !== null} onChange={flip} last={last} />;
}
const Choice = ({ f, children }) => <View style={{ gap: S.sm }}><Txt t="small" c="soft" style={{ fontWeight: '600' }}>{f.l}</Txt>{children}{f.hint ? <Txt t="small" c="faint">{f.hint}</Txt> : null}</View>;

function Spot({ f, at, c, item, open, focus, last }) {
  const C = useC();
  const seek = useContext(Seek);
  const ref = useRef(null);
  const Kind = KIND[f.type];
  const path = join(at, f.k);
  const found = Boolean(focus) && focus === (f.k || f.l || f.id);
  useEffect(() => { if (found) { const t = setTimeout(() => seek(ref.current), 350); return () => clearTimeout(t); } return undefined; }, [found]);
  return (
    <View ref={ref} collapsable={false} style={[f.half ? { flexGrow: 1, flexBasis: 220 } : { width: '100%' }, found && { backgroundColor: C.goldSoft, borderRadius: R.md, margin: -S.sm, padding: S.sm }]}>
      <Kind f={f} path={path} at={at} c={c} item={item} open={open} last={last} value={f.k ? getAt(c, path) : undefined} put={(v) => edit(path, v)} />
    </View>
  );
}
const switchy = (f) => f.type === 'yes' || f.type === 'part';
export const visible = (f, c, item) => !f.when || f.when(item, c);
export default function Fields({ def, at = '', c, open, focus }) {
  const item = at ? getAt(c, at) : c;
  return blocksOf(def).map((b, i) => {
    const seen = b.fields.filter((f) => visible(f, c, item));
    if (!seen.length) return null;
    // Switches that follow each other stand close, as in iPad Settings.
    const rows = seen.reduce((l, f) => { const near = l[l.length - 1]; if (switchy(f) && near && switchy(near[0])) near.push(f); else l.push([f]); return l; }, []);
    const spot = (f, last) => <Spot key={`${f.k}${f.l}${f.id || ''}`} f={f} at={at} c={c} item={item} open={open} focus={focus} last={last} />;
    return (
      <Section key={b.title || i} title={b.title} note={b.note}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: S.lg, rowGap: S.lg }}>
          {rows.map((r) => (switchy(r[0]) ? <View key={`${r[0].k}${r[0].l}`} style={{ width: '100%' }}>{r.map((f, n) => spot(f, n === r.length - 1))}</View> : spot(r[0])))}
        </View>
      </Section>
    );
  });
}
