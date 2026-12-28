// The two forms that end under Bookings, reviews and messages: asking about a class, and wanting to work at the cafe.
import React, { useState } from 'react';
import { Btn, Card, Chips, Field, Icons as I, act } from '../../ui';
import { S } from '../../core/theme';
import { whatsapp } from '../../core/out';
import { useContent } from '../../core/content';
import { post } from './client';
import { useShop } from './store';
import { Head, Notice, Page, SendBtn, site } from './Stage';
import { Block } from './parts';
import { latin } from '../orders/digits';
import { phoneFault } from './Book';

export function Ask({ c, kind, topics, topic: first, title, text, change }) {
  const { profile } = useShop();
  const [f, setF] = useState({ name: profile.name, phone: profile.phone, topic: first || '', text: '' });
  const [sent, setSent] = useState(false);
  const [tried, setTried] = useState(false);
  const put = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const words = f.text.trim() || (kind === 'class' ? `I want to know about ${f.topic || 'the classes'}: the fee and the next dates.` : `I want to work at Pick Me${f.topic ? ` as ${f.topic}` : ''}.`);
  const b = c.brand || {};
  return (
    <Card style={{ gap: S.lg }}>
      <Head title={title} text={text} change={change} />
      <Block label={kind === 'class' ? 'Which class?' : 'What kind of work?'}><Chips options={topics} value={f.topic} onChange={put('topic')} /></Block>
      <Field label="Name" value={f.name} onChangeText={put('name')} maxLength={80} testID="ask-name" />
      <Field label="Phone" value={f.phone} onChangeText={(t) => put('phone')(latin(t))} keyboardType="phone-pad" maxLength={20} placeholder="98XXXXXXXX" error={tried ? phoneFault(f.phone) : ''} testID="ask-phone" />
      <Field label={kind === 'class' ? 'Message (optional)' : 'About you'} value={f.text} onChangeText={put('text')} multiline maxLength={600} testID="ask-text" />
      {sent ? <Notice tone="ok" text="Sent. It is under Bookings, reviews and messages." /> : null}
      <SendBtn form={f} icon={I.Send} title="Send to the cafe" testID="ask-send" check={() => { setTried(true); return !f.topic ? 'Choose one first.' : !f.name.trim() ? 'Write a name.' : phoneFault(f.phone); }}
        onSend={async () => { await post('/api/messages', { kind, topic: f.topic, name: f.name.trim(), phone: f.phone.trim(), text: words }); setSent(true); }} would={[`Save "${words}"`, 'Tell the owner by email, when email is set up']} />
      <Btn icon={I.MessageCircle} title="Write on WhatsApp instead" onPress={() => act(() => whatsapp(b.whatsapp || b.phone, words))} />
    </Card>
  );
}
export default function Jobs({ push, back }) {
  const { data: own } = useContent();
  return (
    <Page title="Work at Pick Me" back={back} push={push}>
      {(pub) => {
        const c = own || pub; const j = c.jobs || {};
        return (
          <>
            {c.schoolHidden ? <Notice tone="warn" text="Customers do not see this yet. It opens together with the Barista School." /> : null}
            <Ask c={c} kind="job" title={j.title || 'Work at Pick Me'} text={j.hiring === false ? j.closedText : j.text} topics={String(j.roles || 'Other').split(',').map((x) => x.trim()).filter(Boolean)} change={site('jobs', 'the words and the kinds of work')} />
          </>
        );
      }}
    </Page>
  );
}
