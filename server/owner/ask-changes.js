'use strict';
/*
 * What Claude may PROPOSE in "Ask Claude" (server/owner/ask.js). A tool here never changes anything: `make` only looks at how
 * the thing is now and gives { title, before, after } for the card plus { data, from, to } that the server keeps. The change is
 * done later, by the owner's own press, through the website's own routes (so its rules, history and activity log hold):
 *   read(data, api)         the thing as it is now, compared with `from` (yes) or `to` (undo) so nothing newer is overwritten
 *   write(data, value, api) puts the value there
 * Drafts (offers and replies) have no `write`: the app only shows them for copying. Nothing here can send anything to anyone.
 */
module.exports = function changes(x, T) {
  const { today, clean, first, menuItems, chatFile } = T;
  const DAY = /^\d{4}-\d{2}-\d{2}$/;
  const no = (text) => { throw new Error(text); };
  const text = (v, max) => String(typeof v === 'string' ? v : '').replace(/\r/g, '').trim().slice(0, max);
  const dayName = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  const rs = (n) => `Rs ${Number(n).toLocaleString('en-IN')}`;
  const said = (v) => v || '(nothing)';
  const item = (id) => (menuItems().find(({ it }) => it.id === id) || no('There is no menu item with that item_id. Look it up with the menu tool.')).it;
  const findIn = (c, id) => { for (const g of c.menu.categories || []) for (const it of g.items || []) if (it.id === id) return it; return no('That item is no longer on the menu.'); };
  const event = (c, id) => ((c.events || {}).items || []).find((e) => e.id === id) || no('That event is no longer there.');
  const priceOf = (it, size) => {
    const l = it.prices || [];
    const p = l.length === 1 && !size ? l[0] : l.find((q) => String(q.label || '').toLowerCase() === String(size || '').toLowerCase());
    return p || no(`Give the size as it is on the menu: ${l.map((q) => q.label || 'no size').join(', ')}.`);
  };
  // A price that is far from the one now is more often a slip than a wish: the card says so.
  const farOff = (was, to) => (!(was > 0) ? '' : to < was * 0.6 ? `This is far below the price now (${rs(was)}). Is it right?` : to > was * 1.8 ? `This is far above the price now (${rs(was)}). Is it right?` : '');
  const supply = async (api, id) => (await api.get('/api/desk/supplies')).items.find((i) => i.id === id) || no('There is no supply with that supply_id. Look it up with the stock tool.');
  const str = (description) => ({ type: 'string', description });

  const kinds = {
    propose_price: {
      description: 'Propose a new price for one size of one menu item.', required: ['item_id', 'price'],
      properties: { item_id: str('From the menu tool'), size: str('The size name exactly as on the menu; leave out when the item has one price'), price: { type: 'number', description: 'The new price in rupees' } },
      say: 'Preparing a price change',
      make(a) {
        const it = item(a.item_id); const p = priceOf(it, a.size); const to = Math.round(Number(a.price));
        if (!(to >= 1 && to <= 100000)) no('Give a price between 1 and 100000.');
        if (to === Number(p.price)) no(`It already costs ${rs(to)}.`);
        return { title: `Price of ${it.name}${p.label ? ` (${p.label})` : ''}`, before: rs(p.price), after: rs(to), data: { id: it.id, size: p.label || '' }, from: Number(p.price), to, warn: farOff(Number(p.price), to) };
      },
      read: (d) => Number(priceOf(findIn(x.content.get(), d.id), d.size).price),
      write: (d, v, api) => api.content((c) => { priceOf(findIn(c, d.id), d.size).price = v; }, `Ask Claude: price of ${findIn(x.content.get(), d.id).name}`),
    },
    propose_item_text: {
      description: 'Propose a new name, description or badge (a short tag such as "New") for one menu item.', required: ['item_id', 'field', 'text'],
      properties: { item_id: str('From the menu tool'), field: { type: 'string', enum: ['name', 'desc', 'badge'] }, text: str('The new text; empty to take it away (not for a name)') },
      say: 'Writing the new text',
      make(a) {
        const f = ['name', 'desc', 'badge'].includes(a.field) ? a.field : no('Choose name, desc or badge.');
        const it = item(a.item_id); const to = text(a.text, { name: 80, desc: 400, badge: 30 }[f]);
        if (f === 'name' && !to) no('A name cannot be empty.');
        if (to === (it[f] || '')) no('It already says exactly that.');
        return { title: `${{ name: 'Name', desc: 'Description', badge: 'Badge' }[f]} of ${it.name}`, before: said(it[f]), after: said(to), data: { id: it.id, field: f }, from: it[f] || '', to };
      },
      read: (d) => findIn(x.content.get(), d.id)[d.field] || '',
      write: (d, v, api) => api.content((c) => { findIn(c, d.id)[d.field] = v; }, `Ask Claude: ${d.field === 'desc' ? 'description' : d.field} of an item`),
    },
    propose_item_state: {
      description: 'Propose to mark a menu item sold out for today, take it off sale until further notice, or put it back on sale.', required: ['item_id', 'state'],
      properties: { item_id: str('From the menu tool'), state: { type: 'string', enum: ['on_sale', 'sold_out_today', 'off_sale'] } },
      say: 'Preparing the change',
      words: { on_sale: 'On sale', sold_out_today: 'Sold out today', off_sale: 'Off sale until you put it back' },
      async make(a, api) {
        if (!this.words[a.state]) no('Choose on_sale, sold_out_today or off_sale.');
        const it = item(a.item_id); const from = await this.read({ id: it.id }, api);
        if (from === a.state) no(`${it.name} already is: ${this.words[from]}.`);
        return { title: it.name, before: this.words[from], after: this.words[a.state], data: { id: it.id }, from, to: a.state };
      },
      async read(d, api) {
        const it = findIn(x.content.get(), d.id);
        if (it.available === false) return 'off_sale';
        const soldOut = (await api.get('/api/desk/menu')).flatMap((g) => g.items).find((i) => i.id === d.id);
        return soldOut && soldOut.out ? 'sold_out_today' : 'on_sale';
      },
      async write(d, v, api) {
        const on = v !== 'off_sale';
        if ((findIn(x.content.get(), d.id).available !== false) !== on) await api.content((c) => { findIn(c, d.id).available = on; }, `Ask Claude: ${findIn(x.content.get(), d.id).name} ${on ? 'on' : 'off'} sale`);
        await api.post('/api/desk/soldout', { itemId: d.id, out: v === 'sold_out_today' });
        if (v === 'on_sale' && await this.read(d, api) !== 'on_sale') no('It still counts as sold out because its counted stock is 0. Type how many are left in Stock.');
      },
    },
    propose_note: {
      description: 'Propose a note, or a task with an optional day and checklist, for the owner\'s own Notes and tasks.', required: ['kind', 'title'],
      properties: { kind: { type: 'string', enum: ['note', 'task'] }, title: str('Short'), text: str('More words, if needed'), due: str('YYYY-MM-DD, tasks only'), checklist: { type: 'array', items: { type: 'string' } } },
      say: 'Writing it down for you',
      make(a) {
        const v = { kind: a.kind === 'note' ? 'note' : 'task', title: text(a.title, 200), text: text(a.text, 6000), due: a.kind !== 'note' && DAY.test(a.due || '') ? a.due : '', list: (Array.isArray(a.checklist) ? a.checklist : []).map((t) => text(t, 300)).filter(Boolean).slice(0, 60) };
        if (!v.title && !v.text) no('Give the note a title.');
        return { title: v.kind === 'task' ? 'New task' : 'New note', before: '', after: [v.title, v.due && `Due ${dayName(v.due)}`, v.text, ...v.list.map((t) => `• ${t}`)].filter(Boolean).join('\n'), data: { id: `ask${x.newId()}` }, from: null, to: v };
      },
      async read(d, api) {
        const n = (await api.notes()).find((r) => r.id === d.id);
        return n ? { kind: n.kind, title: n.title, text: n.text, due: n.due, list: n.items.map((i) => i.text) } : null;
      },
      write: (d, v, api) => api.post('/api/admin/ipad/notes', { changes: [{ id: d.id, at: new Date().toISOString(), ...(v ? { kind: v.kind, title: v.title, text: v.text, due: v.due, items: v.list.map((t, i) => ({ id: `i${i}`, text: t, done: false })) } : { deleted: true }) }] }),
    },
    propose_supply: {
      description: 'Propose to correct how many of a supply are left, or its low level (from which it counts as running low). One of the two at a time.', required: ['supply_id', 'field', 'amount'],
      properties: { supply_id: str('From the stock tool'), field: { type: 'string', enum: ['left', 'low_level'] }, amount: { type: 'number' } },
      say: 'Preparing the stock change',
      async make(a, api) {
        const i = await supply(api, a.supply_id); const f = a.field === 'left' ? 'left' : a.field === 'low_level' ? 'low' : no('Choose left or low_level.');
        const to = Math.round(Number(a.amount) * 100) / 100; if (!(to >= 0 && to <= 1e6) || (f === 'low' && !to)) no('Give a sensible number.');
        const from = Number.isFinite(i[f]) ? i[f] : null; if (from === to) no(`It already is ${to}.`);
        // The website cannot set a count back to "not counted", so that one has no undo.
        return { title: f === 'left' ? `${i.name}: left in the cafe` : `${i.name}: low level`, before: from === null ? 'Not set' : `${from} ${i.unit}`, after: `${to} ${i.unit}`, data: { id: i.id, field: f }, from, to, noUndo: f === 'left' && from === null };
      },
      async read(d, api) { const v = (await supply(api, d.id))[d.field]; return Number.isFinite(v) ? v : null; },
      write: (d, v, api) => (d.field === 'left' ? api.post(`/api/desk/supplies/${d.id}/set`, { left: v, note: 'Ask Claude' }) : api.patch(`/api/desk/supplies/${d.id}`, { low: v === null ? 0 : v })),
    },
    propose_shopping: {
      description: 'Propose to put one thing on the shopping list: a supply from the list (supply_id) or something new in words.', required: [],
      properties: { supply_id: str('From the stock tool'), what: str('In words, when it is not a supply on the list'), note: str('How much, which kind, where') },
      say: 'Adding to the shopping list',
      async make(a, api) {
        const i = a.supply_id ? await supply(api, a.supply_id) : null; const what = i ? i.name : text(a.what, 80); const note = clean(text(a.note, 160));
        if (!what) no('Say what is needed.');
        const d = { itemId: i ? i.id : '', what, note };
        if (await this.read(d, api)) no(`${what} is already on the shopping list.`);
        return { title: 'Shopping list', before: '', after: note ? `${what}: ${note}` : what, data: d, from: false, to: true };
      },
      need: async (d, api) => (await api.get('/api/desk/supplies')).needs.find((n) => n.status !== 'done' && (d.itemId ? n.itemId === d.itemId : n.text.toLowerCase() === d.what.toLowerCase())),
      async read(d, api) { return Boolean(await this.need(d, api)); },
      async write(d, v, api) {
        if (v) return api.post('/api/desk/supplies-need', d.itemId ? { itemId: d.itemId, note: d.note } : { text: d.what, note: d.note });
        return api.post(`/api/desk/supplies-need/${(await this.need(d, api)).id}`, { status: 'done' });
      },
    },
    propose_closed_notice: {
      description: 'Propose the "we are closed" notice on the website and app: turn it on with its words and last day, or off. While it is on, nobody can order for those days.', required: ['on'],
      properties: { on: { type: 'boolean' }, title: str('Such as "Closed for Losar"'), text: str('One or two friendly sentences'), until: str('The last closed day, YYYY-MM-DD'), orders_for_later: { type: 'boolean', description: 'Customers may still order for days after it' } },
      say: 'Writing the notice',
      show: (v) => (v.on ? [v.title, v.text, v.until && `Closed up to and including ${dayName(v.until)}`, v.allowLater ? 'Orders for later days stay possible' : 'No orders for later days'].filter(Boolean).join('\n') : 'Off: the cafe shows as open'),
      make(a) {
        const from = this.read(); const until = DAY.test(a.until || '') && a.until >= today() ? a.until : today();
        const to = a.on ? { on: true, title: text(a.title, 80) || 'We are closed today', text: text(a.text, 400), until, allowLater: a.orders_for_later !== false } : { ...from, on: false };
        if (JSON.stringify(from) === JSON.stringify(to)) no('The notice already is like that.');
        return { title: a.on ? 'Closed notice for customers' : 'Take the closed notice off', before: this.show(from), after: this.show(to), data: {}, from, to };
      },
      read: () => { const k = x.content.get().closure || {}; return { on: Boolean(k.on), title: k.title || '', text: k.text || '', until: k.until || '', allowLater: Boolean(k.allowLater) }; },
      write: (d, v, api) => api.content((c) => { c.closure = { ...(c.closure || {}), ...v }; }, 'Ask Claude: closed notice'),
    },
    propose_event_text: {
      description: 'Propose new words for one part of an event in "Happening at Pick Me" on the website.', required: ['event_id', 'field', 'text'],
      properties: { event_id: str('From the website tool'), field: { type: 'string', enum: ['title', 'text', 'tag', 'button', 'message'] }, text: str('The new words') },
      say: 'Writing the event text',
      make(a) {
        const max = { title: 80, text: 400, tag: 40, button: 40, message: 500 }[a.field] || no('Choose title, text, tag, button or message.');
        const e = event(x.content.get(), a.event_id); const to = text(a.text, max);
        if (a.field === 'title' && !to) no('A title cannot be empty.');
        if (to === (e[a.field] || '')) no('It already says exactly that.');
        return { title: `Event "${e.title}": ${a.field}`, before: said(e[a.field]), after: said(to), data: { id: e.id, field: a.field }, from: e[a.field] || '', to };
      },
      read: (d) => event(x.content.get(), d.id)[d.field] || '',
      write: (d, v, api) => api.content((c) => { event(c, d.id)[d.field] = v; }, 'Ask Claude: event text'),
    },

    draft_offer: {
      description: 'Write an offer notification for the owner to look at. It is only a draft: it is never sent from here.', required: ['title', 'message'],
      properties: { title: str('At most 60 letters'), message: str('At most 160 letters') }, say: 'Writing an offer',
      make(a) {
        if (!text(a.title, 200) || !text(a.message, 900)) no('Give a title and a message.');
        if (text(a.title, 200).length > 60 || text(a.message, 900).length > 160) no('Too long: the title has at most 60 letters, the message at most 160.');
        return { draft: 'offer', title: 'Draft of an offer', subject: text(a.title, 60), after: text(a.message, 160) };
      },
    },
    draft_reply: {
      description: 'Write a reply to one review, message or chat for the owner to look at. It is only a draft: it is never sent from here.', required: ['to', 'id', 'text'],
      properties: { to: { type: 'string', enum: ['review', 'message', 'chat'] }, id: str('review_id, message_id or chat_id from the feedback tool'), text: str('The reply, warm and short') }, say: 'Writing a reply',
      make(a) {
        const t = text(a.text, 1500); if (!t) no('Write the reply.');
        const chat = a.to === 'chat' ? Object.values(chatFile()).find((c) => c.id === a.id) : null;
        const row = a.to === 'review' ? x.reviews.get().find((r) => r.id === a.id) : a.to === 'message' ? x.messages.get().find((m) => m.id === a.id) : chat;
        if (!row) no('There is none with that id. Look it up with the feedback tool.');
        const last = chat ? (chat.msgs || []).filter((m) => m.from === 'customer' && !m.deleted).pop() : row;
        const who = first(row.name);
        return { draft: a.to, title: `Reply to ${who ? `${who}'s` : 'a'} ${a.to}`, before: clean((last && last.text) || '').slice(0, 400), after: t };
      },
    },
  };
  return kinds;
};
