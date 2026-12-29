// The first screen: the same logins as the website (Admin > Security). Staff and the driver type their login ID
// and password; the owner switches to "Owner" and types the owner password.
import React, { useRef, useState } from 'react';
import { View, Text, Image, Keyboard, KeyboardAvoidingView, ScrollView, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as api from './api';
import { useApp } from './store';
import { C, shadow, themed } from './theme';
import { Btn, Field, Rise, Press, Note } from './ui';

export default function Login() {
  const inset = useSafeAreaInsets();
  const { setSession } = useApp();
  const [owner, setOwner] = useState(false);
  const [id, setId] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [see, setSee] = useState(false); // show the password while typing it (a phone keyboard makes mistakes easy)
  const [err, setErr] = useState('');
  const pwBox = useRef(null); // the keyboard's Next key on the login ID goes to the password (on a small phone the keyboard hides it)
  const go = async () => {
    // 2.0.2: close the keyboard first. On an iPhone it stayed "open" behind the Counter after logging in with
    // the Go key, and the first tap there only closed it (3 Dec iPhone 17e test: "Other amount" needed two taps).
    Keyboard.dismiss();
    setErr('');
    if (!owner && !id.trim()) return setErr('Please type your login ID.');
    if (!pw) return setErr('Please type your password.');
    setBusy(true);
    try {
      const r = await api.login(owner ? '' : id.trim().toLowerCase(), pw);
      if (!r.token) throw new Error('The server gave no login. Please try again.');
      await setSession({ token: r.token, role: r.role, name: r.name, ...(r.second ? { second: true } : {}) });
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  return (
    <LinearGradient colors={['#1F1610', '#33241A']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1 }}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 22, paddingTop: inset.top + 30, paddingBottom: inset.bottom + 30 }} keyboardShouldPersistTaps="handled">
          <Rise style={{ alignItems: 'center', marginBottom: 26 }}>
            <View style={s.logo}><Image source={require('../assets/logo.png')} style={{ width: 84, height: 84 }} resizeMode="contain" /></View>
            <Text style={s.title}>Pick Me Cafe</Text>
            <Text style={s.sub}>Staff</Text>
          </Rise>
          <Rise delay={120} style={s.card}>
            <View style={s.seg}>
              {[[false, 'Staff or driver'], [true, 'Owner']].map(([v, t]) => (
                <Press key={t} accessibilityRole="button" testID={v ? 'login-owner' : 'login-staff'} onPress={() => { setOwner(v); setErr(''); }} style={[s.segBtn, owner === v && s.segOn]}><Text style={[s.segText, owner === v && { color: '#fff' }]}>{t}</Text></Press>
              ))}
            </View>
            {!owner ? <Field testID="login-id" label="Login ID" value={id} onChangeText={setId} autoCapitalize="none" autoCorrect={false} placeholder="your login ID" returnKeyType="next" blurOnSubmit={false} onSubmitEditing={() => pwBox.current && pwBox.current.focus()} /> : null}
            <Field testID="login-pw" inputRef={pwBox} label={owner ? 'Owner password' : 'Password'} value={pw} onChangeText={setPw} secureTextEntry={!see} autoCapitalize="none" autoCorrect={false} placeholder="••••••" onSubmitEditing={go} returnKeyType="go" />
            <Press testID="login-see" onPress={() => setSee((v) => !v)} style={{ alignSelf: 'flex-end', marginTop: -6, marginBottom: 10, minHeight: 40, justifyContent: 'center', paddingHorizontal: 6 }}><Text style={{ color: C.goldDark, fontWeight: '600', fontSize: 13 }}>{see ? 'Hide the password' : 'Show the password'}</Text></Press>
            {err ? <Note kind="bad" style={{ marginBottom: 12 }}>{err}</Note> : null}
            <Btn title="Log in" onPress={go} busy={busy} />
            <Text style={{ color: C.muted, fontSize: 12, textAlign: 'center', marginTop: 14, lineHeight: 17 }}>The same login as the cafe's website. Ask the owner if you do not have one.</Text>
          </Rise>
        </ScrollView>
      </KeyboardAvoidingView>
    </LinearGradient>
  );
}
const s = themed(() => ({
  logo: { width: 112, height: 112, borderRadius: 56, backgroundColor: '#FAF6EF', alignItems: 'center', justifyContent: 'center', ...shadow, elevation: 10 },
  title: { color: '#fff', fontSize: 30, fontWeight: '700', marginTop: 16, letterSpacing: -0.5 },
  sub: { color: '#D9BF86', fontSize: 14, fontWeight: '600', letterSpacing: 0, marginTop: 2 },
  card: { backgroundColor: C.bg, borderRadius: 20, padding: 20, ...shadow, elevation: 12 },
  seg: { flexDirection: 'row', backgroundColor: C.soft2, borderRadius: 14, padding: 4, marginBottom: 16 },
  segBtn: { flex: 1, minHeight: 40, justifyContent: 'center', borderRadius: 8, alignItems: 'center' },
  segOn: { backgroundColor: C.dark },
  segText: { fontWeight: '600', color: C.muted, fontSize: 14 },
}));
