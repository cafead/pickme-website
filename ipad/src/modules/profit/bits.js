// What the pages of Profit share: addresses, words for money and amounts, and three small forms.
import React, { useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { S, useC } from '../../core/theme';
import { refresh } from '../../core/live';
import { addDays, adLabel, bsLabel, dayName, rs, today } from '../../core/format';
import { Chips, Field, Icons as I, Press, Txt } from '../../ui';

export const API = '/api/admin/profit';
export const reloadAll = () => refresh(`${API}/report`, `${API}/dishes`, `${API}/ingredients`, `${API}/costs`, `${API}/expenses`);
export const TWO = 880; // from this width: list at the left, the chosen thing at the right
// Each side scrolls by itself, so what is pressed far down in the list opens at the top beside it.
export function Beside({ left, right, at }) {
  const side = { contentContainerStyle: { gap: S.lg, paddingBottom: S.xxxl }, keyboardShouldPersistTaps: 'handled', automaticallyAdjustKeyboardInsets: true, showsVerticalScrollIndicator: false };
  return <View style={{ flex: 1, flexDirection: 'row', gap: S.lg, paddingTop: S.md }}><ScrollView style={{ flex: 1 }} {...side}>{left}</ScrollView><ScrollView key={at} style={{ flex: 1 }} {...side}>{right}</ScrollView></View>;
}

export const money = (n) => (Math.round(n) < 0 ? `-${rs(-n)}` : rs(n));
// Small sums with their paisa: one coffee costs Rs 54.40, not Rs 54.
export const small = (n) => (Math.abs(n) >= 1000 || Math.abs(n - Math.round(n)) < 0.005 ? money(n) : `${n < 0 ? '-' : ''}Rs ${Math.abs(n).toFixed(2)}`);
export const full = (d) => d.name + (d.label ? ` (${d.label})` : '');
export const since = (day) => (day === today() || day === addDays(today(), -1) || day === addDays(today(), 1) ? dayName(day).toLowerCase() : dayName(day));
export const percent = (x) => `${Math.round(x)}%`;
export const number = (t) => { const n = Number(String(t ?? '').replace(/,/g, '').trim()); return String(t ?? '').trim() && Number.isFinite(n) ? n : NaN; };
// The margin in one word, with its colour.
export function verdict(margin, target) {
  if (margin === null || margin === undefined) return ['No cost yet', 'plain'];
  if (margin < 0) return ['Loses money', 'bad'];
  if (margin >= target) return ['Good', 'ok'];
  return margin >= target - 15 ? ['Fair', 'warn'] : ['Low', 'bad'];
}

const UNIT = { kg: 'Kilo', g: 'Grams', litre: 'Litre', ml: 'ml', piece: 'Pieces', dozen: 'Dozen' };
const BASE = { kg: 'g', g: 'g', litre: 'ml', ml: 'ml', piece: 'piece', dozen: 'piece' };
const TIMES = { kg: 1000, g: 1, litre: 1000, ml: 1, piece: 1, dozen: 12 };
export const plainNumber = (n) => String(Math.round(n * 100) / 100);
export const amount = (q, unit) => (unit === 'piece' ? `${plainNumber(q)} ${q === 1 ? 'piece' : 'pieces'}` : q >= 1000 ? `${plainNumber(q / 1000)} ${unit === 'g' ? 'kg' : 'litre'}` : `${plainNumber(q)} ${unit}`);
export const priceText = (p) => (p ? `${small(p.price)} for ${p.amount === 1 ? (p.unit === 'piece' ? 'one' : `1 ${p.unit}`) : `${plainNumber(p.amount)} ${p.unit === 'piece' ? 'pieces' : p.unit}`}` : 'No price yet');
export const costOf = (p) => (p && p.price > 0 && p.amount > 0 ? p.price / (p.amount * TIMES[p.unit]) : null);
// The same sum as on the server (server/owner/profit-sums.js), for figures that follow her typing.
export const lineCost = (unitCost, qty, loss) => (unitCost === null || unitCost === undefined || !(qty > 0) ? null : (unitCost * qty) / (1 - Math.min(90, loss || 0) / 100));
export const unitWord = (u) => (u === 'piece' ? 'pieces' : u);

// While another day or month is fetched the last figures stay, a little lighter, instead of grey shapes. When it cannot be
// fetched they go, so that Monday's figures never stand under another day's name.
export function useKept(live) { const last = useRef(null); if (live.data) last.current = live.data; const stay = live.data || (live.error ? null : last.current); return { data: stay, old: !live.data && Boolean(stay) }; }

export const Label = ({ children }) => <Txt t="small" c="soft" style={{ fontWeight: '600' }}>{children}</Txt>;
export function Fact({ label, value, sub, tone, style }) {
  return <View accessible style={[{ flexGrow: 1, flexBasis: 110, gap: S.xxs }, style]}><Txt t="small" c="soft">{label}</Txt><Txt t="figure" c={tone || 'ink'}>{value}</Txt>{sub ? <Txt t="tiny" c="faint">{sub}</Txt> : null}</View>;
}

// A day: a few likely ones, or the calendar. extra: [['2026-12-16', '1 Poush']]
export function DayChoice({ label, value, onChange, extra = [], last }) {
  const C = useC();
  const [open, setOpen] = useState(false);
  const ready = [[today(), 'Today'], ...extra.filter(([d]) => d && d !== today())];
  const known = ready.some(([d]) => d === value);
  return (
    <View style={{ gap: S.sm }}>
      <Label>{label}</Label>
      <Chips value={open || !known ? 'pick' : value} onChange={(v) => { if (v === 'pick') setOpen(true); else { setOpen(false); onChange(v); } }} options={[...ready, ['pick', known ? 'Another day' : dayName(value)]]} />
      {open ? <DateTimePicker value={new Date(`${value}T12:00:00`)} mode="date" display="inline" maximumDate={new Date(`${last || addDays(today(), 366)}T12:00:00`)} accentColor={C.gold} themeVariant={C.dark ? 'dark' : 'light'} onChange={(e, d) => { if (d) onChange(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`); }} /> : null}
      <Txt t="small" c="faint">{adLabel(value)}, {bsLabel(value)}</Txt>
    </View>
  );
}

// "Rs 110 for 1 litre". `v` = { price, amount, unit } as typed; `base` keeps milk in litres once recipes count it in ml.
export function PriceForm({ v, onChange, base, error, autoFocus }) {
  const p = { price: number(v.price), amount: number(v.amount), unit: v.unit }; const one = costOf(p);
  const units = Object.keys(UNIT).filter((u) => !base || BASE[u] === base);
  return (
    <View style={{ gap: S.md }}>
      <View style={{ flexDirection: 'row', gap: S.md }}>
        <Field label="Price in rupees" value={v.price} onChangeText={(price) => onChange({ ...v, price })} keyboardType="decimal-pad" placeholder="110" autoFocus={autoFocus} style={{ flex: 1 }} testID="price" />
        <Field label="For how much" value={v.amount} onChangeText={(a) => onChange({ ...v, amount: a })} keyboardType="decimal-pad" placeholder="1" style={{ flex: 1 }} testID="price-amount" />
      </View>
      <Chips value={v.unit} onChange={(unit) => onChange({ ...v, unit })} options={units.map((u) => [u, UNIT[u]])} />
      {error ? <Txt t="small" c="bad" accessibilityLiveRegion="polite">{error}</Txt> : <Txt t="small" c="faint">{one ? `So ${BASE[v.unit] === 'piece' ? `one costs ${small(one)}` : `100 ${BASE[v.unit]} cost ${small(one * 100)}`}.` : 'For a packet or bottle, write what is inside: Rs 450 for 500 g.'}</Txt>}
    </View>
  );
}
export const priceError = (v) => (!(number(v.price) > 0) ? 'Write what it costs, in rupees.' : !(number(v.amount) > 0) ? 'Write how much you get for that price.' : '');
export const priceBody = (v) => ({ price: number(v.price), amount: number(v.amount), unit: v.unit });
// What a thing from the supplies list is probably bought in.
export const guessUnit = (u) => ({ litre: ['1', 'litre'], kg: ['1', 'kg'], packet: ['', 'g'], jar: ['', 'g'], bag: ['1', 'kg'], bottle: ['', 'ml'], can: ['', 'ml'], tray: ['30', 'piece'] }[u] || ['1', 'piece']);

// A line to choose more than one of.
export function Tick({ title, sub, on, onPress }) {
  const C = useC();
  return <Press still onPress={onPress} role="checkbox" label={title} state={{ checked: on }} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 56, paddingVertical: S.sm, borderBottomWidth: 1, borderBottomColor: C.line }}><View style={{ flex: 1 }}><Txt t="strong">{title}</Txt><Txt t="small" c="soft">{sub}</Txt></View>{on ? <I.CircleCheck size={24} color={C.goldText} /> : <I.Circle size={24} color={C.faint} />}</Press>;
}
