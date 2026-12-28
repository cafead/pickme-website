// Claude's answer as real text: **bold**, headings, lists and small tables. Nothing else is needed, and nothing is a web page.
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { S, R, useC } from '../../core/theme';
import { Txt } from '../../ui';

const FIGURE = /^\s*(Rs\.?\s*)?[-+]?[\d,.]+\s*%?\s*$/i;
const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((x) => x.trim());

export function blocksOf(text) {
  const out = [];
  const lines = String(text || '').replace(/```\w*\n?/g, '').split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const l = lines[i]; let m;
    if (!l.trim() || /^\s*([-*_])\1{2,}\s*$/.test(l)) out.push(null); // an empty line ends a paragraph
    else if ((m = l.match(/^\s*#{1,6}\s+(.*)/))) out.push({ k: 'head', text: m[1] });
    else if (/^\s*\|.*\|\s*$/.test(l) && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1] || '')) {
      const rows = []; const head = cells(l); i += 2;
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) { rows.push(cells(lines[i])); i += 1; }
      i -= 1; out.push({ k: 'table', head, rows });
    } else if ((m = l.match(/^(\s*)(?:[-*•]|(\d{1,2})[.)])\s+(.*)/))) out.push({ k: 'item', deep: m[1].length > 1, n: m[2], text: m[3] });
    else { const p = out[out.length - 1]; if (p && p.k === 'text') p.text += `\n${l.trim()}`; else out.push({ k: 'text', text: l.trim() }); }
  }
  return out.filter(Boolean);
}
// **bold** and the marks that are only noise when shown.
export const plain = (t) => String(t || '').replace(/```\w*\n?/g, '').replace(/\*\*(.+?)\*\*/g, '$1').replace(/^\s*#{1,6}\s+/gm, '').replace(/`([^`]+)`/g, '$1');
function Inline({ text }) {
  return text.replace(/`([^`]+)`/g, '$1').split(/(\*\*.+?\*\*)/g).map((p, i) => (/^\*\*.+\*\*$/.test(p) ? <Text key={i} style={{ fontWeight: '700' }}>{p.slice(2, -2)}</Text> : p.replace(/(^|\s)\*(\S[^*]*)\*(?=\W|$)/g, '$1$2')));
}

function Table({ head, rows }) {
  const C = useC();
  const right = head.map((h, i) => rows.length > 0 && rows.every((r) => !r[i] || FIGURE.test(r[i])));
  const wide = head.map((h, i) => (right[i] ? 1 : 1.7));
  const row = (r, k, top) => (
    <View key={k} style={[{ flexDirection: 'row', gap: S.md, paddingHorizontal: S.md, paddingVertical: S.sm }, top ? { backgroundColor: C.sunk } : { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line }]}>
      {head.map((h, i) => <View key={i} style={{ flex: wide[i], minWidth: 0 }}><Txt t="small" selectable={!top} c={top ? 'soft' : 'ink'} style={[{ textAlign: right[i] ? 'right' : 'left', fontVariant: ['tabular-nums'] }, top && { fontWeight: '600' }]}><Inline text={r[i] || ''} /></Txt></View>)}
    </View>
  );
  return <View style={{ borderRadius: R.md, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, overflow: 'hidden' }}>{head.some(Boolean) ? row(head, 'head', true) : null}{rows.map((r, i) => row(r, i))}</View>;
}

export default function Words({ text }) {
  const C = useC();
  return (
    <View style={{ gap: S.md }}>
      {blocksOf(text).map((b, i, all) => {
        if (b.k === 'head') return <Txt key={i} t="head" accessibilityRole="header" selectable style={{ marginTop: i ? S.xs : 0 }}><Inline text={b.text} /></Txt>;
        if (b.k === 'table') return <Table key={i} head={b.head} rows={b.rows} />;
        if (b.k === 'item') {
          return (
            <View key={i} style={{ flexDirection: 'row', gap: S.sm, marginLeft: b.deep ? S.lg : 0, marginTop: i && all[i - 1].k === 'item' ? -S.xs : 0 }}>
              {b.n ? <Txt c="goldText" style={{ minWidth: 20, fontWeight: '600', fontVariant: ['tabular-nums'] }}>{b.n}.</Txt> : <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: C.gold, marginTop: 8, marginLeft: S.xs, marginRight: S.xs }} />}
              <Txt selectable style={{ flex: 1 }}><Inline text={b.text} /></Txt>
            </View>
          );
        }
        return <Txt key={i} selectable><Inline text={b.text} /></Txt>;
      })}
    </View>
  );
}
