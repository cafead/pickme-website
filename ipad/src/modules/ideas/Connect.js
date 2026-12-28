import React from 'react';
import { Linking, Platform, View } from 'react-native';
import MapPin from 'lucide-react-native/icons/map-pin';
import { S } from '../../core/theme';
import { openUrl } from '../../core/out';
import { useContent } from '../../core/content';
import { Btn, Grid, Icons, Pill, Screen, Section, Txt, act } from '../../ui';

// WhatsApp Business first, then the usual WhatsApp, then the web page.
async function openWhatsApp() {
  if (Platform.OS !== 'web') for (const u of ['whatsapp-smb://app', 'whatsapp://app']) { try { await Linking.openURL(u); return; } catch (e) { /* not on this iPad */ } }
  await openUrl('https://web.whatsapp.com/');
}
// What is not connected yet, said honestly: what it would bring and what it needs. Looked up on 28 Dec 2026.
export default function Connect({ back }) {
  const web = useContent(600);
  const c = web.data || {};
  const link = (type, other) => ((c.social || []).find((s) => s.type === type) || {}).url || other;
  const cards = [
    { icon: MapPin, name: 'Google profile', brings: 'Reviews to read and answer here, and the cafe\'s hours, photos and posts on Google Maps.', needs: 'Google must say yes first. They ask for a verified profile of the cafe, in use for at least 60 days. It costs nothing.', open: 'Open Google Business', go: () => openUrl('https://business.google.com/') },
    { icon: Icons.Music, name: 'TikTok', brings: 'At most your own videos and their numbers.', needs: 'TikTok does not allow apps made for one shop only, and does not give trends or comments to apps. Its own app stays the better place.', open: 'Open TikTok', go: () => openUrl(link('tiktok', 'https://www.tiktok.com/')) },
    { icon: Icons.MessageCircle, name: 'WhatsApp Business', brings: 'WhatsApp messages next to the website\'s chats.', needs: 'It works only through a partner of WhatsApp, and answers cost money after a free number each month. Free alternative: the WhatsApp Business app beside this one.', open: 'Open WhatsApp', go: openWhatsApp },
    { icon: Icons.Camera, name: 'Instagram', brings: 'Your posts and their numbers.', needs: 'Not planned yet. Say so in Ask for a feature if you want it.', open: 'Open Instagram', go: () => openUrl(link('instagram', 'https://www.instagram.com/')) },
  ];
  return (
    <Screen title="Connections" note="These open in their own apps for now" back={back}>
      <Grid min={340}>
        {cards.map((k) => (
          <Section key={k.name} title={k.name} right={<Pill text="Not connected" />} gap={S.md}>
            <View style={{ gap: S.xxs }}><Txt t="small" c="faint">What it would bring</Txt><Txt>{k.brings}</Txt></View>
            <View style={{ gap: S.xxs }}><Txt t="small" c="faint">What it needs</Txt><Txt c="soft">{k.needs}</Txt></View>
            <Btn icon={k.icon} title={k.open} onPress={() => act(k.go)} />
          </Section>
        ))}
      </Grid>
    </Screen>
  );
}
