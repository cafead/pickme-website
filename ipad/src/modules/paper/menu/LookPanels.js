// How the whole paper looks: each kind of text (headings, items, prices …) and the page itself.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { S, useC } from '../../../core/theme';
import { get } from '../../../core/api';
import { choosePhoto, sendPhoto } from '../../../core/photo';
import { act, ask, Btn, Card, Field, Press, Section, Seg, Toggle, Txt, Icons as I } from '../../../ui';
import { Choose, Colour, Nudge, PanelTop } from '../page/controls';
import { edit } from './store';
import { FONTS, LOGO, ROLES, WEIGHTS, roleName } from './model';

const name = (list, v) => (list.find((x) => x[0] === Number(v)) || ['', 'Regular'])[1];
export function KindsPanel({ d, open }) {
  const C = useC();
  const P = d.printMenu;
  const resetAll = async () => { if (await ask('Put every single text back to its kind?', 'Texts you gave a size, font or colour of their own look like the others again.', 'Put them back', { bad: false, no: 'Keep mine' })) edit((x) => { x.printMenu.over = {}; }); };
  return (
    <>
      <Card><Nudge label="Everything bigger or smaller" value={Number(P.page.scale) || 100} unit="%" step={1} min={40} max={200} digits={0} onChange={(v) => edit((x) => { x.printMenu.page.scale = v; }, 'scale')} last /></Card>
      <Section title="Kinds of text" note="One change here reaches all texts of that kind" gap={0}>
        {ROLES.map(([role, title, like], i) => {
          const st = P.styles[role];
          return (
            <Press key={role} still onPress={() => open({ p: 'kind', role })} label={title} testID={`kind-${role}`} style={[{ flexDirection: 'row', alignItems: 'center', gap: S.sm, minHeight: 56 }, i < ROLES.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line }]}>
              <View style={{ flex: 1 }}><Txt t="strong">{title}</Txt><Txt t="small" c="soft">{like}</Txt></View>
              <Txt t="small" c="soft" style={{ textAlign: 'right' }}>{st.font}{'\n'}{st.size} pt, {name(WEIGHTS, st.weight).toLowerCase()}</Txt>
              <I.ChevronRight size={18} color={C.faint} />
            </Press>);
        })}
      </Section>
      <Btn title="Put single texts back to their kind" disabled={!Object.keys(P.over).length} onPress={resetAll} style={{ alignSelf: 'flex-start' }} />
    </>
  );
}
export function KindPanel({ d, at: { role }, back }) {
  const st = d.printMenu.styles[role];
  const put = (k, v) => edit((x) => { x.printMenu.styles[role][k] = v; }, `kind:${role}:${k}`);
  return (
    <>
      <PanelTop title={roleName(role)} note="All of them at once" onBack={back} />
      <Card>
        <Nudge label="Size" value={st.size} unit="pt" min={3} max={120} onChange={(v) => put('size', v)} />
        <Choose label="Font" value={st.font} options={FONTS.map((f) => [f, f])} onChange={(v) => put('font', v)} />
        <Choose label="Thickness" value={Number(st.weight)} options={WEIGHTS} onChange={(v) => put('weight', v)} />
        <Colour label="Colour" value={st.color} onChange={(v) => put('color', v)} />
        <Toggle title="Slanted" value={Boolean(st.italic)} onChange={(v) => put('italic', v)} />
        <Toggle title="All in capital letters" value={Boolean(st.upper)} onChange={(v) => put('upper', v)} />
        <Nudge label="Space between letters" value={st.spacing || 0} step={1} min={-20} max={80} onChange={(v) => put('spacing', v)} />
        <Nudge label="Height of a line" value={st.line || 1.2} step={0.05} min={0.6} max={3} onChange={(v) => put('line', v)} last />
      </Card>
    </>
  );
}

export function PagePanel({ d }) {
  const P = d.printMenu, p = P.page, L = P.logo;
  const page = (fn, key) => edit((x) => fn(x.printMenu.page), key && `page:${key}`);
  const mm = (label, k, o = {}, on) => <Nudge key={k} label={label} value={(on ? p[on] : p)[k] || o.or || 0} unit={o.unit || 'mm'} step={o.step || 0.5} min={o.min === undefined ? 0 : o.min} max={o.max || 100} last={o.last} onChange={(v) => page((y) => { (on ? y[on] : y)[k] = v; }, (on || '') + k)} />;
  const flag = (label, on, k, last) => <Toggle title={label} value={k === 'show' ? Boolean(p[on][k]) : p[on][k] !== false} onChange={(v) => page((y) => { y[on][k] = v; })} last={last} />;
  const tone = (on, or) => <Colour label="Colour" value={p[on].color || or} onChange={(v) => page((y) => { y[on].color = v; }, `${on}color`)} />;
  const kind = (on, options) => <Choose label="Kind of line" value={p[on].style || options[0][0]} options={options} onChange={(v) => page((y) => { y[on].style = v; })} />;
  const logo = (fn, key) => edit((x) => fn(x.printMenu.logo), key);
  const newLogo = () => act(async () => { const f = await choosePhoto({ side: 1600, quality: 0.92 }); if (!f) return false; const { url } = await sendPhoto(f); logo((y) => { y.src = url; y.show = true; }); return true; }, 'The new logo is on the paper');
  const fresh = async () => {
    if (!await ask('Put the look of the whole paper back to the start?', 'Page, logo, fonts, sizes and colours go back. Sections, names and prices stay. Undo brings your look back.', 'Put it back', { bad: false, no: 'Keep my look' })) return;
    act(async () => { const def = await get('/api/admin/print-defaults'); edit((x) => { const q = x.printMenu; q.styles = def.styles; q.page = def.page; q.logo = def.logo; q.over = {}; }); });
  };
  return (
    <>
      <Section title="Paper" gap={0}>
        <Colour label="Paper colour" value={p.paper} onChange={(v) => page((y) => { y.paper = v; }, 'paper')} />
        {mm('Edge at the top', 'top')}{mm('Edge at the bottom', 'bottom')}{mm('Edge at the left', 'left')}{mm('Edge at the right', 'right')}
        {mm('Space between the two columns', 'gap')}
        {mm('Width of the left column', 'split', { unit: '%', step: 1, min: 20, max: 80, or: 50, last: true })}
      </Section>
      <Section title="Spaces and prices" gap={0}>
        {mm('Between sections', 'section', { step: 0.25 })}{mm('Under headings', 'afterHeading', { step: 0.25, min: -10 })}{mm('Between items', 'row', { step: 0.1, min: -3 })}{mm('Under price column names', 'labelGap', { step: 0.1, min: -3 })}
        {mm('Width of a price column', 'priceWidth', { min: 5, max: 60, or: 17 })}
        <Toggle title="Line up prices of one column" value={p.lineUp !== false} onChange={(v) => page((y) => { y.lineUp = v; })} last />
        <Txt t="small" c="soft">Prices stand</Txt>
        <Seg style={{ marginTop: S.xs }} options={[['left', 'Left'], ['center', 'Middle'], ['right', 'Right']]} value={p.priceAlign || 'left'} onChange={(v) => page((y) => { y.priceAlign = v; })} />
      </Section>
      <Section title="Logo" gap={0}>
        <Toggle title="Show the logo" value={Boolean(L.show)} onChange={(v) => logo((y) => { y.show = v; })} last={!L.show} />
        {L.show ? (
          <>
            <Nudge label="Width" value={L.width || 40} unit="mm" min={5} max={190} onChange={(v) => logo((y) => { y.width = v; }, 'logo:w')} />
            <Nudge label="Space under it" value={L.gap || 0} unit="mm" min={-20} max={60} onChange={(v) => logo((y) => { y.gap = v; }, 'logo:g')} />
            <Colour label="Colour" value={L.color} onChange={(v) => logo((y) => { y.color = v; }, 'logo:c')} last />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm, marginTop: S.sm }}><Btn small icon={I.Image} title="Another picture" onPress={newLogo} />{(L.src || LOGO) !== LOGO ? <Btn small title="Use the Pick Me logo" onPress={() => logo((y) => { y.src = LOGO; })} /> : null}</View>
          </>
        ) : null}
      </Section>
      <Section title="Dots in the corners" gap={0}>
        {flag('Show the dots', 'dots', 'show', !p.dots.show)}
        {p.dots.show ? <>{flag('Top left', 'dots', 'tl')}{flag('Bottom right', 'dots', 'br')}{tone('dots', '#BDBDBD')}{mm('How far they reach', 'size', { step: 2, min: 10, max: 150 }, 'dots')}{mm('Size of a dot', 'dot', { step: 0.05, min: 0.1, max: 3 }, 'dots')}{mm('Space between dots', 'step', { step: 0.1, min: 0.8, max: 8, last: true }, 'dots')}</> : null}
      </Section>
      <Section title="Line around the page" gap={0}>
        {flag('Show the line around the page', 'border', 'show', !p.border.show)}
        {p.border.show ? <>{tone('border')}{kind('border', [['solid', 'Full'], ['dashed', 'Dashes'], ['dotted', 'Dots'], ['double', 'Double']])}{mm('Thickness', 'width', { unit: 'pt', step: 0.1, min: 0.1, max: 12, or: 0.8 }, 'border')}{mm('Distance from the edge', 'inset', {}, 'border')}{mm('Round corners', 'radius', { last: true }, 'border')}</> : null}
      </Section>
      <Section title="Lines under headings" gap={0}>
        {flag('Show lines under headings', 'headingLine', 'show', !p.headingLine.show)}
        {p.headingLine.show ? <>{tone('headingLine')}{mm('Thickness', 'width', { unit: 'pt', step: 0.1, min: 0.1, max: 6, or: 0.5 }, 'headingLine')}{mm('Space above the line', 'gap', { step: 0.25, max: 20, last: true }, 'headingLine')}</> : null}
      </Section>
      <Section title="Lines between items" gap={0}>
        {flag('Show lines between items', 'rowLine', 'show', !p.rowLine.show)}
        {p.rowLine.show ? <>{tone('rowLine', '#D9D4CC')}{kind('rowLine', [['dotted', 'Dots'], ['dashed', 'Dashes'], ['solid', 'Full']])}{mm('Thickness', 'width', { unit: 'pt', step: 0.1, min: 0.1, max: 4, or: 0.3, last: true }, 'rowLine')}</> : null}
      </Section>
      <Section title="Note at the bottom" gap={S.sm}>
        <Toggle title="Show a note" value={Boolean(P.note.show)} onChange={(v) => edit((x) => { x.printMenu.note.show = v; })} last />
        {P.note.show ? <Field label="Words" multiline value={P.note.text || ''} placeholder="For example: Prices include all taxes." onChangeText={(v) => edit((x) => { x.printMenu.note.text = v; }, 'w:note')} /> : null}
      </Section>
      <Btn title="Put the whole look back to the start" onPress={fresh} style={{ alignSelf: 'flex-start' }} />
    </>
  );
}
