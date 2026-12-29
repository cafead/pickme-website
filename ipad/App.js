import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StatusBar, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import { Image } from 'expo-image';
import { CormorantGaramond_600SemiBold } from '@expo-google-fonts/cormorant-garamond/600SemiBold';
import { CormorantGaramond_500Medium_Italic } from '@expo-google-fonts/cormorant-garamond/500Medium_Italic';
import { S, ThemeProvider, useC } from './src/core/theme';
import { SessionProvider, useSession } from './src/core/session';
import { CoverProvider, useLock } from './src/core/lock';
import { appear } from './src/core/motion';
import { Guard, watch } from './src/core/crash';
import { whenRefused } from './src/core/outbox';
import { saveNote } from './src/core/notes';
import { Btn, Card, Empty, Field, IconBtn, Txt, Icons as I, toast } from './src/ui';
import Shell from './src/nav';

SplashScreen.preventAutoHideAsync().catch(() => {});
watch();
// Something written without internet that the cafe's server does not take: she is told, and the words wait in her notes.
whenRefused((r, why) => {
  if (r.body.kind === 'crash') return;
  const words = [r.body.title, r.body.text].filter(Boolean).join('\n');
  if (words) saveNote({ title: 'This could not be sent', text: `${words}\n\n${why}` });
  toast(words ? `Something you wrote could not be sent: ${why} The words are in your notes.` : `One change could not be sent: ${why}`, 'bad');
});

// In the button's gold: two golds side by side look like a mistake.
const Mark = ({ size }) => { const C = useC(); return <Image source={require('./assets/logo.png')} tintColor={C.goldFill} style={{ width: size, height: size }} contentFit="contain" accessibilityLabel="Pick Me" />; };

function SignIn() {
  const C = useC();
  const { signIn, why } = useSession();
  const [id, setId] = useState('');
  const [pw, setPw] = useState('');
  const [see, setSee] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const second = React.useRef(null);
  // Lying down, the keyboard leaves less than half the iPad: the welcome steps aside so the Sign in button stays in sight.
  const [low, setLow] = useState(false);
  const list = React.useRef(null);
  const down = () => { if (low && list.current) list.current.scrollToEnd({ animated: false }); };
  const go = async () => {
    if (!pw) { setErr('Type the password of the website\'s admin page.'); return; }
    setBusy(true); setErr('');
    try { await signIn(id.trim(), pw); } catch (e) { setErr(e.message); setBusy(false); }
  };
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView ref={list} onLayout={(e) => setLow(e.nativeEvent.layout.height < 600)} onContentSizeChange={down} contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: low ? S.md : S.xl, gap: S.xl }} keyboardShouldPersistTaps="handled">
        {low ? null : <View style={{ alignItems: 'center', gap: S.md }}><Mark size={120} /><Txt t="title" accessibilityRole="header" center>Welcome to your cafe</Txt><Txt c="soft" center>Sign in once. After that, only your finger opens it.</Txt></View>}
        <Card pad={S.xl} style={{ width: 440, maxWidth: '100%', gap: S.lg }}>
          {why ? <Txt t="small" c="warn">{why}</Txt> : null}
          <Field label="Login ID" hint="Leave it empty for Arpana's own login" value={id} onChangeText={setId} autoCapitalize="none" autoCorrect={false} textContentType="username" autoComplete="username" returnKeyType="next" onSubmitEditing={() => second.current && second.current.focus()} testID="login-id" />
          <Field ref={second} label="Password" value={pw} onChangeText={(t) => { setPw(t); setErr(''); }} error={err} secureTextEntry={!see} autoCapitalize="none" autoCorrect={false} textContentType="password" autoComplete="current-password" returnKeyType="go" onSubmitEditing={go} testID="login-pw"
            right={<IconBtn icon={see ? I.EyeOff : I.Eye} label={see ? 'Hide the password' : 'Show the password'} onPress={() => setSee(!see)} />} />
          <Btn kind="main" title="Sign in" onPress={go} busy={busy} testID="login-go" />
        </Card>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
function Cover({ lock }) {
  const C = useC();
  return (
    <Animated.View entering={appear} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', gap: S.lg }}>
      <Mark size={150} />
      {lock.locked ? <><Txt t="title" center>Your cafe is waiting</Txt><Btn kind="main" icon={I.FingerprintPattern} title="Open" onPress={lock.open} testID="unlock" />{lock.note ? <Txt t="small" c="soft">{lock.note}</Txt> : null}</> : null}
    </Animated.View>
  );
}
function Inside() {
  const C = useC();
  const me = useSession();
  const lock = useLock(me.in);
  if (!me.ready) return <View style={{ flex: 1, backgroundColor: C.bg }} />;
  // Behind the lock nothing is drawn until the first opening; after that it stays as it was, only covered.
  const cover = lock.locked || lock.covered ? <Cover lock={lock} /> : null;
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <StatusBar barStyle={C.dark ? 'light-content' : 'dark-content'} />
      {!me.in ? <SignIn /> : <CoverProvider value={cover}><Behind locked={lock.locked}><Shell /></Behind></CoverProvider>}
      {cover}
    </View>
  );
}
function Behind({ locked, children }) {
  const [once, setOnce] = useState(!locked);
  useEffect(() => { if (!locked) setOnce(true); }, [locked]);
  return once ? <View style={{ flex: 1 }} accessibilityElementsHidden={locked} pointerEvents={locked ? 'none' : 'auto'}>{children}</View> : null;
}
export default function App() {
  const [ok, bad] = useFonts({ CormorantGaramond_600SemiBold, CormorantGaramond_500Medium_Italic });
  useEffect(() => { if (ok || bad) SplashScreen.hideAsync().catch(() => {}); }, [ok, bad]);
  if (!ok && !bad) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <Guard where="app" fallback={(again) => <Empty icon={I.TriangleAlert} title="The app had a problem" text="It has been reported by itself." action="Open it again" onAction={again} style={{ flex: 1, justifyContent: 'center' }} />}>
            <SessionProvider><Inside /></SessionProvider>
          </Guard>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
