// The conversations with Claude. They live on the cafe's server (server/owner/ask.js); a question is a job there, so this only
// asks how far it is, every second while it runs. An answer that arrives while she is elsewhere is there when she comes back.
import { useEffect, useRef, useState } from 'react';
import { change, refresh, useLive, useOffline } from '../../core/live';
import { get, post, request, upload } from '../../core/api';
import { blobOf } from '../../core/photo';
import { newId } from '../../core/format';
import { sync } from '../../core/notes';

const A = '/api/admin/ask';
const fresh = new Map(); // a conversation as the server just answered it, until useLive has it

export function useChats() {
  const [fast, setFast] = useState(false);
  const offline = useOffline(); // then look often, so asking works soon after the connection is back
  const live = useLive(A, fast ? 3 : offline ? 8 : 45);
  const busy = Boolean(live.data && live.data.chats.some((c) => c.busy));
  useEffect(() => setFast(busy), [busy]);
  return live;
}
export function useChat(id) {
  const [fast, setFast] = useState(true);
  const live = useLive(id ? `${A}/chats/${id}` : null, fast ? 1 : 60);
  const chat = live.data || fresh.get(id) || null;
  const busy = Boolean(chat && chat.busy);
  const was = useRef(busy);
  useEffect(() => { setFast(busy); if (was.current && !busy) refresh(A); was.current = busy; }, [busy]);
  return { ...live, data: chat };
}
// Search looks through every word on the server, a moment after she stops typing.
export function useSearch(q) {
  const [found, setFound] = useState(null);
  useEffect(() => {
    if (!q.trim()) { setFound(null); return undefined; }
    let on = true;
    const t = setTimeout(() => get(`${A}?q=${encodeURIComponent(q.trim())}`).then((d) => on && setFound(d.chats)).catch(() => on && setFound([])), 300);
    return () => { on = false; clearTimeout(t); };
  }, [q]);
  return found;
}
function show(c) { fresh.set(c.id, c); change(`${A}/chats/${c.id}`, () => c); refresh(A); return c; }

export async function sendQuestion({ id, text, photo, think, once }) {
  const kept = photo ? (await upload(`${A}/photo`, await blobOf(photo), 'image/jpeg')).photo : '';
  return show(await post(id ? `${A}/chats/${id}/ask` : `${A}/chats`, { text, think, photo: kept, once: once || newId('q') }));
}
export const askAgain = async (id, think) => show(await post(`${A}/chats/${id}/again`, { think }));
export const stopAnswer = async (id) => show(await post(`${A}/chats/${id}/stop`));
export const renameChat = async (id, title) => show(await request(`${A}/chats/${id}`, { method: 'PATCH', body: { title } }));
export async function deleteChat(id) { await request(`${A}/chats/${id}`, { method: 'DELETE' }); fresh.delete(id); refresh(A); }
// Her answer to a card: 'yes', 'no' or 'undo'. A yes can take the server a while, and after a fault its own state counts. The pages that show the changed thing are asked again.
export async function answerCard(id, card, what) {
  try { return show(await request(`${A}/chats/${id}/proposals/${card}/${what}`, { method: 'POST', body: {}, timeout: 60000 })); } finally {
    if (what !== 'no') { refresh('/api/content', '/api/desk/menu', '/api/desk/supplies'); sync(); }
    refresh(`${A}/chats/${id}`);
  }
}
