// Version 2.0.1 (owner, 3 Dec 2026): "put a small icon in home which opens fonepay qr when pressed for general purpose".
// The cafe's Fonepay QR (Edit website > Payment QR codes) full screen, at full brightness, for any payment at the
// counter. The screen's brightness goes back to what it was when it closes.
import React, { useEffect, useState } from 'react';
import { View, Text, Image, Modal } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { qrBright } from './bright';
import * as api from './api';
import { C } from './theme';
import { Btn, Small } from './ui';

export default function PayQr({ open, onClose }) {
  const inset = useSafeAreaInsets();
  const [qr, setQr] = useState(undefined); // undefined: loading; null: no QR on the website
  useEffect(() => {
    if (!open) return;
    api.content().then((c) => { const f = (c && c.payment && c.payment.fonepay) || {}; setQr(f.enabled !== false && f.qr ? { url: f.qr, name: f.name || 'Fonepay', account: f.account || '' } : null); }).catch(() => setQr(null));
  }, [open]);
  // Full brightness while the QR shows; the phone's own brightness again when it closes (bright.js).
  useEffect(() => { if (!open) return undefined; qrBright(true); return () => qrBright(false); }, [open]);
  return (
    <Modal visible={open} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: '#fff', paddingTop: inset.top + 14, paddingBottom: inset.bottom + 14, paddingHorizontal: 18 }}>
        <Text style={{ textAlign: 'center', fontSize: 22, fontWeight: '800', color: C.ink }}>Pick Me Cafe</Text>
        <Text style={{ textAlign: 'center', fontSize: 15, color: C.muted, marginTop: 2 }}>{qr ? `${qr.name}${qr.account ? ` · ${qr.account}` : ''}` : 'Fonepay'}</Text>
        <View style={{ flex: 1, justifyContent: 'center', marginVertical: 12 }}>
          {qr ? <Image testID="payqr-img" source={{ uri: api.imageUrl(qr.url) }} style={{ width: '100%', height: '100%' }} resizeMode="contain" accessibilityLabel="Fonepay QR code" /> : null}
          {qr === null ? <Small style={{ textAlign: 'center' }}>There is no Fonepay QR on the website yet. The owner adds it in Edit website › Payment QR codes.</Small> : null}
        </View>
        <Small style={{ textAlign: 'center', marginBottom: 10 }}>The customer scans this with any bank or wallet app. Check their phone shows the payment was successful.</Small>
        <Btn testID="payqr-close" kind="dark" title="Close" onPress={onClose} />
      </View>
    </Modal>
  );
}
