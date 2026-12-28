// The first page: a new design by its shape, my designs, and ready-made templates with their pictures.
import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { R, S, useC } from '../../core/theme';
import { ago, plural } from '../../core/format';
import { change, refresh, useLive } from '../../core/live';
import { BASE, authHeader, del, get, post, upload } from '../../core/api';
import { shareFromServer } from '../../core/out';
import { Bone, Chips, Dim, Empty, Field, IconBtn, Load, Pill, Press, Row, Screen, SearchBox, Section, Seg, Sheet, Txt, act, ask, toast, Icons as I } from '../../ui';
import { LIB, fromFiles, sendFile, textOf } from './files';
import { FromPicture } from './FromPicture';
import { Thumb } from './Thumb';
import { call, peek, tap, useLink } from './link';

const HINT = { post45: 'Instagram post', square: 'Square post', story: 'Story', wide: 'Wide picture', fbcover: 'Facebook cover', a5: 'Flyer', a4: 'Poster', story4k: 'Story, extra sharp' };
function Shapes({ sizes, onPick }) {
  const C = useC();
  if (!sizes) return <View style={{ flexDirection: 'row', gap: S.md, paddingHorizontal: S.lg }}>{[1, 2, 3, 4].map((i) => <Bone key={i} w={112} h={132} r={R.md} />)}</View>;
  const all = [{ id: 'reel', name: 'Reel', w: 1080, h: 1920 }, ...sizes];
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: S.sm, paddingHorizontal: S.lg }}>
      {all.map((z) => {
        const k = 72 / Math.max(z.w, z.h);
        return (
          <Press key={z.id} onPress={() => onPick(z.id)} label={`New ${z.name}, ${z.w} by ${z.h}`} testID={`new-${z.id}`} style={{ width: 116, alignItems: 'center', gap: 2, paddingVertical: S.md, borderRadius: R.md, backgroundColor: C.sunk }}>
            <View style={{ height: 76, justifyContent: 'center' }}><View style={{ width: z.w * k, height: z.h * k, borderRadius: 6, backgroundColor: z.id === 'reel' ? C.goldSoft : C.card, borderWidth: 1.5, borderColor: C.gold, alignItems: 'center', justifyContent: 'center' }}>{z.id === 'reel' ? <I.Video size={18} color={C.goldText} /> : <I.Plus size={16} color={C.goldText} />}</View></View>
            <Txt t="small" center numberOfLines={1} style={{ fontWeight: '600' }}>{z.id === 'reel' ? 'Reel' : HINT[z.id] || z.name}</Txt>
            <Txt t="tiny" c="faint">{z.id === 'reel' ? 'Video, 9:16' : `${z.w} × ${z.h}`}</Txt>
          </Press>
        );
      })}
    </ScrollView>
  );
}
function Tiles({ children, min = 168 }) {
  const [w, setW] = useState(0);
  const cols = Math.max(2, Math.floor((w + S.lg) / (min + S.lg))), each = Math.floor((w - S.lg * (cols - 1)) / cols);
  return <View onLayout={(e) => setW(Math.floor(e.nativeEvent.layout.width))} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.lg }}>{w ? React.Children.map(children, (c) => <View style={{ width: each }}>{c}</View>) : null}</View>;
}
function Tile({ uri, name, sub, reel, ar = 0.8, onPress, onMore, testID }) {
  return (
    <View>
      <Press onPress={onPress} label={`Open ${name}`} testID={testID} style={{ gap: S.sm }}>
        <Dim style={{ borderRadius: R.md }}><Thumb uri={uri} icon={reel ? I.Video : I.Image} fit="contain" style={{ width: '100%', aspectRatio: Math.max(0.8, Math.min(1.2, ar)), borderRadius: 0 }} /></Dim>
        <View style={{ paddingRight: onMore ? 40 : 0 }}><Txt t="small" numberOfLines={2} style={{ fontWeight: '600' }}>{name}</Txt><Txt t="tiny" c="faint" numberOfLines={1}>{sub}</Txt></View>
      </Press>
      {reel ? <Pill text="Reel" icon={I.Play} style={{ position: 'absolute', left: S.sm, top: S.sm }} /> : null}
      {onMore ? <IconBtn icon={I.Ellipsis} label={`More for ${name}`} onPress={onMore} style={{ position: 'absolute', right: -6, bottom: -4 }} /> : null}
    </View>
  );
}
const copyThumb = async (from, to) => upload(to, await (await fetch(BASE + from, { headers: authHeader() })).blob(), 'image/jpeg');
export function Home({ start }) {
  const live = useLive(LIB, 60);
  const lists = useLink('lists'), thumbs = useLink('thumbs');
  const [tab, setTab] = useState(null);
  const [cat, setCat] = useState('All');
  const [find, setFind] = useState('');
  const [more, setMore] = useState(null); // a design or template whose menu is open
  const [naming, setNaming] = useState(null); // { store, id, name } while a design gets another name
  const [tools, setTools] = useState(false);
  const [picture, setPicture] = useState(false);
  const d = live.data;
  const at = tab || (d && !d.designs.length ? 'ready' : 'designs');
  const all = useMemo(() => (lists ? [...lists.reels.map((t) => ({ ...t, kind: 'reel' })), ...lists.templates.map((t) => ({ ...t, kind: 'photo' }))] : null), [lists]);
  const cats = useMemo(() => (all ? ['All', 'Reels', ...new Set(all.filter((t) => t.kind === 'photo').map((t) => t.cat))] : []), [all]);
  useEffect(() => { if (at !== 'ready' || !all) return; const todo = all.filter((t) => !peek('thumbs')[t.id]).map((t) => [t.id, t.kind]); if (todo.length) tap('thumbs', todo, 340); }, [at, all]);

  const remove = async (x) => {
    setMore(null);
    if (!await ask(`Delete "${x.name}"?`, x.store === 'designs' ? 'The design is gone from here and from the website\'s studio. Pictures you already saved stay.' : 'Designs made with it stay as they are.', 'Delete it')) return;
    if (await act(() => del(`${LIB}/${x.store}/${x.id}`), 'Deleted.')) { change(LIB, (v) => ({ ...v, [x.store]: v[x.store].filter((y) => y.id !== x.id) })); refresh(LIB); tap('reload'); }
  };
  const copy = async (x) => {
    setMore(null);
    await act(async () => { const v = await get(`${LIB}/${x.store}/${x.id}`); const made = await post(`${LIB}/designs`, { name: `${v.name} (copy)`, kind: v.kind, cat: v.cat, from: v.from, doc: v.doc }); if (x.thumb) await copyThumb(x.thumb, `${LIB}/designs/${made.id}/thumb`).catch(() => {}); }, 'A copy is in My designs.');
    refresh(LIB); tap('reload');
  };
  const rename = async () => {
    const x = naming, name = x.now.trim();
    const done = await act(async () => { const v = await get(`${LIB}/${x.store}/${x.id}`); await post(`${LIB}/${x.store}`, { id: v.id, name, kind: v.kind, cat: v.cat, from: v.from, doc: v.doc, base: v.updatedAt }); }, 'The name is changed.');
    if (!done) return;
    setNaming(null);
    change(LIB, (v) => ({ ...v, [x.store]: v[x.store].map((y) => (y.id === x.id ? { ...y, name } : y)) })); refresh(LIB); tap('reload');
  };
  const file = async () => {
    try { const [f] = await fromFiles(['application/json', 'text/plain'], false); if (!f) return; setTools(false); const text = await textOf(f); start('design', text, f.name.replace(/\.json$/i, '')); } catch (e) { toast(e.message, 'bad'); }
  };
  const bring = async () => {
    try {
      const [f] = await fromFiles(['application/zip', 'application/x-zip-compressed'], false);
      if (!f) return;
      if (!await ask('Bring back this studio backup?', 'Only what is missing is added. Nothing you have now is changed.', 'Bring it back', { bad: false, no: 'Not now' })) return;
      const r = await sendFile(`${LIB}/restore`, { ...f, type: 'application/zip' });
      setTools(false);
      toast(r.added ? `${plural(r.added, 'thing')} brought back.` : 'Nothing was missing, so nothing was added.');
      refresh(LIB); call('reload').catch(() => {});
    } catch (e) { toast(e.message, 'bad'); }
  };
  const mine = (store, list) => list.filter((x) => x.name.toLowerCase().includes(find.trim().toLowerCase())).map((x) => (
    <Tile key={x.id} testID={`open-${x.id}`} uri={x.thumb} name={x.name} reel={x.kind === 'reel'} ar={x.w && x.h ? x.w / x.h : 0.8} sub={store === 'designs' ? `Changed ${ago(x.updatedAt)}` : 'My template'} onPress={() => start('open', store, x.id)} onMore={() => setMore({ ...x, store })} />
  ));
  const shown = all && all.filter((t) => cat === 'All' || (cat === 'Reels' ? t.kind === 'reel' : t.kind === 'photo' && t.cat === cat));
  return (
    <Screen title="Design studio" note="Posts, stories, flyers and reels. The same designs as in the website's studio." live={live} testID="studio-home"
      actions={<IconBtn icon={I.Ellipsis} label="Files, backup and more" onPress={() => setTools(true)} testID="studio-more" />}>
      <Section title="Start a new one" bleed><Shapes sizes={lists && lists.sizes} onPick={(id) => start('blank', id)} /></Section>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: S.md }}>
        <Seg options={[['designs', 'My designs'], ['ready', 'Templates'], ['mine', 'My templates']]} value={at} onChange={(v) => { setTab(v); setFind(''); }} />
        {at === 'designs' && d && d.designs.length > 8 ? <SearchBox value={find} onChange={setFind} placeholder="Find a design" style={{ flex: 1, minWidth: 200 }} /> : null}
      </View>
      {at === 'ready' ? (
        !shown ? <Tiles>{[1, 2, 3, 4].map((i) => <Bone key={i} w="100%" h={210} r={R.md} />)}</Tiles> : (
          <>
            <Chips options={cats} value={cat} onChange={setCat} />
            <Tiles>{shown.map((t) => <Tile key={t.id} testID={`template-${t.id}`} uri={thumbs[t.id] && thumbs[t.id].url} ar={thumbs[t.id] ? thumbs[t.id].ar : 0.8} name={t.name} reel={t.kind === 'reel'} sub={t.kind === 'reel' ? 'Reel' : t.cat} onPress={() => start('template', t.id, t.kind)} />)}</Tiles>
          </>
        )
      ) : (
        <Load of={live} rows={4}>{(v) => {
          const list = at === 'designs' ? v.designs : v.templates;
          if (!list.length) return at === 'designs' ? <Empty icon={I.Palette} title="No designs yet" text="Choose a shape above, or start from a ready-made template." action="See the templates" onAction={() => setTab('ready')} />
            : <Empty icon={I.Star} title="No templates of your own yet" text="Open a design, tap Save, then Save as my template. It shows here to start from again." action="Make one from a picture" onAction={() => setPicture(true)} />;
          const tiles = mine(at === 'designs' ? 'designs' : 'templates', list);
          return tiles.length ? <Tiles>{tiles}</Tiles> : <Empty icon={I.Search} title={`Nothing named "${find}"`} action="Show all designs" onAction={() => setFind('')} />;
        }}</Load>
      )}
      <Sheet open={Boolean(more)} onClose={() => setMore(null)} title={more ? more.name : ''}>
        {more ? <View><Row icon={I.Pencil} title="Open it" onPress={() => { const m = more; setMore(null); start('open', m.store, m.id); }} /><Row icon={I.Type} title="Rename" onPress={() => { const m = more; setMore(null); setTimeout(() => setNaming({ ...m, now: m.name }), 350); }} testID="rename" /><Row icon={I.Copy} title={more.store === 'designs' ? 'Make a copy' : 'Make a design from it'} onPress={() => { if (more.store === 'designs') copy(more); else { const m = more; setMore(null); start('open', m.store, m.id); } }} /><Row icon={I.Trash2} tone="bad" title="Delete it" onPress={() => remove(more)} last testID="delete-design" /></View> : null}
      </Sheet>
      <Sheet open={Boolean(naming)} onClose={() => setNaming(null)} title="Give it another name" action="Save the name" onAction={rename} actionOff={!naming || !naming.now.trim() || naming.now.trim() === naming.name}>
        <Field label="Name" value={naming ? naming.now : ''} onChangeText={(v) => setNaming({ ...naming, now: v })} maxLength={120} autoFocus testID="rename-box" />
      </Sheet>
      <Sheet open={tools} onClose={() => setTools(false)} title="Files, backup and more">
        <View>
          <Row icon={I.WandSparkles} title="Make a template from a picture" sub="Copies the layout of a design you like" onPress={() => { setTools(false); setTimeout(() => setPicture(true), 350); }} />
          <Row icon={I.Folder} title="Open a design file" sub="A .json file saved from the studio" onPress={file} />
          <Row icon={I.Download} title="Save a studio backup" sub="Every design, photo, video and song in one ZIP file" onPress={() => shareFromServer(`${LIB}/backup.zip`, 'Pick Me studio backup.zip').catch((e) => toast(e.message, 'bad'))} />
          <Row icon={I.Archive} title="Bring back a backup" sub="Adds only what is missing" onPress={bring} last />
        </View>
        <Txt t="small" c="faint">The studio backup is separate from the website&apos;s backup, because videos and music are large.</Txt>
      </Sheet>
      <FromPicture open={picture} onClose={() => setPicture(false)} can={Boolean(d && d.picture && d.picture.on)} onMade={() => { setPicture(false); start('here'); }} />
    </Screen>
  );
}
