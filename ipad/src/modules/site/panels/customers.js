import { Star, UserPlus, Info, User, Download, ShieldCheck } from '../../../ui/icons';
import { rs } from '../../../core/format';
import { area, block, lines, link, list, num, photo, text, uid, yes } from '../f';
import { LoyaltyPreview } from '../previews';

export default [
  { id: 'accounts', name: 'Customer accounts', icon: ShieldCheck, see: false, words: 'features sign up login google hearts favourites review ask', say: (c) => (c.features.accounts === false ? 'Off' : 'On'), blocks: [
    block('Switches', [yes('features.accounts', 'Customers can make an account'), yes('features.googleSignIn', 'Sign in with Google'), yes('features.favourites', 'Hearts on menu items and a Favourites section'), yes('features.reviewAsk', 'Ask for a Google review an hour after a visit', { hint: 'In the app' })]),
    block('Words', [text('accounts.title', 'Title of the account box'), area('accounts.text', 'Text')]),
  ] },
  { id: 'loyalty', name: 'Loyalty points', icon: Star, see: false, words: 'points percent back reward birthday expiry rules features', say: (c) => (c.features.points === false ? 'Off' : `${c.loyalty.percent}% back`), top: LoyaltyPreview, blocks: [
    block('Collecting', [yes('features.points', 'Loyalty points'), num('loyalty.percent', 'Points back on each order', { unit: '%', step: 0.5, max: 100, half: true }), num('loyalty.rupeesPerPoint', 'One point is worth', { unit: 'Rs', step: 0.1, max: 1000, half: true })]),
    block('Using', [num('loyalty.minSpend', 'Points needed before they can be used', { unit: 'points', half: true }), num('loyalty.expiryMonths', 'Points run out after', { unit: 'months', min: 1, max: 120, half: true })]),
    block('Birthday', [num('loyalty.birthdayPoints', 'Birthday points', { unit: 'points', half: true, hint: '0: none' }), num('loyalty.birthdayDays', 'They last', { unit: 'days', min: 1, max: 365, half: true })]),
    block('Words', [text('loyalty.title', 'Name of the points'), area('loyalty.text', 'Short explanation'), lines('loyalty.rules', 'Rules on the points page', { hint: 'Empty: written from the numbers above.' })]),
  ] },
  { id: 'referral', name: 'Refer friends', icon: UserPlus, see: false, words: 'referral code friend welcome reward cap', say: (c) => (c.referral.on === false ? 'Off' : `${rs(c.referral.welcome)} off for the friend`), blocks: [
    block('', [yes('referral.on', 'Referrals are on'), num('referral.welcome', 'The friend, off the first order', { unit: 'Rs', half: true, max: 10000 }), num('referral.reward', 'The one who shared the code', { unit: 'points', half: true, max: 10000 }), num('referral.cap', 'Most one customer can get in all', { unit: 'points', half: true, hint: 'The welcome counts too' })]),
    block('Words', [text('referral.title', 'Title'), area('referral.text', 'Short explanation')]),
  ] },
  { id: 'faq', name: 'Questions and answers', icon: Info, see: false, words: 'faq help questions', say: (c) => `${c.faq.items.filter((q) => q.show !== false).length} questions`, note: 'In the app under Me, and on the website under account settings.', blocks: [
    block('', [text('faq.title', 'Title')]),
    block('Questions', [list('faq.items', '', { add: 'Add a question', show: 'show', title: (q) => q.q, sub: (q) => q.a || 'No answer yet', blank: () => ({ id: uid('faq'), q: 'New question', a: '', show: true }), fields: [text('q', 'Question'), area('a', 'Answer'), yes('show', 'Show this question')] })]),
  ] },
  { id: 'appmenu', name: 'Me page of the app', icon: User, see: false, words: 'app menu rows order profile', say: (c) => `${c.appMenu.rows.filter((r) => r.show !== false).length} rows`, note: 'Drag a row to move it. The app takes the new order by itself. Sign out always stays at the bottom.', blocks: [
    block('', [list('appMenu.rows', '', { fixed: true, show: 'show', title: (r) => r.label || r.id, fields: [text('label', 'Name shown in the app'), yes('show', 'Show this row')] })]),
  ] },
  { id: 'appcard', name: 'Get the app card', icon: Download, see: '/#visit', words: 'app store google play qr android iphone badge download launching soon', say: (c) => (c.appCard.show === false ? 'Hidden' : c.appCard.soon ? 'Launching soon' : 'Showing'), note: 'The QR always opens pickmecafe.com.np/app, which sends each phone to its own store.', blocks: [
    block('', [yes('appCard.show', 'Show the card'), yes('appCard.soon', 'Launching soon', { def: false, hint: 'Blurs the QR and shows both store buttons without links' }), text('appCard.title', 'Title'), area('appCard.text', 'Text'), text('appCard.qrText', 'Text beside the QR'), text('appCard.betaText', 'Line for testers', { when: (i, c) => c.appCard.soon, hint: 'The WhatsApp link follows it' })]),
    block('Links', [link('appCard.appStore', 'App Store'), link('appCard.googlePlay', 'Google Play'), link('appCard.apk', 'Android download', { hint: 'Only while the app is not on Google Play' })]),
    block('Official badges', [photo('appCard.appStoreBadge', 'App Store badge', { keep: true, ratio: 3 }), photo('appCard.googlePlayBadge', 'Google Play badge', { keep: true, ratio: 3 })], 'Not needed: without them the website draws its own buttons.'),
  ] },
];
