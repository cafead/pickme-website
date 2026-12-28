import { House, Star, CalendarDays, CalendarPlus, Armchair, FileText, Users, MessageCircle, Layers } from '../../../ui/icons';
import { area, block, link, list, num, own, part, photo, pick, slide, span, text, ticks, time, uid, yes } from '../f';
import { blankEvent, eventState, spanText, stateOf } from '../events';
import { today } from '../../../core/format';
import { AlbumPhotos, EndedAlbums, endedAlbums } from '../Moments';
import Calendar from '../Calendar';
import { EventPreview, EventState, HeroPreview } from '../previews';

export const PAGEABLE = ['menu', 'cake', 'gallery', 'moments', 'school'];
const cats = (c) => (c.menu.categories || []).map((x) => [x.id, x.name]);
const hand = (k) => text(k, 'Handwritten line', { hint: 'Shown in the phone app only', half: true });
const price = (i) => (i.prices || []).map((p) => `${p.label ? `${p.label} ` : ''}Rs ${p.price}`).join(', ');
const special = {
  l: 'Special items', hint: 'Customers can order these while the event shows. They also come first in the menu.', add: 'Add a special item', thumb: 'image', title: (i) => i.name, sub: (i) => [i.hidden && 'Hidden', i.available === false && 'Not available today', price(i)].filter(Boolean).join(' · '),
  blank: () => ({ id: uid('item'), name: 'New item', desc: '', badge: '', image: '', available: true, hidden: false, tags: [], prices: [{ label: '', price: 0 }] }),
  blocks: [
    block('The item', [text('name', 'Name', { half: true }), text('badge', 'Small badge', { half: true, ph: 'Bestseller' }), text('desc', 'Short description'), photo('image', 'Photo', { ratio: 1, max: 900 })]),
    block('Prices', [list('prices', '', { add: 'Add a size or price', title: (p) => `${p.label || 'Price'}: Rs ${p.price}`, sub: (p) => [p.note, p.whole && 'Whole cake, pre-order only'].filter(Boolean).join(' · '), blank: () => ({ label: '', price: 0 }),
      fields: [text('label', 'Size', { half: true, hint: 'Leave it empty when there is one price' }), num('price', 'Price', { half: true, unit: 'Rs', max: 100000 }), text('note', 'Small note beside the size', { ph: 'double shot' }), yes('whole', 'Whole cake: pre-order only', { def: false })] })]),
    block('Showing it', [yes('available', 'Available', { hint: 'Off shows "Not available today"' }), yes('hidden', 'Hide it from the website', { def: false }), ticks('tags', 'Food marks', { options: [['veg', 'Veg'], ['nonveg', 'Non-veg'], ['eggless', 'Eggless'], ['sugarfree', 'Sugar-free'], ['nuts', 'Contains nuts'], ['spicy', 'Spicy']] }), time('timeFrom', 'Served from', { clear: 'Any time', half: true }), time('timeTo', 'Served until', { clear: 'Any time', half: true })]),
  ],
};
const RULES = [['fixed', 'Same English date'], ['bs', 'Same Nepali date'], ['nth', 'A weekday of a month'], ['dates', 'Changes every year']];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'].map((m, i) => [i + 1, m]);
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((d, i) => [i, d]);

export default [
  { id: 'hero', name: 'Top of the page', icon: House, words: 'hero first screen banner photo buttons glass lens welcome', say: (c) => c.hero.title, top: HeroPreview, blocks: [
    block('Words', [text('hero.script', 'Handwritten line', { half: true }), text('hero.title', 'Big title', { half: true }), text('hero.line', 'Line under the title'), text('hero.tagline', 'Tagline')]),
    block('Photo', [photo('hero.image', 'The big photo', { ratio: 1.6, max: 2200 }), pick('hero.layout', 'Where the photo sits', { options: [['right', 'On the right'], ['left', 'On the left'], ['full', 'Behind the words']] })]),
    block('Glass lens', [yes('hero.glass', 'A glass lens drifts over the photo'), text('hero.glassText', 'Words on the glass', { half: true, ph: (i, c) => c.brand.name, hint: 'Empty: the cafe\'s name' }), text('hero.glassXmas', 'Words while the Christmas look is on', { half: true })]),
    block('Buttons', [text('hero.button', 'Goes to the menu', { half: true }), text('hero.button2', 'Goes to table booking', { half: true }), text('hero.button3', 'Goes to cake orders', { half: true })]),
    block('Small floating card', [yes('hero.card.show', 'Show the card'), photo('hero.card.image', 'Card photo', { ratio: 1, max: 700 }), text('hero.card.label', 'Small label', { half: true }), text('hero.card.title', 'Card title', { half: true }), text('hero.card.text', 'Card text')]),
    block('Moving strip', [text('hero.marquee', 'Words that slide by', { hint: 'Put • between them. Empty: no strip.' })]),
  ] },
  { id: 'highlights', name: 'Specialities', icon: Star, see: '/#highlights', words: 'three cards arch photos favourites', say: (c) => `${c.highlights.cards.length} ${c.highlights.cards.length === 1 ? 'card' : 'cards'}`, blocks: [
    block('', [part('highlights', 'Show this section'), text('highlights.title', 'Title', { half: true }), hand('highlights.script')]),
    block('Cards', [list('highlights.cards', '', { add: 'Add a card', thumb: 'image', sub: (k, c) => { const g = cats(c).find(([id]) => id === k.category); return g ? `Opens ${g[1]}` : 'Opens no group yet'; }, blank: () => ({ title: 'New card', text: '', image: '', category: '' }),
      fields: [text('title', 'Title'), area('text', 'Text'), photo('image', 'Photo', { ratio: 0.8, arch: true, max: 1000 }), pick('category', 'Opens this menu group', { options: cats, hint: 'The "From Rs" price under the card is the lowest price of that group.' })] })]),
  ] },
  { id: 'events', name: 'Events', icon: CalendarDays, see: '/#events', words: 'happening at pick me slideshow specials offer festival slides photos dates', say: (c) => { const n = c.events.items.filter((e) => eventState(e).key === 'showing').length; return n ? `${n} showing now` : 'None showing now'; }, note: 'Each event shows between its first and last day, then hides itself. All photos of the showing events make one slideshow.', blocks: [
    block('Your events', [list('events.items', '', { add: 'Add an event', thumb: 'image', show: 'enabled', sub: (e) => spanText(e.start, e.days), right: EventState, blank: blankEvent, top: EventPreview, empty: 'No events yet. Add one, or start from the event calendar.', blocks: [
      block('When it shows', [yes('enabled', 'Show this event between its days'), span('start', 'Days', { days: 'days' })]),
      block('Words', [text('title', 'Title', { half: true }), text('tag', 'Small label', { half: true, ph: 'Christmas Week' }), area('text', 'Short description')]),
      block('Slides', [list('photos', '', { photos: {}, add: 'Add photos', thumb: 'image', title: (p) => p.caption || 'Uses the event\'s title', sub: (p) => p.text, empty: 'No photos yet. The first one becomes the main photo.', hint: 'One photo is one slide. The first is the main photo: drag another to the top to change it.',
        fields: [photo('image', 'Photo', { ratio: 1.9 }), text('caption', 'Heading', { hint: 'Empty: the event\'s title', input: { maxLength: 60 } }), area('text', 'Description', { hint: 'Empty: the event\'s description' })] })]),
      block('Its own page', [area('message', 'Message at the top of its page', { ph: 'Choose your cake and grab it' }), text('menuTitle', 'Name of the special menu', { ph: 'Christmas specials' }), list('menu', special.l, special)], 'The event gets a page of its own when it has more than one photo, a message or special items.'),
      block('Button', [text('button', 'Words on the button', { half: true }), text('link', 'Goes to', { half: true, ph: '#menu', hint: '#menu, #cake, #booking or a web link. Not used when the event has its own page.', input: { autoCapitalize: 'none', autoCorrect: false } })]),
    ] })]),
    block('The section', [part('events', 'Show the events section'), text('events.title', 'Title', { half: true }), hand('events.script'), slide('events.seconds', 'Each slide stays', { min: 3, max: 20, unit: 'seconds' }), slide('events.photoStart', 'Where the photo starts', { min: 0, max: 70, say: (v) => (v ? `${v}% from the left` : 'Fills the whole box'), hint: 'On computers only' })]),
  ] },
  { id: 'calendar', name: 'Event calendar', icon: CalendarPlus, see: false, words: 'reminders festival dashain tihar valentine holiday days special days', say: (c) => `${(c.eventTemplates || []).length} days a year`, note: 'Days that sell themed cakes. The first page reminds you before each one. "Make the event" starts it with the right words and days.', blocks: [
    block('Coming up', [own(Calendar)]),
    block('Every day in the calendar', [list('eventTemplates', '', { add: 'Add a day', title: (t) => t.name, sub: (t) => (RULES.find(([v]) => v === t.rule) || [])[1], blank: () => ({ key: uid('day'), name: 'New day', rule: 'fixed', md: '01-01', dates: '', usual: '', remind: 14, before: 7, tag: '', title: '', text: '', message: '' }), blocks: [
      block('The day', [text('name', 'Name'), pick('rule', 'Its date', { options: RULES }),
        text('md', 'Month and day', { when: (t) => t.rule === 'fixed' || t.rule === 'bs', ph: '12-25', say: (v) => (/^\d{2}-\d{2}$/.test(v) ? 'Month, then day. Nepali months: 01 is Baisakh.' : 'Two numbers and two numbers, like 12-25'), input: { keyboardType: 'numbers-and-punctuation', maxLength: 5 } }),
        pick('month', 'Month', { when: (t) => t.rule === 'nth', options: MONTHS }), pick('weekday', 'Weekday', { when: (t) => t.rule === 'nth', options: DAYS }), pick('n', 'Which one in the month', { when: (t) => t.rule === 'nth', options: [[1, 'First'], [2, 'Second'], [3, 'Third'], [4, 'Fourth'], [5, 'Fifth']] }),
        text('dates', 'Dates', { when: (t) => t.rule === 'dates', ph: '2027-10-09', hint: 'Year-month-day, with a comma between years', input: { keyboardType: 'numbers-and-punctuation' } }), text('usual', 'Usually in', { when: (t) => t.rule === 'dates', ph: 'October', hint: 'Shown while no date is typed' })]),
      block('When', [num('remind', 'Remind me before', { unit: 'days', max: 120, half: true }), num('before', 'Show the event before', { unit: 'days', max: 60, half: true })]),
      block('What the event starts with', [text('title', 'Title', { half: true }), text('tag', 'Small label', { half: true }), area('text', 'Short description'), area('message', 'Message on its page')]),
    ] })]),
  ] },
  { id: 'booking', name: 'Table booking', icon: Armchair, see: '/#booking', words: 'reserve seats people group', say: (c) => `Up to ${c.booking.maxPeople} people`, blocks: [
    block('', [part('booking', 'Show this section'), text('booking.title', 'Title', { half: true }), hand('booking.script'), area('booking.text', 'Text'), photo('booking.image', 'Photo', { ratio: 1.4 })]),
    block('The form', [num('booking.maxPeople', 'Largest group', { unit: 'people', min: 1, max: 500, half: true }), text('booking.button', 'Words on the button', { half: true }), text('booking.seating', 'Seating choices', { hint: 'With commas between. Empty: guests are not asked.' })]),
  ] },
  { id: 'story', name: 'Our story', icon: FileText, see: '/#story', words: 'about us history', say: (c) => c.story.title, blocks: [
    block('', [part('story', 'Show this section'), text('story.title', 'Title', { half: true }), hand('story.script'), area('story.text', 'Text', { rows: 7 }), text('story.side', 'Handwritten side note'), photo('story.image', 'Photo', { ratio: 1.3 })]),
  ] },
  { id: 'moments', name: 'Guest moments', icon: Users, see: '/gallery', words: 'albums guest photos smiles download photographer', say: (c) => { const n = c.moments.albums.filter((a) => stateOf(a.date, a.days).key === 'showing').length; return n ? `${n} ${n === 1 ? 'album' : 'albums'} showing` : 'No album showing'; }, note: 'Photos of guests. Each album shows for the days you choose, then hides itself.', blocks: [
    block('Albums', [list('moments.albums', '', { first: true, add: 'Make an album', thumb: (a) => (a.photos[0] || {}).image, empty: 'No albums yet.', title: (a) => a.title, sub: (a) => `${a.photos.length} ${a.photos.length === 1 ? 'photo' : 'photos'} · ${stateOf(a.date, a.days).text}`, gone: 'When you save, its photos are deleted from the website for good.', blank: () => ({ id: uid('album'), title: 'At Pick Me today', date: today(), days: 2, download: false, photos: [] }), blocks: [
      block('', [text('title', 'Album name'), span('date', 'Days', { days: 'days' }), yes('download', 'Guests can download the photos in full quality', { def: false, hint: 'For a photographer\'s photos. Switch it on before you add them.' })]),
      block('Photos', [own(AlbumPhotos, { l: 'Photos of the album' })]),
    ] }), own(EndedAlbums, { when: (i, c) => endedAlbums(c).length > 0 })]),
    block('The section', [part('moments', 'Show this section'), text('moments.title', 'Title', { half: true }), hand('moments.script'), area('moments.text', 'Text under the title'), area('moments.privacy', 'Line about removing photos')]),
  ] },
  { id: 'reviews', name: 'Reviews', icon: MessageCircle, see: '/#reviews', words: 'google rating stars quotes testimonials feedback', say: (c) => { const n = String(c.reviews.googleQuotes || '').split(/\n\s*\n/).filter((x) => x.trim()).length; return `${n} Google ${n === 1 ? 'review' : 'reviews'} as cards`; }, blocks: [
    block('', [part('reviews', 'Show this section'), text('reviews.title', 'Title', { half: true }), hand('reviews.script')]),
    block('From Google', [area('reviews.googleQuotes', 'Reviews shown as cards', { rows: 10, hint: 'First the guest\'s name, then the review on the next line, word for word. An empty line between reviews.' }), text('reviews.rating', 'Your Google rating', { half: true, ph: '4.8', hint: 'Empty: not shown', input: { keyboardType: 'decimal-pad', maxLength: 4 } }), text('reviews.count', 'Number of reviews', { half: true, ph: '120', hint: 'Empty: not shown', input: { keyboardType: 'number-pad', maxLength: 6 } }), link('reviews.googleLink', 'Link to write a Google review', { hint: 'In your Google Business Profile: Ask for reviews, then copy the link' })]),
    block('Asking for a review', [text('reviews.formTitle', 'Button on the website', { half: true }), text('reviews.googleButton', 'Button to Google', { half: true }), area('reviews.googleAsk', 'Message asking for a Google review', { hint: 'Customers see it a while after they order' }), area('reviews.thanks', 'Thank-you message')]),
  ] },
  { id: 'sections', name: 'Order of the page', icon: Layers, words: 'sections move hide show top menu navigation own page place gallery', say: (c) => `${c.sections.filter((s) => s.show !== false).length} of ${c.sections.length} showing`, note: 'Drag to change the order from top to bottom. The eye shows or hides a section.', blocks: [
    block('', [list('sections', '', { fixed: true, show: 'show', title: (s) => s.label, sub: (s) => [s.nav && 'In the top menu', PAGEABLE.includes(s.id) && { page: 'Own page', home: 'Home page', both: 'Home and own page' }[s.place]].filter(Boolean).join(' · '),
      fields: [text('label', 'Name in the top menu'), yes('show', 'Show this section'), yes('nav', 'Show it in the top menu'), pick('place', 'Where it shows', { when: (s) => PAGEABLE.includes(s.id), options: [['page', 'Its own page'], ['home', 'On the home page'], ['both', 'Both']] })] })]),
  ] },
];
