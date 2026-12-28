// Google reviews: the cafe's own link and its code to scan, the rating the website shows, the reviews copied from Google, and
// asking guests for one through the app. Reading and answering on Google happens at Google: the cafe's profile has no link to
// this server yet.
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import * as Clipboard from 'expo-clipboard';
import { R, S } from '../../core/theme';
import { get } from '../../core/api';
import { saveContent, useContent } from '../../core/content';
import { useAside } from '../../core/layer';
import { useLive } from '../../core/live';
import { openUrl, printHtml, shareText } from '../../core/out';
import { plural } from '../../core/format';
import { act, ask, Bone, Btn, Field, Load, Pill, Row, Section, Sheet, toast, Toggle, Txt, Icons as I } from '../../ui';

// The website keeps the copied Google reviews as one text: an empty line between them, the first line is the name.
const readQuotes = (t) => String(t || '').replace(/\r/g, '').split(/\n\s*\n/).map((b) => { const l = b.trim().split('\n'); return { name: (l.shift() || '').trim(), text: l.join(' ').trim() }; }).filter((q) => q.name && q.text);
const writeQuotes = (list) => list.map((q) => `${q.name.trim()}\n${q.text.trim().replace(/\s*\n\s*/g, ' ')}`).join('\n\n');
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export default function Google() {
  const web = useContent();
  const asks = useLive('/api/admin/review-asks', 300);
  const [edit, setEdit] = useState(false);
  const [code, setCode] = useState(false);
  const [quote, setQuote] = useState(null);
  return (
    <Load of={web}>{(c) => {
      const r = c.reviews || {}; const link = r.googleLink; const quotes = readQuotes(r.googleQuotes); const on = (c.features || {}).reviewAsk !== false;
      const switchAsk = (v) => act(() => saveContent((x) => { x.features = { ...x.features, reviewAsk: v }; }, 'Google review ask'), v ? 'Guests are asked again' : 'Guests are not asked any more');
      return (
        <>
          <Section title="Google reviews" action="Change" onAction={() => setEdit(true)} testID="google">
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: S.sm, flexWrap: 'wrap' }}>{r.rating ? <><Txt t="figure">{r.rating}</Txt><Txt t="small" c="soft">of 5{r.count ? `, from ${r.count} reviews` : ''}</Txt></> : <Txt t="small" c="soft">The website shows no Google rating yet. Write the real one in with Change.</Txt>}</View>
            {link ? <View style={{ flexDirection: 'row', gap: S.sm, flexWrap: 'wrap' }}><Btn small icon={I.QrCode} title="Show the code" onPress={() => setCode(true)} testID="gg-code" /><Btn small icon={I.Copy} title="Copy the link" onPress={async () => { await Clipboard.setStringAsync(link); toast('Link copied'); }} testID="gg-copy" /><Btn small icon={I.Share} title="Share the link" onPress={() => act(() => shareText(`${r.googleAsk || 'A Google review helps a small cafe a lot.'} ${link}`))} /></View> : <Txt t="small" c="warn">The link for writing a review is missing. In your Google Business Profile choose Ask for reviews, copy the link, and put it in with Change.</Txt>}
            <View>
              {c.visit && c.visit.mapLink ? <Row icon={I.Star} title="Read them on Google" sub="Opens the cafe in Google Maps" onPress={() => act(() => openUrl(c.visit.mapLink))} /> : null}
              <Row icon={I.ExternalLink} title="Answer them on Google" sub="Opens your Business Profile, signed in as the cafe" onPress={() => act(() => openUrl('https://business.google.com/reviews'))} last />
            </View>
          </Section>
          <Section title="Ask guests for a review" gap={S.xs}>
            <Toggle title="Ask in the app" note="About an hour after a visit at the cafe, at most twice to each guest" value={on} onChange={switchAsk} last />
            {asks.data ? <Txt t="small" c="soft">{asks.data.asked || asks.data.tapped ? `${plural(asks.data.asked, 'guest')} asked, ${asks.data.tapped} went to Google.` : 'Nobody was asked yet.'}{asks.data.waiting ? ` ${asks.data.waiting} will be asked soon.` : ''}</Txt> : null}
          </Section>
          <Section title="Copied from Google" note={quotes.length ? 'These stand first on the website. Add a new one with Add a review.' : undefined} right={quotes.length > 12 ? <Pill text="Only 12 show" tone="warn" /> : null} gap={0}>
            {quotes.length ? quotes.map((q, i) => <Row key={`${i}${q.name}`} title={q.name} sub={q.text} onPress={() => setQuote({ ...q, i })} last={i === quotes.length - 1} testID={`gg-q${i}`} />) : <Txt t="small" c="faint">None. Add one with Add a review, From Google.</Txt>}
          </Section>
          <Change open={edit} onClose={() => setEdit(false)} r={r} />
          <Code open={code} onClose={() => setCode(false)} link={link} name={(c.brand || {}).name || 'Pick Me Cafe'} />
          <Quote q={quote} onClose={() => setQuote(null)} />
        </>);
    }}</Load>
  );
}

function Change({ open, onClose, r }) {
  const [f, setF] = useState({});
  const [bad, setBad] = useState({});
  useEffect(() => { if (open) { setBad({}); setF({ rating: String(r.rating || ''), count: String(r.count || ''), googleLink: r.googleLink || '', googleButton: r.googleButton || '', googleAsk: r.googleAsk || '' }); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const put = (x) => { setF((o) => ({ ...o, ...x })); setBad({}); };
  const save = async () => {
    const e = {}; const n = Number(f.rating.replace(',', '.'));
    if (f.rating.trim() && !(n >= 1 && n <= 5)) e.rating = 'A rating from 1 to 5, for example 4.8.';
    if (f.googleLink.trim() && !/^https:\/\/\S+$/.test(f.googleLink.trim())) e.googleLink = 'The link starts with https://';
    setBad(e); if (Object.keys(e).length) return;
    const next = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim()])); next.rating = next.rating.replace(',', '.');
    if (await act(() => saveContent((c) => { Object.assign(c.reviews, next); }, 'Google reviews'), 'Saved, and on the website')) onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title="Google reviews" action="Save" onAction={save}>
      <View style={{ flexDirection: 'row', gap: S.md, flexWrap: 'wrap' }}>
        <Field label="Your rating on Google" value={f.rating} onChangeText={(rating) => put({ rating })} keyboardType="decimal-pad" error={bad.rating} hint="Empty: the website shows none" style={{ flex: 1, minWidth: 180 }} testID="gg-rating" />
        <Field label="Number of reviews there" value={f.count} onChangeText={(count) => put({ count: count.replace(/\D/g, '') })} keyboardType="number-pad" style={{ flex: 1, minWidth: 180 }} testID="gg-count" />
      </View>
      <Field label="Link for writing a review" value={f.googleLink} onChangeText={(googleLink) => put({ googleLink })} autoCapitalize="none" autoCorrect={false} keyboardType="url" error={bad.googleLink} hint="In your Google Business Profile: Ask for reviews, then copy the link" />
      <Field label="Words on the website's button" value={f.googleButton} onChangeText={(googleButton) => put({ googleButton })} />
      <Field label="Words that ask for a review" value={f.googleAsk} onChangeText={(googleAsk) => put({ googleAsk })} multiline hint="Guests read this a while after they ordered" />
    </Sheet>
  );
}

// The code guests scan. The printed card is the same as on the website's table sheet.
function Code({ open, onClose, link, name }) {
  const [svg, setSvg] = useState(''); const [away, aside] = useAside();
  useEffect(() => { if (!open || !link) return undefined; let on = true; act(async () => { const a = await get(`/api/admin/qr?text=${encodeURIComponent(link)}`); if (on) setSvg(String(a.text || '')); }); return () => { on = false; }; }, [open, link]);
  const print = () => act(() => aside(() => printHtml(`<html><head><style>@page{size:A6;margin:0}body{font-family:Georgia,serif;color:#2B2118;text-align:center;margin:0;padding:12mm 10mm}h1{font-size:22pt;margin:0 0 2mm}p{font-size:12pt;margin:0 0 6mm}svg{width:62mm;height:62mm}b{display:block;margin-top:5mm;font-size:12pt;color:#8E6512}</style></head><body><h1>Enjoyed your visit?</h1><p>Scan to review us on Google</p>${svg}<b>${esc(name)}</b></body></html>`, false, { width: 298, height: 420 }))); // A6
  return (
    <Sheet open={open && !away} onClose={onClose} title="Review us on Google" action="Print the card" onAction={print} actionOff={!svg}>
      <Txt center c="soft">Hold the iPad to the guest. Their phone's camera opens the page for a review.</Txt>
      <View style={{ alignSelf: 'center', backgroundColor: '#FFFFFF', borderRadius: R.lg, padding: S.lg }} accessible accessibilityLabel="Code to scan for a Google review">{svg ? <SvgXml xml={svg} width={280} height={280} /> : <Bone w={280} h={280} />}</View>
    </Sheet>
  );
}

function Quote({ q, onClose }) {
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  useEffect(() => { if (q) { setName(q.name); setText(q.text); } }, [q]);
  // Found again by its old words, so a change made on another device meanwhile is not lost.
  const store = async (next, said) => { if (await act(() => saveContent((c) => { const list = readQuotes(c.reviews.googleQuotes); const i = list.findIndex((x) => x.name === q.name && x.text === q.text); if (i < 0) throw new Error('This review was changed on another device. Close this and open it again.'); list.splice(i, 1, ...(next ? [next] : [])); c.reviews.googleQuotes = writeQuotes(list); }, 'Google reviews on the website'), said)) onClose(); };
  const remove = async () => { if (await ask('Take this review off the website?', 'It stays on Google.', 'Take it off')) store(null, 'Taken off the website'); };
  return (
    <Sheet open={Boolean(q)} onClose={onClose} title="Review from Google" action="Save" onAction={() => store({ name, text }, 'Saved, and on the website')} actionOff={!name.trim() || !text.trim()}>
      <Field label="Name of the guest" value={name} onChangeText={setName} />
      <Field label="What they wrote, word for word" value={text} onChangeText={setText} multiline />
      <Btn kind="bad" icon={I.EyeOff} title="Take it off the website" onPress={remove} style={{ alignSelf: 'flex-start' }} testID="gg-off" />
    </Sheet>
  );
}
