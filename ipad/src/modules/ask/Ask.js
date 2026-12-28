// Ask Claude. Landscape: conversations at the left, the open one at the right. Portrait and half a screen: one at a time.
import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { S, useC } from '../../core/theme';
import { useOffline } from '../../core/live';
import { act, ask, Btn, Card, Empty, Field, IconBtn, Screen, Section, Sheet, toast, Icons as I } from '../../ui';
import { useNav } from '../../nav/context';
import { deleteChat, renameChat, sendQuestion, useChat, useChats } from './data';
import Box from './Box';
import Chat from './Chat';
import List, { Use } from './List';
import Start from './Start';

export default function Ask({ params }) {
  const live = useChats();
  const offline = useOffline();
  const { width } = useNav();
  const two = width >= 900;
  const [id, setId] = useState(params.id || '');
  const [fill, setFill] = useState(null); // words put in the box for her to finish
  const [rename, setRename] = useState(null);
  // Other parts can open this one with a question ready: go('ask', 'main', { text, at: Date.now() }) or { id }.
  useEffect(() => { if (params.id) setId(params.id); else if (params.text) { setId(''); setFill({ text: params.text }); } }, [params]);

  const claude = live.data && live.data.claude;
  const off = offline ? 'No internet connection. Earlier answers can still be read.'
    : claude && !claude.on ? 'Claude is not switched on yet. It needs the key on the cafe\'s server.'
      : claude && claude.usd >= claude.limit ? `This month's Claude limit of $${claude.limit} is used up. It starts again on the 1st.` : '';
  const open = useChat(id);
  const row = id ? open.data : null;
  const fresh = () => { setId(''); setFill(null); };
  const quick = async (text) => { try { setId((await sendQuestion({ text, think: false })).id); } catch (e) { toast(e.message, 'bad'); } };
  const remove = async () => { if (await ask('Delete this conversation?', 'The questions and answers go for good. Changes you said yes to stay as they are.', 'Delete')) { if (await act(() => deleteChat(id), 'Deleted')) fresh(); } };

  const pane = (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={20}>
      {id ? <Chat key={id} id={id} live={open} offline={offline} /> : (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingVertical: S.lg, gap: S.xl, width: '100%', maxWidth: 760, alignSelf: 'center' }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
          {claude && !claude.on ? <Card><Empty icon={I.Sparkles} title="Claude is not switched on yet" text="It needs a key on the cafe's server (ANTHROPIC_API_KEY in Railway). Everything else in the app works without it." /></Card> : null}
          <Start onAsk={quick} onFill={(text) => setFill({ text })} off={Boolean(off)} />
          {two ? null : <Section title="Earlier conversations"><List live={live} onOpen={setId} /><Use claude={claude} /></Section>}
        </ScrollView>
      )}
      <View style={{ width: '100%', maxWidth: 760, alignSelf: 'center', paddingBottom: S.lg, paddingTop: S.sm }}><Box key={id || 'new'} id={id} busy={Boolean(row && row.busy)} off={off} start={id ? null : fill} onSent={(c) => { setFill(null); setId(c.id); }} /></View>
    </KeyboardAvoidingView>
  );
  const title = !id ? 'Ask Claude' : !row ? ' ' : row.title.length > 46 ? `${row.title.slice(0, 44).trim()}…` : row.title;
  const tools = id ? <><IconBtn icon={I.Pencil} label="Rename the conversation" onPress={() => setRename(row ? row.title : '')} disabled={offline || !row} testID="ask-rename" /><IconBtn icon={I.Trash2} label="Delete the conversation" onPress={remove} disabled={offline} testID="ask-delete" />{two ? null : <Btn icon={I.Plus} title="New question" onPress={fresh} testID="ask-new" />}</> : null;
  return (
    <>
      {two ? (
        <Screen title="Ask Claude" note={id && row ? row.title : 'Orders, stock, money, or anything else'} actions={tools} live={live} scroll={false}>
          <View style={{ flex: 1, flexDirection: 'row', gap: S.xl }}>
            <Side>
              <Btn icon={I.Plus} title="New question" onPress={fresh} disabled={!id} testID="ask-new" />
              <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: S.lg }} keyboardShouldPersistTaps="handled"><List live={live} open={id} onOpen={setId} /></ScrollView>
              <Use claude={claude} />
            </Side>
            <View style={{ flex: 1 }}>{pane}</View>
          </View>
        </Screen>
      ) : <Screen title={title} note={id ? undefined : 'Orders, stock, money, or anything else'} back={id ? fresh : undefined} actions={tools} live={live} scroll={false}>{pane}</Screen>}
      <Rename at={rename} onClose={() => setRename(null)} onSave={async (t) => { if (await act(() => renameChat(id, t), 'Renamed')) setRename(null); }} />
    </>
  );
}
function Side({ children }) {
  const C = useC();
  return <View style={{ width: 264, gap: S.md, paddingRight: S.lg, paddingBottom: S.lg, paddingTop: S.lg, borderRightWidth: 1, borderRightColor: C.line }}>{children}</View>;
}
function Rename({ at, onClose, onSave }) {
  const [t, setT] = useState('');
  useEffect(() => { if (at !== null) setT(at); }, [at]);
  return <Sheet open={at !== null} onClose={onClose} title="Rename the conversation" action="Save the name" actionOff={!t.trim()} onAction={() => onSave(t.trim())}><Field label="Name" value={t} onChangeText={setT} autoFocus maxLength={80} onSubmitEditing={() => t.trim() && onSave(t.trim())} testID="ask-name" /></Sheet>;
}
