import { Coffee, Lock, MapPin, Heart, Minus, Search } from '../../../ui/icons';
import { t12 } from '../../../core/format';
import { area, block, date, link, list, num, own, part, photo, pick, slide, text, time, yes } from '../f';
import { closedNow } from '../closed';
import { BrandPreview, ClosedPreview, GooglePreview, OpenMapLink, SpotOnMap } from '../previews';

const long = (best) => (v) => `${v.length} letters. About ${best} is best.`;
const KINDS = [['instagram', 'Instagram'], ['facebook', 'Facebook'], ['tiktok', 'TikTok'], ['youtube', 'YouTube'], ['viber', 'Viber'], ['maps', 'Google Maps'], ['website', 'Website'], ['link', 'Other link']];
const kind = (t) => (KINDS.find(([v]) => v === t) || [t, t])[1];
const phone = { keyboardType: 'phone-pad' };

export default [
  { id: 'brand', name: 'Cafe details and hours', icon: Coffee, words: 'opening hours open close time logo phone number whatsapp address name contact when', say: (c) => `${t12(c.brand.open)} to ${t12(c.brand.close)}`, top: BrandPreview, blocks: [
    block('Opening hours', [time('brand.open', 'Opens at', { half: true }), time('brand.close', 'Closes at', { half: true }), text('brand.hoursText', 'Hours as written on the site', { hint: 'Write the same times here. The two times above decide when orders are taken and what Google shows.' })]),
    block('The cafe', [text('brand.name', 'Name'), text('brand.address', 'Address'), text('brand.phone', 'Phone number', { half: true, input: phone }), text('brand.whatsapp', 'WhatsApp number', { half: true, input: phone, hint: 'With the country code, like 977 98…' })]),
    block('', [photo('brand.logo', 'Logo', { keep: true, ratio: 1, hint: 'A picture without a background looks best' })]),
  ] },
  { id: 'closed', name: 'Closed notice', icon: Lock, words: 'holiday emergency shut closed today festival day off closure', say: (c) => (closedNow(c.closure) ? 'Showing now' : 'Off'), top: ClosedPreview, note: 'A bar shows at the top of every page, and orders and bookings for the closed days are refused.', blocks: [
    block('', [yes('closure.on', 'Show the closed notice', { def: false }), date('closure.until', 'Closed until, and on, this day', { ph: 'Choose the last day', clear: 'No last day', hint: 'The notice goes away by itself after this day. Without a day it stays until you switch it off.' }), yes('closure.allowLater', 'Still take orders and bookings for later days')]),
    block('What it says', [text('closure.title', 'Heading'), area('closure.text', 'Message'), photo('closure.image', 'Photo', { ratio: 1.6, max: 1200 })]),
  ] },
  { id: 'visit', name: 'Map and messages', icon: MapPin, see: '/#visit', words: 'visit directions google maps location find us message box', say: (c) => c.brand.address, blocks: [
    block('', [part('visit', 'Show this section'), text('visit.title', 'Title', { half: true }), text('visit.script', 'Handwritten line', { half: true, hint: 'Shown in the phone app only' })]),
    block('Map', [link('visit.mapLink', 'Google Maps link', { hint: 'For the Directions buttons' }), own(OpenMapLink, { k: 'visit.mapLink' }), link('visit.mapEmbed', 'Link of the map on the page', { long: true, hint: 'In Google Maps: Share, Embed a map. Copy the link that starts with https://www.google.com/maps' }), slide('sizes.map.h', 'Map height', { min: 120, max: 700, step: 10, normal: 240, unit: 'px' }), slide('sizes.map.w', 'Map width', { min: 0, max: 1200, step: 20, normal: 0, say: (v) => (v ? `${v} px` : 'Half the page') })]),
    block('Message box', [text('visit.messageTitle', 'Title'), area('visit.messageText', 'Text')]),
  ] },
  { id: 'social', name: 'Social media', icon: Heart, see: '/#visit', words: 'instagram facebook tiktok youtube viber links round buttons whatsapp', say: (c) => { const l = c.social.filter((s) => s.url && s.show !== false).map((s) => kind(s.type)); return l.length ? l.join(', ') : 'No link yet'; }, blocks: [
    block('Your pages', [list('social', '', { add: 'Add a page', show: 'show', title: (s) => kind(s.type), sub: (s) => (s.url ? s.url.replace(/^https?:\/\/(www\.)?/, '') : 'No link yet, so it is not shown'), blank: () => ({ type: 'instagram', url: '', show: true }), fields: [pick('type', 'Which one', { options: KINDS }), link('url', 'Link'), yes('show', 'Show it')] })], 'They stand in the footer of every page.'),
    block('Round buttons', [yes('socialBar.show', 'Round buttons in the bottom corner'), yes('socialBar.whatsapp', 'With the WhatsApp button')]),
  ] },
  { id: 'footer', name: 'Footer', icon: Minus, see: '/#visit', words: 'bottom closing line', say: (c) => c.footer.line, fields: [text('footer.line', 'Closing line'), text('footer.note', 'Small note', { hint: 'Empty: not shown' })] },
  { id: 'seo', name: 'Google and shared links', icon: Search, see: false, words: 'seo search results title description link preview whatsapp facebook position latitude longitude', say: (c) => c.seo.title, top: GooglePreview, note: 'Hours, address, phone and menu prices go to Google by themselves. Google can take a few days to show a change.', blocks: [
    block('In Google', [text('seo.title', 'Title', { say: long(60) }), area('seo.description', 'Description', { say: long(150) })]),
    block('In shared links', [photo('seo.image', 'Photo', { ratio: 1.9, max: 1400, hint: 'Empty: the big photo of the first page' })]),
    block('Where the cafe is', [text('seo.city', 'Town', { half: true }), text('seo.region', 'Province', { half: true }), num('seo.lat', 'Latitude', { half: true, step: 0.000001, min: -90, max: 90 }), num('seo.lng', 'Longitude', { half: true, step: 0.000001, min: -180, max: 180 }), own(SpotOnMap, { k: 'seo' })]),
  ] },
];
