// The "Me" tab: an optional customer account (orders on every phone, points, settings, delete account), points
// by phone number for guests, and chat with the cafe.
import React, { useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Platform, Alert, Linking, BackHandler, Switch, Image } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { Pressable, vibeOn, setVibe } from './press';
import * as AppleAuthentication from 'expo-apple-authentication';
import { C, SERIF } from './theme';
import { useApp } from './store';
import * as api from './api';
import { rs } from './logic';
import { Title, Body, Small, Button, Chip, Field, Card, Note, Sheet } from './ui';
import { askPermission } from './notify';
import { bioKind, bioSaved, bioOn, bioOff, bioUse, bioUpdate } from './bio';
import ReferSheet from './Refer';
import UpdateSheet from './Updates';
import { MapPicker } from './MapView';
import { xmasLook, useXmasMine, setXmasMine } from './Xmas';

let Google = null;
try { Google = require('expo-auth-session/providers/google'); require('expo-web-browser').maybeCompleteAuthSession(); } catch (e) { Google = null; } // eslint-disable-line global-require

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmtDate = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };

export default function Account({ go, openChat }) {
  const { account, cfg, refreshAccount, signedIn, device, content } = useApp();
  const on = !cfg || cfg.on !== false;
  const me = account && account.me;
  const [open, setOpen] = useState(''); // which sheet is open
  const [bio, setBio] = useState({ kind: '', saved: false });
  const [err, setErr] = useState('');
  React.useEffect(() => { (async () => setBio({ kind: await bioKind(), saved: await bioSaved() }))(); }, [me && me.id]);
  const close = () => setOpen('');
  const quick = async () => {
    setErr('');
    try {
      const t = await bioUse();
      if (!t) return;
      api.setTokens({ cust: t });
      const r = await api.getMe(device); // throws when offline
      if (!r || !r.me) { // the kept sign-in ended (password changed on another phone, or 180 days passed)
        api.setTokens({ cust: '' });
        await bioOff(); setBio({ ...bio, saved: false });
        setErr('Quick sign-in has ended. Please sign in with your password, then switch it on again.');
        return;
      }
      await signedIn({ token: t });
    } catch (e) { setErr(e.message || 'Quick sign-in did not work. Please sign in with your password.'); }
  };
  // Guests: the same rows as an account, in the owner's order, without the ones that need an account.
  const guestRows = meRows(content, false).map((r) => {
    const t = r.label;
    if (r.id === 'orders') return <Row key={r.id} icon="🧾" title={t} onPress={() => go('orders')} />;
    if (r.id === 'points') return cfg && cfg.points ? <Row key={r.id} icon="🎁" title={t} onPress={() => setOpen('gpoints')} /> : null;
    if (r.id === 'addresses') return <Row key={r.id} icon="📍" title={t} onPress={() => setOpen('addresses')} />;
    if (r.id === 'help') return <Row key={r.id} icon="💬" title={t} onPress={() => openChat(null)} />;
    if (r.id === 'faq') return faqOn(content) ? <Row key={r.id} icon="❓" title={t} onPress={() => setOpen('faq')} /> : null;
    if (r.id === 'settings') return <Row key={r.id} icon="⚙️" title={t} onPress={() => setOpen('settings')} />;
    if (r.id === 'privacy') return <Row key={r.id} icon="📄" title={t} onPress={() => Linking.openURL(`${api.BASE}/privacy`)} />;
    return null;
  }).filter(Boolean);
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 150 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <Title style={{ marginBottom: 12 }}>Me</Title>
      {on && me ? <SignedIn go={go} openChat={openChat} refresh={refreshAccount} bio={bio} setBio={setBio} open={open} setOpen={setOpen} /> : null}
      {on && !me ? (
        <Card style={{ marginBottom: 14 }}>
          <Text style={s.h}>Your account</Text>
          <Body>An account is optional. With one, your orders, addresses and points follow you to every phone and the website.</Body>
          {bio.saved && bio.kind ? <Button icon={bio.kind === 'Face ID' ? '🙂' : '👆'} title={`Sign in with ${bioName()}`} style={{ marginTop: 12 }} onPress={quick} /> : null}
          <Button kind={bio.saved ? 'soft' : 'main'} title="Sign in or create an account" style={{ marginTop: 10 }} onPress={() => setOpen('signin')} />
          {err ? <View style={{ marginTop: 10 }}><Note kind="bad">{err}</Note></View> : null}
        </Card>
      ) : null}
      {!me ? <View style={s.list}>{guestRows.map((el, i) => (i === guestRows.length - 1 ? React.cloneElement(el, { last: true }) : el))}</View> : null}
      <Sheet open={open === 'signin'} onClose={close} title="Sign in"><SignedOut onDone={close} /></Sheet>
      <Sheet open={open === 'gpoints'} onClose={close} title={(cfg && cfg.loyalty && cfg.loyalty.title) || 'Pick Me points'}><GuestPoints /></Sheet>
      <Sheet open={open === 'addresses' && !me} onClose={close} title="Delivery addresses"><Addresses /></Sheet>
      <Sheet open={open === 'updates'} onClose={close} title="Check for updates"><UpdateSheet /></Sheet>
      {!me ? <Sheet open={open === 'faq'} onClose={close} title={faqTitle(content)}><Faq onChat={() => { close(); openChat(null); }} /></Sheet> : null}
      {!me ? <Sheet open={open === 'settings'} onClose={close} title="App settings"><AppSettings onUpdates={() => setOpen('updates')} /></Sheet> : null}
    </ScrollView>
  );
}

/* ---------- next build (owner, 5 Dec 2026; built 7 Dec) ---------- */
// The name of quick sign-in (owner 7 Dec): iPhone "Face ID" (Apple's name; iPhones have no fingerprint), Android
// "Face unlock or fingerprint".
export const bioName = () => (Platform.OS === 'ios' ? 'Face ID' : 'face unlock or fingerprint');
const bioTitle = () => (Platform.OS === 'ios' ? 'Face ID' : 'Face unlock or fingerprint');

// The Me page rows in the order the owner sets in admin (content.appMenu.rows: { id, label, show }). Rows the app knows
// that are missing from the list come at the end; with no content yet (offline first start) the built-in order.
const ME_ROWS = [
  ['orders', 'Order history'], ['points', 'Pick Me points'], ['addresses', 'Delivery addresses'], ['refer', 'Refer friends'],
  ['help', 'Help (Chat with us)'], ['faq', 'FAQ'], ['security', 'Account and security'], ['settings', 'App settings'], ['privacy', 'Privacy policy'],
];
export function meRows(content, signedInNow) {
  const set = (content && content.appMenu && Array.isArray(content.appMenu.rows)) ? content.appMenu.rows : [];
  const known = new Map(ME_ROWS);
  const out = [];
  const seen = new Set();
  for (const r of set) {
    if (!r || !known.has(r.id) || seen.has(r.id)) continue;
    seen.add(r.id);
    if (r.show === false) continue;
    out.push({ id: r.id, label: String(r.label || '').trim() || known.get(r.id) });
  }
  for (const [id, label] of ME_ROWS) if (!seen.has(id)) out.push({ id, label });
  return out.filter((r) => signedInNow || !['refer', 'security'].includes(r.id));
}
const faqItems = (content) => ((content && content.faq && Array.isArray(content.faq.items)) ? content.faq.items : []).filter((q) => q && q.show !== false && String(q.q || '').trim());
const faqOn = (content) => faqItems(content).length > 0;
const faqTitle = (content) => (content && content.faq && content.faq.title) || 'Questions and answers';

// The points rules (owner's list): the admin's own text (one rule a line), or written from the numbers.
export function pointsRules(content, cfg) {
  const L = Object.assign({ percent: 5, rupeesPerPoint: 1, minSpend: 50, expiryMonths: 12 }, (content && content.loyalty) || {}, (cfg && cfg.loyalty) || {});
  const own = String(((content && content.loyalty) || {}).rules || '').split('\n').map((x) => x.trim()).filter(Boolean);
  if (own.length) return own;
  const R = (content && content.referral) || {};
  const list = [
    `Earn ${Number(L.percent) || 0}% of every order back as points.`,
    `1 point = ${rs(Number(L.rupeesPerPoint) || 1)} off a later order${Number(L.minSpend) ? `, from ${Number(L.minSpend)} points` : ''}.`,
    'To spend them, choose "Use my points" at checkout.',
    'Points on orders paid at your door come once the rider hands the cash to the cafe.',
    `Points last ${Number(L.expiryMonths) || 12} months.`,
  ];
  if (Number(L.birthdayPoints)) list.push(`${Number(L.birthdayPoints)} birthday points in your birthday week (set your birthday in My details).`);
  if (R.on !== false) list.push(`Refer a friend: they get ${rs(Number(R.welcome) || 100)} off their first order and you get ${Number(R.reward) || 100} points (up to ${Number(R.cap) || 500}).`);
  return list;
}

const MONTH3 = MONTHS;
const shortDate = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : `${d.getDate()} ${MONTH3[d.getMonth()]}`; };
// Pick Me points page: the total on top, the history under it, then the rules.
function PointsPage({ onAction }) {
  const { account, cfg, content } = useApp();
  const me = account.me;
  const p = account.points;
  const L = (cfg && cfg.loyalty) || {};
  const [all, setAll] = useState(false);
  const hist = (p && p.history) || [];
  return (
    <>
      {p && (p.balance || hist.length) ? (
        <View style={s.ptsTop}>
          <Text style={[s.big, { fontVariant: ['tabular-nums'] }]} accessibilityLabel={`${p.balance} points`}>{p.balance} <Text style={{ fontSize: 16 }}>points</Text></Text>
          <Small>Worth {rs(p.balance * (Number(L.rupeesPerPoint) || 1))} off.{p.next && p.balance ? ` ${p.next.amount} of them end on ${fmtDate(p.next.exp)}.` : ''}</Small>
          {!account.canSpend ? <Small style={{ marginTop: 8 }}>Show this screen at the counter once, so staff confirm your phone number. Then you can use points straight away in the app.</Small> : null}
        </View>
      ) : (
        <View style={s.ptsTop}>
          <Text style={s.emptyH}>{me.phone ? 'No points yet' : 'Add your phone number'}</Text>
          <Small>{me.phone ? 'Every order gives points back. Order with this phone number, or show this screen at the counter.' : 'Points are kept by phone number, so they follow you to the counter too.'}</Small>
          {onAction ? <Button title={me.phone ? 'Browse the menu' : 'Add my phone number'} style={{ marginTop: 12 }} onPress={() => onAction(me.phone ? 'menu' : 'details')} /> : null}
        </View>
      )}
      {hist.length ? (
        <View style={{ marginTop: 14 }}>
          <Text style={s.h}>History</Text>
          {(all ? hist : hist.slice(0, 8)).map((l, i) => (
            <View key={`${l.at}-${i}`} style={s.histRow}>
              <View style={{ flex: 1 }}>
                <Text style={s.histWhat}>{l.what}{l.order ? ` · ${l.order}` : ''}</Text>
                <Small>{shortDate(l.at)}{l.note ? ` · ${l.note}` : ''}</Small>
              </View>
              <Text style={[s.histN, { color: l.amount < 0 ? C.bad : C.goldDark }]}>{l.amount > 0 ? '+' : ''}{l.amount}</Text>
            </View>
          ))}
          {hist.length > 8 && !all ? <Link title={`Show all ${hist.length} entries`} onPress={() => setAll(true)} /> : null}
        </View>
      ) : null}
      <View style={{ marginTop: 16 }}>
        <Text style={s.h}>How points work</Text>
        {pointsRules(content, cfg).map((r, i) => <View key={i} style={s.rule}><Text style={s.ruleDot}>✦</Text><Body style={{ flex: 1 }}>{r}</Body></View>)}
      </View>
    </>
  );
}

// FAQ (answers from admin, editable there). A tap opens an answer.
function Faq({ onChat }) {
  const { content } = useApp();
  const [openId, setOpenId] = useState('');
  const list = faqItems(content);
  return (
    <>
      {list.map((q, i) => (
        <Pressable key={q.id || i} onPress={() => setOpenId(openId === (q.id || i) ? '' : (q.id || i))} accessibilityRole="button" accessibilityLabel={q.q} accessibilityHint={openId === (q.id || i) ? 'Hides the answer' : 'Shows the answer'} accessibilityState={{ expanded: openId === (q.id || i) }} style={[s.faq, i === list.length - 1 && { borderBottomWidth: 0 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text style={[s.rowText, { flex: 1 }]}>{q.q}</Text>
            <Text style={s.chev}>{openId === (q.id || i) ? '−' : '+'}</Text>
          </View>
          {openId === (q.id || i) ? <Body style={{ marginTop: 8 }}>{q.a}</Body> : null}
        </Pressable>
      ))}
      {!list.length ? <View><Text style={s.emptyH}>No questions here yet</Text><Small>Ask us anything in the chat and the cafe answers during opening hours.</Small></View> : null}
      {onChat ? <Button kind="soft" icon="💬" title="Ask us in the chat" style={{ marginTop: 14 }} onPress={onChat} /> : null}
    </>
  );
}

// App settings (owner's list): Christmas look (while the cafe has one on), vibration, offers and news, order updates, check for updates, text size.
function AppSettings({ onUpdates }) {
  const { updates, setUpdates } = useApp();
  const flipUpdates = async (v) => {
    if (v && !(await askPermission())) { Alert.alert('Notifications are off', 'Please allow notifications for Pick Me Cafe in the phone settings first.'); return; }
    setUpdates(v);
  };
  const textSize = () => {
    if (Platform.OS === 'android') {
      try { require('expo-intent-launcher').startActivityAsync('android.settings.DISPLAY_SETTINGS'); return; } catch (e) { /* fall through */ } // eslint-disable-line global-require
    }
    Alert.alert('Text size', Platform.OS === 'ios' ? 'The app uses your iPhone\'s text size. Change it in Settings > Display & Brightness > Text Size.' : 'The app uses your phone\'s text size. Change it in the phone\'s Settings > Display > Font size.');
  };
  return (
    <View style={[s.list, { marginTop: 2 }]}>
      <XmasRow />
      <VibeRow />
      <OffersRow />
      {Platform.OS !== 'web' ? <Row icon="🔔" title="Order updates" sub="When your order is received, ready or on the way" right={<Switch accessibilityLabel="Order updates" value={updates} onValueChange={flipUpdates} trackColor={{ true: C.gold, false: '#CFC4B2' }} thumbColor="#fff" />} /> : null}
      <Row icon="🔠" title="Text size" sub="Follows your phone's text size" onPress={textSize} />
      <Row icon="⬇️" title="Check for updates" onPress={onUpdates} last />
    </View>
  );
}

// Account and security: password (change, or forgot), confirm the phone by SMS, quick sign-in, delete the account.
function Security({ bio, setBio, onDone }) {
  const { account, cfg, custToken, signOut, refreshAccount, device } = useApp();
  const me = account.me;
  const p = account.points;
  const [page, setPage] = useState(''); // '' | password | forgot | phone
  const [err, setErr] = useState('');
  const toggleBio = async (v) => {
    setErr('');
    try {
      if (v) { if (await bioOn(custToken)) setBio({ ...bio, saved: true }); } else { await bioOff(); setBio({ ...bio, saved: false }); }
    } catch (e) { setErr(e.message || 'That did not work. Please try again.'); }
  };
  const remove = () => {
    const go2 = async () => { try { await api.deleteMe(); await signOut(true); onDone(); } catch (e) { setErr(e.message); } };
    const text = `Your account and its login are deleted for good.${p && p.balance ? ` Your ${p.balance} points are lost.` : ''} Orders stay in the cafe's records without your account.`;
    if (Platform.OS === 'web') { if (window.confirm(`Delete my account? ${text}`)) go2(); return; } // eslint-disable-line no-alert
    Alert.alert('Delete my account?', text, [{ text: 'Keep it', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: go2 }]);
  };
  // Test round 7 Dec 2026: the sheet is already titled "Account and security", so the way back says "‹ Back" and the
  // page names itself underneath (it used to say "Account and security" twice).
  const PAGE = { password: me.hasPassword ? 'Change password' : 'Set a password', forgot: 'Forgot password', phone: 'Confirm my phone number' };
  const back = (
    <>
      <Link title="‹ Back" onPress={() => { setPage(''); setErr(''); }} style={{ marginBottom: 2 }} />
      <Text style={[s.rowText, { fontSize: 18, fontWeight: '700', marginBottom: 10 }]} accessibilityRole="header">{PAGE[page]}</Text>
    </>
  );
  if (page === 'password') return <>{back}<Password onDone={() => setPage('')} /></>;
  if (page === 'forgot') return <>{back}<SignedOut bare start="reset" prefill={me.email || (cfg && cfg.sms ? me.phone : '') || ''} onDone={() => setPage('')} /></>;
  if (page === 'phone') return <>{back}<ConfirmPhone onDone={async () => { await refreshAccount(device); setPage(''); }} /></>;
  const phoneTodo = cfg && cfg.sms && me.phone && !me.phoneVerified;
  return (
    <>
      <View style={s.list}>
        <Row icon="🔒" title={me.hasPassword ? 'Change password' : 'Set a password'} sub={me.hasPassword ? 'Asks for your current password' : 'You signed in with Google or Apple'} onPress={() => setPage('password')} />
        {cfg && (cfg.email || cfg.sms) ? <Row icon="🔑" title="Forgot password" sub={cfg.sms ? 'Get a code by email or SMS' : 'Get a code by email'} onPress={() => setPage('forgot')} /> : null}
        {phoneTodo ? <Row icon="📱" title="Confirm my phone number" sub={`${me.phone} · a code by SMS`} onPress={() => setPage('phone')} /> : null}
        {bio.kind ? <Row icon={Platform.OS === 'ios' ? '🙂' : '👆'} title={bioTitle()} sub={`Sign in with ${bioName()} on this phone`} right={<Switch accessibilityLabel={bioTitle()} value={bio.saved} onValueChange={toggleBio} trackColor={{ true: C.gold, false: '#CFC4B2' }} thumbColor="#fff" />} /> : null}
        <Row icon="🗑" title="Delete account" danger sub="Deletes your login, details and points for good" onPress={remove} last />
      </View>
      {err ? <View style={{ marginTop: 10 }}><Note kind="bad">{err}</Note></View> : null}
    </>
  );
}

// Confirms the account's own phone number with an SMS code (only when Sparrow SMS is set up on the server).
function ConfirmPhone({ onDone }) {
  const { account, device } = useApp();
  const me = account.me;
  const [step, setStep] = useState(1);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const run = async (fn) => { setErr(''); setBusy(true); try { await fn(); } catch (e) { setErr(e.message); } setBusy(false); };
  const send = () => run(async () => { const r = await api.sendCode(me.phone, 'change'); setMsg(`We sent a 6-digit code to ${r.to}.`); setStep(2); });
  const check = () => run(async () => {
    const r = await api.verifyCode(me.phone, code.trim(), 'change');
    await api.changeEmail(r.ticket, device);
    Alert.alert('Phone confirmed', 'You can now use your points straight away in the app.');
    await onDone();
  });
  return (
    <>
      <Small style={{ marginBottom: 10 }}>We send a code to {me.phone}. With a confirmed phone you can use your points without showing them at the counter.</Small>
      {step === 1 ? <Button title={busy ? 'Sending…' : 'Send me a code'} onPress={send} disabled={busy} /> : (
        <>
          <Field label="The 6-digit code" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} autoComplete="one-time-code" textContentType="oneTimeCode" />
          <Button title={busy ? 'Checking…' : 'Confirm my phone'} onPress={check} disabled={busy} />
          <Link title="Send a new code" onPress={() => setStep(1)} />
        </>
      )}
      {msg && step === 2 ? <View style={{ marginTop: 10 }}><Note kind="ok">{msg}</Note></View> : null}
      {err ? <View style={{ marginTop: 10 }}><Note kind="bad">{err}</Note></View> : null}
    </>
  );
}

// A text link with a 44 pt tap area (iOS minimum), next build polish.
function Link({ title, onPress, style }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title} hitSlop={{ top: 6, bottom: 6 }} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
      <Text style={[s.link, { marginTop: 0 }, style]}>{title}</Text>
    </Pressable>
  );
}

// One line of the Me menu.
function Row({ icon, title, sub, onPress, right, danger, last }) {
  const inner = (
    <View style={[s.row, last && { borderBottomWidth: 0 }]}>
      <Text style={s.rowIcon} accessibilityElementsHidden importantForAccessibility="no">{icon}</Text>
      <View style={{ flex: 1 }}>
        <Text style={[s.rowText, danger && { color: C.bad }]}>{title}</Text>
        {sub ? <Small>{sub}</Small> : null}
      </View>
      {right !== undefined ? right : <Text style={s.chev}>›</Text>}
    </View>
  );
  return onPress ? <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title}>{inner}</Pressable> : inner;
}

/* ---------- not signed in ---------- */
// Version 2.0 (owner, 1 Dec 2026): sign in, create an account and forgot password on one page: a switch on top,
// "Forgot password?" under the password, and Google / Apple on both sides of the switch. Also used by the welcome
// screen when the app opens for the first time (`start` = 'in' | 'new').
// `bare` (Account and security > Forgot password, signed in): no Sign in | Create account switch, no Google / Apple.
export function SignedOut({ onDone, start = 'in', bare, prefill }) {
  const { cfg, signedIn, content } = useApp();
  const viaSms = Boolean(cfg && cfg.sms);
  // 13 Dec 2026 (owner: "for login, signup, password, use these codes"): with SMS on, Sign in and Create account are
  // one phone-number flow (a new number becomes an account); password and email stay one tap away ('pw', 'mail').
  const [mode, setMode] = useState(start); // in | new | reset | code | pw (password sign-in) | mail (email sign-up)
  const phoneFirst = viaSms && (mode === 'in' || mode === 'new' || mode === 'code');
  const [isNew, setIsNew] = useState(false);
  const newMail = (mode === 'new' && !viaSms) || mode === 'mail';
  const [step, setStep] = useState(1);
  const [id, setId] = useState('');
  const [pw, setPw] = useState('');
  const [to, setTo] = useState(prefill || '');
  const [code, setCode] = useState('');
  const [ticket, setTicket] = useState('');
  const [user, setUser] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [ref, setRef] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const toLabel = viaSms ? 'Email or phone number' : 'Email';
  const reset = (m) => { setMode(m); setStep(1); setErr(''); setMsg(''); setCode(''); setTicket(''); setPw(''); };
  // Android Back: one step back in Create account / Forgot password, then back to Sign in.
  React.useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (mode !== 'in' && step > 1) { setStep(step - 1); setErr(''); return true; }
      if (mode !== 'in') { reset('in'); return true; }
      return false;
    });
    return () => sub.remove();
  }, [mode, step]); // eslint-disable-line react-hooks/exhaustive-deps
  const run = async (fn) => { setErr(''); setMsg(''); setBusy(true); try { await fn(); } catch (e) { setErr(e.message); } setBusy(false); };
  const done = async (r) => { await askPermission(); await signedIn(r); if (onDone) onDone(); };

  const signIn = () => run(async () => {
    if (!id.trim() || !pw) throw new Error('Please enter your login ID and password.');
    await done(await api.signIn(id.trim(), pw));
  });
  const sendCode = (purpose) => run(async () => { if (!to.trim()) throw new Error(`Please enter your ${toLabel.toLowerCase()}.`); const r = await api.sendCode(to.trim(), purpose); setIsNew(Boolean(r.isNew)); setMsg(`We sent a 6-digit code to ${r.to}.`); setStep(2); });
  const sendPhone = () => run(async () => {
    const p = to.replace(/[\s-]/g, '');
    if (!/^(\+?977)?9[678]\d{8}$/.test(p)) throw new Error('Please enter your mobile number (98XXXXXXXX).');
    const r = await api.sendCode(p, 'login');
    setIsNew(Boolean(r.isNew)); setMsg(`We sent a 6-digit code by SMS to ${r.to}.`); setStep(2);
  });
  const check = (purpose) => run(async () => { const r = await api.verifyCode(to.trim(), code.trim(), purpose); setTicket(r.ticket); setMsg(''); setStep(3); });
  const create = () => run(async () => {
    if (!pw) throw new Error('Please choose a password.');
    const r = await api.register({ ticket, username: user.trim(), password: pw, name: name.trim(), phone: phone.trim(), ref: ref.trim() });
    if (r.refError) Alert.alert('Your account is ready', `The referral code was not added: ${r.refError} You can add it later under Refer friends.`);
    await done(r);
  });
  const newPw = () => run(async () => { if (!pw) throw new Error('Please choose a new password.'); await done(await api.resetPassword(ticket, pw)); });
  // Next build (7 Dec 2026): sign in with a code instead of the password (SMS to the account's phone, or email).
  const codeIn = () => run(async () => {
    const r = await api.verifyCode(to.replace(/[\s-]/g, ''), code.trim(), 'login');
    await done(await api.codeLogin(r.ticket, isNew ? { name: name.trim(), ref: ref.trim() } : null));
  });

  return (
    <View>
      {!bare ? <View style={s.switch}>
        {[['in', 'Sign in'], ['new', 'Create account']].map(([k, t]) => (
          <Pressable key={k} onPress={() => reset(k)} style={[s.swBtn, (mode === k || (k === 'in' && ['reset', 'code', 'pw'].includes(mode)) || (k === 'new' && mode === 'mail')) && s.swOn]} accessibilityRole="tab" accessibilityState={{ selected: mode === k }}>
            <Text style={[s.swT, (mode === k || (k === 'in' && ['reset', 'code', 'pw'].includes(mode)) || (k === 'new' && mode === 'mail')) && { color: C.ink }]}>{t}</Text>
          </Pressable>
        ))}
      </View> : null}
      {mode === 'reset' && !bare ? <Text style={[s.swT, { color: C.ink, marginBottom: 10 }]}>Forgot password</Text> : null}

      {phoneFirst && step === 1 ? (
        <>
          <Field label="Mobile number" value={to} onChangeText={setTo} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" maxLength={20} placeholder="98XXXXXXXX" hint={mode === 'new' ? 'We text you a 6-digit code. Your number is your account.' : 'We text you a 6-digit code. New here? The same code makes your account.'} />
          <Button title={busy ? 'Sending…' : 'Send me a code'} onPress={sendPhone} disabled={busy} />
        </>
      ) : null}
      {phoneFirst && step === 2 ? (
        <>
          <Field label="The 6-digit code" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} autoComplete="one-time-code" textContentType="oneTimeCode" />
          {isNew ? <Field label="Your name (optional)" value={name} onChangeText={setName} maxLength={80} /> : null}
          {isNew && (!content || !content.referral || content.referral.on !== false) ? <Field label="Friend's referral code (optional)" value={ref} onChangeText={(v) => setRef(v.toUpperCase())} autoCapitalize="characters" maxLength={12} placeholder="PM…" hint="Rs. 100 off your first order." /> : null}
          <Button title={busy ? 'Signing in…' : isNew ? 'Create my account' : 'Sign in'} onPress={codeIn} disabled={busy} />
          <Link title="Send a new code" onPress={() => setStep(1)} />
        </>
      ) : null}
      {phoneFirst ? <Link title={mode === 'new' ? 'Use my email instead' : 'Sign in with a password or email'} onPress={() => reset(mode === 'new' ? 'mail' : 'pw')} /> : null}

      {(mode === 'in' && !viaSms) || mode === 'pw' ? (
        <>
          <Field label="Login ID, email or phone" value={id} onChangeText={setId} autoCapitalize="none" autoComplete="username" textContentType="username" maxLength={120} />
          <Field label="Password" value={pw} onChangeText={setPw} secure autoComplete="password" textContentType="password" maxLength={200} />
          <Button title={busy ? 'Signing in…' : 'Sign in'} onPress={signIn} disabled={busy} />
          <Link title="Forgot password?" onPress={() => reset('reset')} />
          {viaSms ? <Link title="Sign in with a code by SMS instead" onPress={() => reset('in')} /> : null}
        </>
      ) : null}
      {mode === 'code' && !viaSms ? <Text style={[s.swT, { color: C.ink, marginBottom: 10 }]}>Sign in with a code</Text> : null}
      {mode === 'code' && !viaSms && step === 1 ? (
        <>
          <Field label="Phone number or email" value={to} onChangeText={setTo} autoCapitalize="none" keyboardType="email-address" maxLength={120} placeholder="98XXXXXXXX" hint="The phone number or email of your account. We send a 6-digit code." />
          <Button title={busy ? 'Sending…' : 'Send the code'} onPress={() => sendCode('login')} disabled={busy} />
        </>
      ) : null}
      {mode === 'code' && !viaSms && step === 2 ? (
        <>
          <Field label="The 6-digit code" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} autoComplete="one-time-code" textContentType="oneTimeCode" />
          <Button title={busy ? 'Signing in…' : 'Sign in'} onPress={codeIn} disabled={busy} />
          <Link title="Send a new code" onPress={() => setStep(1)} />
        </>
      ) : null}
      {mode === 'code' && !viaSms ? <Link title="Sign in with my password" onPress={() => reset('in')} /> : null}

      {(newMail || mode === 'reset') && step === 1 ? (
        <>
          <Field label={mode === 'mail' ? 'Email' : toLabel} value={to} onChangeText={setTo} autoCapitalize="none" keyboardType="email-address" autoComplete="email" maxLength={120} hint={newMail ? 'We send a code to check it is yours.' : 'We send a code so you can choose a new password.'} />
          <Button title={busy ? 'Sending…' : 'Send the code'} onPress={() => sendCode(newMail ? 'signup' : 'reset')} disabled={busy} />
        </>
      ) : null}
      {(newMail || mode === 'reset') && step === 2 ? (
        <>
          <Field label="The 6-digit code" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} autoComplete="one-time-code" textContentType="oneTimeCode" />
          <Button title={busy ? 'Checking…' : 'Check the code'} onPress={() => check(newMail ? 'signup' : 'reset')} disabled={busy} />
          <Link title="Send a new code" onPress={() => setStep(1)} />
        </>
      ) : null}
      {newMail && step === 3 ? (
        <>
          <Field label="Login ID (optional)" value={user} onChangeText={setUser} autoCapitalize="none" maxLength={60} hint="Any name you like. You can also sign in with your email." />
          <Field label="Password" value={pw} onChangeText={setPw} secure autoComplete="new-password" textContentType="newPassword" maxLength={200} hint="At least 4 characters." />
          <Field label="Your name (optional)" value={name} onChangeText={setName} maxLength={80} />
          <Field label="Phone (for your points)" value={phone} onChangeText={setPhone} keyboardType="phone-pad" maxLength={20} placeholder="98XXXXXXXX" />
          {!content || !content.referral || content.referral.on !== false ? <Field label="Friend's referral code (optional)" value={ref} onChangeText={(v) => setRef(v.toUpperCase())} autoCapitalize="characters" maxLength={12} placeholder="PM…" hint="Rs. 100 off your first order." /> : null}
          <Button title={busy ? 'Creating…' : 'Create my account'} onPress={create} disabled={busy} />
        </>
      ) : null}
      {mode === 'reset' && step === 3 ? (
        <>
          <Field label="New password" value={pw} onChangeText={setPw} secure autoComplete="new-password" textContentType="newPassword" maxLength={200} hint="At least 4 characters." />
          <Button title={busy ? 'Saving…' : 'Save and sign in'} onPress={newPw} disabled={busy} />
        </>
      ) : null}

      {msg ? <View style={{ marginTop: 10 }}><Note kind="ok">{msg}</Note></View> : null}
      {err ? <View style={{ marginTop: 10 }}><Note kind="bad">{err}</Note></View> : null}
      {!bare && (mode === 'in' || mode === 'pw' || ((mode === 'new' || mode === 'mail') && step === 1)) ? <OtherSignIn onDone={done} setErr={setErr} /> : null}
    </View>
  );
}

// Sign in with Apple (iPhone) and Google (when the cafe's Google app clients are set up).
function OtherSignIn({ onDone, setErr }) {
  const { cfg } = useApp();
  const [apple, setApple] = useState(false);
  React.useEffect(() => { if (Platform.OS === 'ios') AppleAuthentication.isAvailableAsync().then(setApple).catch(() => {}); }, []);
  const g = cfg && cfg.googleApp;
  const gOk = Google && g && (Platform.OS === 'ios' ? g.ios : Platform.OS === 'android' ? g.android : g.web);
  if (!(apple && cfg && cfg.apple) && !gOk) return null;
  const appleIn = async () => {
    setErr('');
    try {
      const r = await AppleAuthentication.signInAsync({ requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL] });
      const n = r.fullName || {};
      await onDone(await api.appleSignIn({ identityToken: r.identityToken, givenName: n.givenName || '', familyName: n.familyName || '' }));
    } catch (e) { if (e.code !== 'ERR_REQUEST_CANCELED') setErr(e.message || 'Sign in with Apple did not work. Please try again.'); }
  };
  return (
    <View style={{ marginTop: 16, gap: 10 }}>
      <Small style={{ textAlign: 'center' }}>or</Small>
      {apple && cfg && cfg.apple ? (
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
          buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
          cornerRadius={999}
          style={{ height: 48 }}
          onPress={appleIn}
        />
      ) : null}
      {gOk ? <GoogleButton ids={g} onDone={onDone} setErr={setErr} /> : null}
    </View>
  );
}

function GoogleButton({ ids, onDone, setErr }) {
  const [req, res, prompt] = Google.useIdTokenAuthRequest({ iosClientId: ids.ios || undefined, androidClientId: ids.android || undefined, webClientId: ids.web || undefined });
  React.useEffect(() => {
    if (!res) return;
    if (res.type === 'success') {
      const t = (res.params && res.params.id_token) || (res.authentication && res.authentication.idToken);
      if (t) api.googleSignIn(t).then(onDone).catch((e) => setErr(e.message));
    } else if (res.type === 'error') setErr('Google sign-in did not work. Please try again.');
  }, [res]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Button kind="line" icon="G" title="Sign in with Google" disabled={!req} onPress={() => prompt()} />;
}

/* ---------- signed in: a header card and a short menu; each line opens its own sheet ---------- */
function SignedIn({ go, openChat, refresh, bio, setBio, open, setOpen }) {
  const { account, signOut, cfg, device, setProfile, signedIn, custToken, setAccount, content } = useApp();
  const refOn = !content || !content.referral || content.referral.on !== false;
  const me = account.me;
  const p = account.points;
  const L = (cfg && cfg.loyalty) || {};
  const [err, setErr] = useState('');
  const close = () => { setOpen(''); setErr(''); };
  const out = () => {
    const text = bio.saved ? `Next time you can sign in with ${bioName()}.` : 'You can sign in again any time.';
    if (Platform.OS === 'web') { if (window.confirm(`Sign out? ${text}`)) signOut(); return; } // eslint-disable-line no-alert
    Alert.alert('Sign out?', text, [{ text: 'Stay signed in', style: 'cancel' }, { text: 'Sign out', onPress: () => signOut() }]);
  };
  const initial = (me.name || me.username || me.email || '?').trim().charAt(0).toUpperCase();
  const [photoBusy, setPhotoBusy] = useState(false);
  // Profile photo (version 16): take one or choose one; made small (square, 512 px) before it is sent.
  const pickPhoto = async (camera) => {
    setErr('');
    try {
      const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : { granted: true };
      if (!perm.granted) { setErr('Please allow the camera in the phone settings, or choose a photo instead.'); return; }
      const opts = { mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7 };
      const r = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
      if (r.canceled || !r.assets || !r.assets[0]) return;
      setPhotoBusy(true);
      let uri = r.assets[0].uri;
      try { const x = await manipulateAsync(uri, [{ resize: { width: 512 } }], { compress: 0.8, format: SaveFormat.JPEG }); uri = x.uri; } catch (e) { /* send as it is */ }
      const photo = await api.uploadProfilePhoto(uri);
      setAccount((a) => (a && a.me ? { ...a, me: { ...a.me, photo } } : a));
    } catch (e) { setErr(e.message || 'The photo could not be saved.'); }
    setPhotoBusy(false);
  };
  const photoMenu = () => {
    const removeIt = async () => { try { await api.removeProfilePhoto(); setAccount((a) => (a && a.me ? { ...a, me: { ...a.me, photo: '' } } : a)); } catch (e) { setErr(e.message); } };
    if (Platform.OS === 'web') { pickPhoto(false); return; }
    Alert.alert('Profile photo', '', [
      { text: 'Take a photo', onPress: () => pickPhoto(true) },
      { text: 'Choose a photo', onPress: () => pickPhoto(false) },
      ...(me.photo ? [{ text: 'Remove the photo', style: 'destructive', onPress: removeIt }] : []),
      { text: 'Cancel', style: 'cancel' },
    ]);
  };
  return (
    <>
      <Pressable onPress={() => setOpen('details')} style={s.head} accessibilityRole="button" accessibilityLabel={`My details: ${me.name || ''}`}>
        <Pressable onPress={photoMenu} accessibilityRole="button" accessibilityLabel={me.photo ? 'Change profile photo' : 'Add a profile photo'}>
          <View style={s.avatar}>{me.photo ? <Image source={{ uri: api.imageUrl(me.photo) }} style={s.avatarPic} /> : <Text style={s.avatarText}>{initial}</Text>}</View>
          <View style={s.cam}><Text style={{ fontSize: 12 }}>{photoBusy ? '…' : '📷'}</Text></View>
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={s.headName} numberOfLines={1}>{me.name || me.username || 'My account'}</Text>
          <Small>{me.phone ? `📞 ${me.phone}` : me.email || 'Add your phone number'}</Small>
          {cfg && cfg.points && p ? <View style={s.pill}><Text style={s.pillText}>✦ {p.balance} points</Text></View> : null}
        </View>
        <Text style={s.chev}>›</Text>
      </Pressable>

      <View style={s.list}>
        {(() => {
          // The rows in the owner's order (admin: "App: order of the Me page"); Sign out stays at the bottom.
          const list = meRows(content, true).map((r) => {
            const t = r.label;
            if (r.id === 'orders') return <Row key={r.id} icon="🧾" title={t} onPress={() => go('orders')} />;
            if (r.id === 'points') return cfg && cfg.points ? <Row key={r.id} icon="🎁" title={t} sub={p ? `${p.balance} points · ${rs(p.balance * (Number(L.rupeesPerPoint) || 1))} off` : null} onPress={() => setOpen('points')} /> : null;
            if (r.id === 'addresses') return <Row key={r.id} icon="📍" title={t} onPress={() => setOpen('addresses')} />;
            if (r.id === 'refer') return refOn ? <Row key={r.id} icon="🤝" title={t} sub={`Friends get ${rs((content && content.referral && content.referral.welcome) || 100)} off, you get points`} onPress={() => setOpen('refer')} /> : null;
            if (r.id === 'help') return <Row key={r.id} icon="💬" title={t} onPress={() => openChat(null)} />;
            if (r.id === 'faq') return faqOn(content) ? <Row key={r.id} icon="❓" title={t} onPress={() => setOpen('faq')} /> : null;
            if (r.id === 'security') return <Row key={r.id} icon="🔒" title={t} sub="Password, quick sign-in, delete account" onPress={() => setOpen('security')} />;
            if (r.id === 'settings') return <Row key={r.id} icon="⚙️" title={t} onPress={() => setOpen('settings')} />;
            if (r.id === 'privacy') return <Row key={r.id} icon="📄" title={t} onPress={() => Linking.openURL(`${api.BASE}/privacy`)} />;
            return null;
          }).filter(Boolean);
          return list.map((el, i) => (i === list.length - 1 ? React.cloneElement(el, { last: true }) : el));
        })()}
      </View>
      {err ? <View style={{ marginTop: 10 }}><Note kind="bad">{err}</Note></View> : null}
      <Pressable onPress={out} style={s.logout} accessibilityRole="button"><Text style={{ fontSize: 18 }}>↪</Text><Text style={s.logoutText}>Sign out</Text></Pressable>

      <Sheet open={open === 'details'} onClose={close} title="My details"><Details refresh={refresh} /></Sheet>
      <Sheet open={open === 'points'} onClose={close} title={L.title || 'Pick Me points'}><PointsPage onAction={(to) => { if (to === 'menu') { close(); go('menu'); } else setOpen(to); }} /></Sheet>
      <Sheet open={open === 'addresses'} onClose={close} title="Delivery addresses"><Addresses /></Sheet>
      <Sheet open={open === 'security'} onClose={close} title="Account and security"><Security bio={bio} setBio={setBio} onDone={close} /></Sheet>
      <Sheet open={open === 'faq'} onClose={close} title={faqTitle(content)}><Faq onChat={() => { close(); openChat(null); }} /></Sheet>
      <Sheet open={open === 'settings'} onClose={close} title="App settings"><AppSettings onUpdates={() => setOpen('updates')} /></Sheet>
      <Sheet open={open === 'refer'} onClose={close} title={(content && content.referral && content.referral.title) || 'Refer friends'}><ReferSheet /></Sheet>
      <Sheet open={open === 'updates'} onClose={close} title="Check for updates"><UpdateSheet /></Sheet>
    </>
  );
}

// Name, phone and the birthday (set once).
function Details({ refresh }) {
  const { account, cfg, device, setProfile } = useApp();
  const me = account.me;
  const L = (cfg && cfg.loyalty) || {};
  const [name, setName] = useState(me.name);
  const [phone, setPhone] = useState(me.phone);
  const [bm, setBm] = useState(0);
  const [bd, setBd] = useState(0);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const run = async (what, fn) => { setErr(''); setMsg(''); setBusy(what); try { await fn(); } catch (e) { setErr(e.message); } setBusy(''); };
  const save = () => run('details', async () => {
    await api.updateMe({ name: name.trim(), phone: phone.trim(), device });
    setProfile((x) => ({ ...x, name: name.trim() || x.name, phone: phone.trim() || x.phone }));
    await refresh(); setMsg('Saved.');
  });
  const saveBirthday = () => run('birthday', async () => {
    if (!bm || !bd) throw new Error('Please choose the month and the day.');
    await api.updateMe({ birthday: `${String(bm).padStart(2, '0')}-${String(bd).padStart(2, '0')}`, device });
    await refresh(); setMsg('Birthday saved. Happy early birthday!');
  });
  return (
    <>
      <Small style={{ marginBottom: 10 }}>Signed in as {me.username || me.email || me.phone}{me.email && me.username ? ` (${me.email})` : ''}</Small>
      <Field label="Name" value={name} onChangeText={setName} maxLength={80} />
      <Field label={`Phone${me.phone && me.phoneVerified ? ' (confirmed)' : ''}`} value={phone} onChangeText={setPhone} keyboardType="phone-pad" maxLength={20} />
      <Button title={busy === 'details' ? 'Saving…' : 'Save'} onPress={save} disabled={Boolean(busy)} />
      {!me.birthday && cfg && cfg.points ? (
        <View style={{ marginTop: 20 }}>
          <Text style={s.h}>My birthday</Text>
          <Small style={{ marginBottom: 8 }}>Get {L.birthdayPoints || 100} points in your birthday week. You can set it once.</Small>
          <View style={s.wrap}>{MONTHS.map((m, i) => <Chip key={m} text={m} on={bm === i + 1} onPress={() => setBm(i + 1)} />)}</View>
          {bm ? <View style={[s.wrap, { marginTop: 10 }]}>{Array.from({ length: [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][bm - 1] }, (_, i) => <Chip key={i} text={String(i + 1)} on={bd === i + 1} onPress={() => setBd(i + 1)} style={{ minWidth: 46 }} />)}</View> : null}
          <Button kind="soft" title={busy === 'birthday' ? 'Saving…' : 'Save my birthday'} onPress={saveBirthday} disabled={Boolean(busy)} style={{ marginTop: 12 }} />
        </View>
      ) : me.birthday ? <Small style={{ marginTop: 14 }}>Birthday: {Number(me.birthday.slice(3))} {MONTHS[Number(me.birthday.slice(0, 2)) - 1]}</Small> : null}
      {msg ? <View style={{ marginTop: 10 }}><Note kind="ok">{msg}</Note></View> : null}
      {err ? <View style={{ marginTop: 10 }}><Note kind="bad">{err}</Note></View> : null}
    </>
  );
}

function Password({ onDone }) {
  const { account, device, signedIn } = useApp();
  const me = account.me;
  const [cur, setCur] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const save = async () => {
    setErr('');
    if (!pw) { setErr('Please choose a new password.'); return; }
    setBusy(true);
    try {
      const r = await api.updateMe({ current: cur, password: pw, device });
      // The new password signs out other phones; this one gets a new sign-in.
      if (r && r.token) { await bioUpdate(r.token); await signedIn({ token: r.token }); }
      Alert.alert('Password changed', 'Other phones signed in to this account are signed out.');
      onDone();
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  return (
    <>
      {me.hasPassword ? <Field label="Current password" value={cur} onChangeText={setCur} secure autoComplete="password" maxLength={200} /> : null}
      <Field label="New password" value={pw} onChangeText={setPw} secure autoComplete="new-password" textContentType="newPassword" maxLength={200} hint="At least 4 characters." />
      <Button title={busy ? 'Saving…' : 'Save password'} onPress={save} disabled={busy} />
      {err ? <View style={{ marginTop: 10 }}><Note kind="bad">{err}</Note></View> : null}
    </>
  );
}

// Several delivery addresses, each with a short name (Home, Office...). Kept on the account, or on this phone for guests.
function Addresses() {
  const { addresses, saveAddresses, content } = useApp();
  const [edit, setEdit] = useState(null); // { id, label, text, lat, lng } being added or changed
  const [err, setErr] = useState('');
  const [map, setMap] = useState(false); // next build: the map pin (the same picker as checkout)
  const pinOn = !content || !content.features || content.features.mapPin !== false;
  const put = async (list) => { setErr(''); try { await saveAddresses(list); } catch (e) { setErr(e.message); } };
  const save = async () => {
    if (!edit.text.trim()) { setErr('Please write the address.'); return; }
    const a = { ...edit, label: edit.label.trim(), text: edit.text.trim() };
    if (!(Number.isFinite(a.lat) && Number.isFinite(a.lng))) { delete a.lat; delete a.lng; }
    await put(addresses.some((x) => x.id === a.id) ? addresses.map((x) => (x.id === a.id ? a : x)) : [...addresses, a].slice(0, 10));
    setEdit(null);
  };
  const del = (a) => {
    const go2 = () => put(addresses.filter((x) => x.id !== a.id));
    if (Platform.OS === 'web') { if (window.confirm('Delete this address?')) go2(); return; } // eslint-disable-line no-alert
    Alert.alert('Delete this address?', a.text, [{ text: 'Keep', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: go2 }]);
  };
  if (edit) {
    return (
      <>
        <Text style={s.h}>Name of this address</Text>
        <View style={[s.wrap, { marginBottom: 10 }]}>{['Home', 'Office', 'Other'].map((t) => <Chip key={t} text={t} on={edit.label === t} onPress={() => setEdit({ ...edit, label: t })} />)}</View>
        <Field label="Or your own name for it" value={edit.label} onChangeText={(v) => setEdit({ ...edit, label: v })} maxLength={40} />
        {pinOn ? (
          <View style={{ marginBottom: 12 }}>
            <Button kind="soft" icon="📍" title={Number.isFinite(edit.lat) ? 'Pinned on the map · change' : 'Pin it on the map'} onPress={() => setMap(true)} />
            {Number.isFinite(edit.lat) ? <Link title="Remove the pin" onPress={() => setEdit({ ...edit, lat: undefined, lng: undefined })} /> : <Small style={{ marginTop: 6 }}>The pin takes the rider to your door.</Small>}
          </View>
        ) : null}
        <Field label="Address and landmark" value={edit.text} onChangeText={(v) => setEdit({ ...edit, text: v })} placeholder="Tole, landmark, ward, house colour" multiline maxLength={300} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button kind="soft" title="Cancel" style={{ flex: 1 }} onPress={() => { setEdit(null); setErr(''); }} />
          <Button title="Save address" style={{ flex: 1 }} onPress={save} />
        </View>
        {err ? <View style={{ marginTop: 10 }}><Note kind="bad">{err}</Note></View> : null}
        <MapPicker open={map} onClose={() => setMap(false)} content={content} start={Number.isFinite(edit.lat) ? { lat: edit.lat, lng: edit.lng } : null}
          onPick={(pt) => { setEdit((e) => ({ ...e, lat: pt.lat, lng: pt.lng })); setMap(false); }} />
      </>
    );
  }
  return (
    <>
      {!addresses.length ? <View style={{ marginBottom: 4 }}><Text style={s.emptyH}>No saved addresses yet</Text><Small>Save your home or office once and choose it at checkout in one tap.</Small></View> : null}
      {addresses.map((a, i) => (
        <View key={a.id} style={s.addr}>
          <View style={{ flex: 1 }}>
            <Text style={s.rowText}>{a.label || `Address ${i + 1}`}{i === 0 ? '  ·  used first' : ''}</Text>
            <Small>{a.text}</Small>
            {Number.isFinite(a.lat) ? <Small style={{ color: C.goldDark }}>📍 Pinned on the map</Small> : null}
          </View>
          <Pressable onPress={() => setEdit({ ...a, label: a.label || '' })} style={s.mini} accessibilityLabel="Change this address"><Text style={s.miniText}>Edit</Text></Pressable>
          <Pressable onPress={() => del(a)} style={s.mini} accessibilityLabel="Delete this address"><Text style={[s.miniText, { color: C.bad }]}>Delete</Text></Pressable>
        </View>
      ))}
      {addresses.length < 10 ? <Button kind={addresses.length ? 'soft' : 'main'} icon="＋" title="Add an address" onPress={() => setEdit({ id: Math.random().toString(36).slice(2, 10), label: addresses.length ? '' : 'Home', text: '' })} style={{ marginTop: 6 }} /> : null}
      {err ? <View style={{ marginTop: 10 }}><Note kind="bad">{err}</Note></View> : null}
    </>
  );
}

// Points by phone number, for guests without an account.
function GuestPoints() {
  const { profile, device, cfg, content } = useApp();
  const [phone, setPhone] = useState(profile.phone || '');
  const [r, setR] = useState(null);
  const [err, setErr] = useState('');
  const L = (cfg && cfg.loyalty) || {};
  const look = async () => { setErr(''); try { setR(await api.lookup(phone.trim(), device)); } catch (e) { setErr(e.message); } };
  return (
    <View>
      <Small style={{ marginBottom: 8 }}>{L.text || 'Every order gives you points back.'} Check the points of the phone number you order with.</Small>
      <Field label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" maxLength={20} placeholder="98XXXXXXXX" />
      <Button kind="soft" title="Check my points" onPress={look} />
      {r ? <View style={{ marginTop: 10 }}><Note kind="ok">{r.points ? `${r.points.balance} points (${rs(r.points.balance * (Number(L.rupeesPerPoint) || 1))} off).` : 'No points yet for this number on this phone. Order with it, or create an account.'}</Note></View> : null}
      {err ? <View style={{ marginTop: 10 }}><Note kind="bad">{err}</Note></View> : null}
      <View style={{ marginTop: 16 }}>
        <Text style={s.h}>How points work</Text>
        {pointsRules(content, cfg).map((x, i) => <View key={i} style={s.rule}><Text style={s.ruleDot}>✦</Text><Body style={{ flex: 1 }}>{x}</Body></View>)}
      </View>
    </View>
  );
}

// "Offers and news" notifications (version 16): off until the customer switches them on (Apple and Google need the yes).
function OffersRow() {
  const { offers, setOffers } = useApp();
  if (Platform.OS === 'web') return null;
  const flip = async (v) => { if (v && !(await askPermission())) { Alert.alert('Notifications are off', 'Please allow notifications for Pick Me Cafe in the phone settings first.'); return; } setOffers(v); };
  return <Row icon="📣" title="Offers and news" sub="At most 2 a week" right={<Switch accessibilityLabel="Offers and news" value={offers} onValueChange={flip} trackColor={{ true: C.gold, false: '#CFC4B2' }} thumbColor="#fff" />} />;
}

// The Christmas look for this phone only (14 Dec 2026, owner: customers can turn it off in their own app). Shown while
// the cafe has a Christmas look on; off here = this app shows the normal look, whatever the cafe chose.
function XmasRow() {
  const { content } = useApp();
  const on = useXmasMine();
  if (!xmasLook(content)) return null;
  return <Row icon="🎄" title="Christmas look" sub="Snow, the garland and Santa's sleigh" right={<Switch accessibilityLabel="Christmas look" testID="xmas-switch" value={on} onValueChange={setXmasMine} trackColor={{ true: C.gold, false: '#CFC4B2' }} thumbColor="#fff" />} />;
}

// Vibration on every tap, for the whole app (kept on this phone).
function VibeRow() {
  const [on, setOn] = useState(vibeOn());
  if (Platform.OS === 'web') return null;
  return <Row icon="📳" title="Vibration" sub="A short buzz on every tap" right={<Switch accessibilityLabel="Vibration" value={on} onValueChange={(v) => { setOn(v); setVibe(v); }} trackColor={{ true: C.gold, false: '#CFC4B2' }} thumbColor="#fff" />} />;
}

const s = StyleSheet.create({
  list: { backgroundColor: C.card, borderRadius: 22, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 15, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: C.line },
  rowIcon: { fontSize: 20, width: 28, textAlign: 'center' },
  rowText: { color: C.brown, fontSize: 16, fontWeight: '600' },
  chev: { color: C.muted, fontSize: 26, marginTop: -2 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: C.card, borderRadius: 22, borderWidth: 1, borderColor: C.line, padding: 16, marginBottom: 14 },
  avatar: { width: 66, height: 66, borderRadius: 33, backgroundColor: C.goldSoft, borderWidth: 2, borderColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: SERIF, fontSize: 28, color: C.goldDark },
  avatarPic: { width: 62, height: 62, borderRadius: 31 },
  cam: { position: 'absolute', right: -2, bottom: -2, width: 24, height: 24, borderRadius: 12, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  headName: { fontFamily: SERIF, color: C.brown, fontSize: 22 },
  pill: { alignSelf: 'flex-start', backgroundColor: C.gold, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5, marginTop: 8 },
  pillText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  logout: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.badSoft, borderRadius: 18, paddingVertical: 16, paddingHorizontal: 18, marginTop: 14 },
  logoutText: { color: C.bad, fontSize: 16, fontWeight: '700' },
  addr: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line },
  mini: { paddingHorizontal: 10, paddingVertical: 8 },
  miniText: { color: C.goldDark, fontWeight: '700' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  link: { color: C.goldDark, fontWeight: '600', marginTop: 10 },
  switch: { flexDirection: 'row', backgroundColor: 'rgba(0,0,0,0.06)', borderRadius: 999, padding: 4, marginBottom: 16 },
  swBtn: { flex: 1, minHeight: 40, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  swOn: { backgroundColor: '#fff', shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: 2 },
  swT: { color: C.muted, fontWeight: '700', fontSize: 15 },
  h: { color: C.muted, fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase', marginBottom: 8 },
  big: { fontFamily: SERIF, fontSize: 34, color: C.brown },
  ptsTop: { backgroundColor: C.goldSoft, borderRadius: 18, borderCurve: 'continuous', padding: 16 },
  histRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line },
  histWhat: { color: C.brown, fontSize: 15, fontWeight: '600' },
  histN: { fontSize: 16, fontWeight: '800', minWidth: 54, textAlign: 'right', fontVariant: ['tabular-nums'] },
  emptyH: { color: C.brown, fontSize: 17, fontWeight: '700', marginBottom: 4 },
  rule: { flexDirection: 'row', gap: 10, marginBottom: 8, alignItems: 'flex-start' },
  ruleDot: { color: C.gold, fontSize: 14, marginTop: 3 },
  faq: { paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: C.line },
});
