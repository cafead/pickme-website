// Sending or printing the shopping list: choose the things and how much, then WhatsApp, another app, paper or the team chat.
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { post } from '../../core/api';
import { useAside } from '../../core/layer';
import { refresh } from '../../core/live';
import { adLabel, bsLabel, plural, today, weekday } from '../../core/format';
import { printHtml, shareText, whatsapp } from '../../core/out';
import { act, Btn, Field, Grid, Line, Press, Sheet, Txt, Icons as I } from '../../ui';
import { useC } from '../../core/theme';
import { amount, mark } from './data';

const much = (r) => (r.item && r.item.buy ? amount(r.item.buy, r.item.unit) : '');
const dayLine = () => `${weekday(today())}, ${adLabel(today())} (${bsLabel(today())})`;
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const byPlace = (rows) => { const m = new Map(); rows.forEach((r) => { const k = r.where || ''; m.set(k, [...(m.get(k) || []), r]); }); return [...m.entries()].sort((a, b) => (!a[0]) - (!b[0]) || (a[0] < b[0] ? -1 : 1)); };
const words = (r, how) => [r.name, how[r.key] ? `: ${how[r.key]}` : '', r.need && r.need.note ? ` (${r.need.note})` : ''].join('');
export function listText(rows, how) {
  const parts = byPlace(rows);
  return [`Pick Me Cafe, shopping list\n${dayLine()}`, ...parts.map(([place, list]) => `${parts.length > 1 || place ? `${place || 'Anywhere'}\n` : ''}${list.map((r) => `- ${words(r, how)}`).join('\n')}`)].join('\n\n');
}
export function listHtml(rows, how) {
  return `<!doctype html><html><head><meta charset="utf-8"><title>Shopping list</title><style>@page{margin:16mm}body{font:15px/1.45 -apple-system,Helvetica,Arial,sans-serif;color:#211A13;margin:0}h1{font:600 30px Georgia,serif;margin:0}p{margin:2px 0 18px;color:#5E5448}h2{font-size:15px;margin:20px 0 4px;color:#80590F}table{width:100%;border-collapse:collapse}td{padding:9px 6px;border-bottom:1px solid #EAE4D8;vertical-align:top}td:first-child{width:22px}i{display:inline-block;width:15px;height:15px;border:1.5px solid #211A13;border-radius:3px;margin-top:2px}td:last-child{text-align:right;white-space:nowrap}small{color:#5E5448;display:block}</style></head><body><h1>Shopping list</h1><p>Pick Me Cafe. ${esc(dayLine())}. ${esc(plural(rows.length, 'thing'))}.</p>${byPlace(rows).map(([place, list], k, a) => `${place || a.length > 1 ? `<h2>${esc(place || 'Anywhere')}</h2>` : ''}<table>${list.map((r) => `<tr><td><i></i></td><td>${esc(r.name)}${r.need && r.need.note ? `<small>${esc(r.need.note)}</small>` : ''}</td><td>${esc(how[r.key] || '')}</td></tr>`).join('')}</table>`).join('')}</body></html>`;
}

export function SendList({ open, rows, onClose }) {
  const C = useC();
  const [off, setOff] = useState([]); const [how, setHow] = useState({}); const [sent, setSent] = useState(false); const [away, aside] = useAside(); const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setOff([]); setSent(false); setBusy(false); setHow(Object.fromEntries(rows.map((r) => [r.key, much(r)]))); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const list = rows.filter((r) => !off.includes(r.key));
  const go = (run, ok) => async () => { if (await act(run, ok)) setSent(true); };
  const text = () => listText(list, how);
  const ordered = async () => { setBusy(true); for (const r of list) if (!await mark(r, 'ordered')) break; setBusy(false); onClose(); };
  const none = !list.length;
  return (
    <Sheet open={open && !away} onClose={onClose} title="Send the shopping list">
      <View>
        {rows.map((r, k) => { const on = !off.includes(r.key); return (
          <View key={r.key} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 56, borderBottomWidth: k === rows.length - 1 ? 0 : 1, borderBottomColor: C.line }}>
            <Press still role="checkbox" state={{ checked: on }} label={r.name} onPress={() => setOff(on ? [...off, r.key] : off.filter((x) => x !== r.key))} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 48 }}>{on ? <I.CircleCheck size={22} color={C.gold} /> : <I.Circle size={22} color={C.faint} />}<View style={{ flex: 1 }}><Txt t="strong" c={on ? 'ink' : 'faint'} numberOfLines={2}>{r.name}</Txt>{r.where || (r.need && r.need.note) ? <Txt t="small" c="faint" numberOfLines={1}>{[r.where, r.need && r.need.note].filter(Boolean).join(', ')}</Txt> : null}</View></Press>
            <Field accessibilityLabel={`How much ${r.name}`} value={how[r.key] || ''} onChangeText={(t) => setHow((o) => ({ ...o, [r.key]: t }))} placeholder="How much" maxLength={30} editable={on} style={{ width: 140 }} />
          </View>); })}
      </View>
      <Line />
      <Grid min={200} gap={S.sm}>
        <Btn kind="main" icon={I.MessageCircle} title="WhatsApp" disabled={none} onPress={go(() => whatsapp('', text()))} testID="send-whatsapp" />
        <Btn icon={I.Share} title="Another app" disabled={none} onPress={go(() => shareText(text()))} testID="send-share" />
        <Btn icon={I.Printer} title="Print it" disabled={none} onPress={go(() => aside(() => printHtml(listHtml(list, how))))} testID="send-print" />
        <Btn icon={I.Users} title="Send to the team chat" disabled={none} onPress={go(async () => { await post('/api/team/chat', { text: text() }); refresh('/api/team/chat'); }, 'Sent to everyone in the team chat')} testID="send-team" />
      </Grid>
      {sent && list.length ? <View style={{ gap: S.sm }}><Txt t="small" c="soft">When it has gone out, mark what is on it, so nobody orders it twice.</Txt><Btn icon={I.Check} title={`Mark ${plural(list.length, 'thing')} as ordered`} onPress={ordered} busy={busy} style={{ alignSelf: 'flex-start' }} testID="mark-all" /></View> : null}
    </Sheet>
  );
}
