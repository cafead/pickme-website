// What can be done with a letter: the same buttons beside the list and on its own page.
import React, { useState } from 'react';
import { View } from 'react-native';
import { S } from '../../../core/theme';
import { del, get, post, put } from '../../../core/api';
import { refresh } from '../../../core/live';
import { act, ask, Btn, Sheet, toast, Txt, Icons as I } from '../../../ui';
import { FIRST, LIST, fresh, pathOf, todayLine } from './model';
import { pickScan, sendScan } from './files';

const listNow = () => get(LIST());
// One at a time: a second tap while the first letter is being made gets null and does nothing. When the answer got lost, the very
// same letter is sent again for ten minutes: the website knows it by its number (core/api.js) and does not make a second one.
let making = false; let lost = null;
async function make(key, prepare) {
  if (making) return null;
  making = true;
  try {
    const body = lost && lost.key === key && Date.now() - lost.at < 9 * 60e3 ? lost.body : await prepare();
    lost = null;
    try { const l = await post('/api/admin/letters', body); refresh(LIST()); return l; } catch (e) { if (e.offline) lost = { key, body, at: Date.now() }; throw e; }
  } finally { making = false; }
}
// A letter in which nothing is written yet is opened again, with today's date, so that looking in does not use up numbers.
const blank = (l) => Boolean(l && l.doc) && ['subject', 'to', 'text'].every((k) => l.doc[k] === FIRST[k]);
export async function newLetter() {
  const now = await listNow();
  const last = now.letters.find((l) => l.kind === 'written');
  const full = last ? await get(pathOf(last.id)).catch(() => null) : null;
  if (!blank(full)) return make('new', async () => fresh(full, now.nextRef));
  toast(`Letter ${full.ref || ''} is still empty. Write in this one.`);
  return full.doc.date === todayLine() ? full : put(pathOf(full.id), { doc: { date: todayLine() }, base: full.updatedAt });
}
export async function copyLetter(l) {
  const c = await make(`copy ${l.id}`, async () => {
    const [now, full] = await Promise.all([listNow(), get(pathOf(l.id))]);
    return { doc: { ...full.doc, ref: now.nextRef, date: todayLine() }, opts: full.opts };
  });
  if (c) toast(`Copy made with number ${c.ref} and today's date`);
  return c;
}
// The words of a letter that is gone, in a new letter with the next number.
export const againLetter = (l) => make(`again ${l.id}`, async () => ({ doc: { ...l.doc, ref: (await listNow()).nextRef }, opts: l.opts }));
export async function deleteLetter(l) {
  if (!await ask(`Delete ${l.ref ? `letter ${l.ref}` : 'this letter'}?`, 'You can bring it back for 30 days, under Deleted letters.', 'Delete it')) return false;
  await del(pathOf(l.id));
  await refresh(LIST());
  toast('Deleted. It stays under Deleted letters for 30 days.');
  return true;
}
export async function restoreLetter(l) { await post(`${pathOf(l.id)}/restore`); await refresh(LIST()); }

// A letter that is still too long at the smallest size loses its end, often the signature: say so before the paper comes out.
const endCut = async (fit) => Boolean(fit && fit.over) && !await ask('The end of this letter does not fit on the page', 'The last lines, and perhaps the signature, would be missing. Shorten the letter first.', 'Go on anyway', { no: 'Shorten it' });

// Before a letter leaves the iPad: words that are only there to show where to write must not go out by mistake.
const STARTS = [['to', 'Company name', 'the address'], ['subject', 'Write the subject here', 'the subject'], ['text', 'Write the letter here.', 'the letter itself']];
export async function heldBack(l, fit) {
  const left = STARTS.filter(([k, words]) => String((l.doc || {})[k] || '').includes(words)).map((x) => x[2]);
  if (left.length && !await ask('This letter is not finished', `It still has the starting words in ${left.join(' and ').replace(/ and (?=.* and )/, ', ')}.`, 'Go on anyway', { no: 'Finish it' })) return true;
  return endCut(fit);
}

// Adding a scan: camera, photos or files.  letter = the written letter it is the signed copy of
export function AddScan({ open, onClose, letter, onDone }) {
  const [busy, setBusy] = useState('');
  const take = (from) => act(async () => {
    setBusy(from);
    try { const f = await pickScan(from); if (!f) return; const l = await sendScan(f, letter); toast(letter ? 'The signed copy is added' : 'The scan is added. Write its number and subject.'); onClose(); onDone(l); } finally { setBusy(''); }
  });
  const way = (from, icon, title) => <Btn key={from} icon={icon} title={title} busy={busy === from} disabled={Boolean(busy)} onPress={() => take(from)} testID={`scan-${from}`} />;
  return (
    <Sheet open={open} onClose={onClose} title={letter ? 'Add the signed copy' : 'Add a scanned letter'}>
      <Txt c="soft">{letter ? `The paper with the real signature is kept next to letter ${letter.ref || ''}, with the same number, date and subject.` : 'Keep a paper letter here: one you signed, or one the cafe received.'}</Txt>
      <View style={{ gap: S.md }}>{way('camera', I.Camera, 'Take a photo of it')}{way('photos', I.Image, 'Choose from Photos')}{way('files', I.Folder, 'Choose a PDF or picture from Files')}</View>
      <Txt t="small" c="faint">PDF, JPG or PNG, up to 20 MB. In the iPad's Files app, press and hold, then Scan Documents, makes a clean PDF of several pages.</Txt>
    </Sheet>
  );
}
