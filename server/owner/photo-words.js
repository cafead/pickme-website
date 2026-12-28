'use strict';
// The words of the photo maker: what each choice in the app adds to the picture's description, and what is refused.
// `name` is for Claude, `add` goes to the picture model (English). The first choice of each list is the usual one.
const CHOICES = {
  what: {
    '': { name: '', add: '' },
    coffee: { name: 'a cup of coffee', add: 'A freshly made cappuccino with latte art in a plain ceramic cup' },
    cold: { name: 'a cold drink', add: 'A tall glass of a cold cafe drink with ice and condensation on the glass' },
    cake: { name: 'a cake', add: 'A whole decorated cake on a simple cake stand with one slice cut' },
    dessert: { name: 'a dessert', add: 'A slice of creamy cheesecake on a small plate with a fork' },
    snack: { name: 'a snack', add: 'A warm cafe snack on a plate, freshly made' },
    breakfast: { name: 'a breakfast table', add: 'A cafe breakfast for two on a table, seen from slightly above' },
    place: { name: 'the cafe or its garden', add: 'A cosy cafe garden with small tables, plants and warm string lights' },
    party: { name: 'a birthday table', add: 'A small birthday table with a cake, candles and simple balloons' },
  },
  style: {
    photo: { name: 'real photo', add: 'Natural food photography, 50mm lens, shallow depth of field, true colours, realistic texture' },
    daylight: { name: 'soft daylight', add: 'Natural food photography in soft morning window light, airy, bright, gentle shadows' },
    dark: { name: 'dark cafe', add: 'Moody low-key food photography, dark background, one warm side light, deep shadows' },
    drawing: { name: 'drawing', add: 'Hand-drawn watercolour and ink illustration on cream paper, loose lines, soft washes' },
  },
  background: {
    '': { name: '', add: '' },
    white: { name: 'white', add: 'clean white background' },
    cream: { name: 'cream and gold', add: 'plain ivory background with one soft gold accent' },
    wood: { name: 'wooden table', add: 'on a worn wooden table' },
    marble: { name: 'marble', add: 'on a pale marble table top' },
    cafe: { name: 'inside a cafe', add: 'inside a cosy cafe, softly blurred behind' },
    garden: { name: 'garden', add: 'in a green cafe garden, softly blurred behind' },
    hills: { name: 'hills of Nepal', add: 'with green hills of Nepal far behind, softly blurred' },
  },
  season: {
    '': { name: '', add: '' },
    spring: { name: 'spring', add: 'spring blossoms nearby' },
    summer: { name: 'summer', add: 'bright summer feeling, fresh fruit nearby' },
    monsoon: { name: 'monsoon', add: 'rain on the window behind, cosy inside' },
    winter: { name: 'winter', add: 'cosy winter feeling, gentle steam, a knitted cloth' },
    dashain: { name: 'Dashain', add: 'decorated with orange marigolds and fresh green barley shoots for the Dashain festival' },
    tihar: { name: 'Tihar', add: 'marigold garlands and small glowing oil lamps for the Tihar festival' },
    newyear: { name: 'New Year', add: 'a little gold confetti and warm lights for New Year' },
    christmas: { name: 'Christmas', add: 'fir branches, small gold ornaments and warm lights' },
    holi: { name: 'Holi', add: 'soft clouds and small bowls of bright Holi colour powder' },
    love: { name: 'Valentine', add: 'red roses and a small candle' },
  },
  // Every size is under one megapixel, the smallest price of a picture.
  shape: {
    post: { name: 'post', add: 'Upright composition, the subject in the lower two thirds, calm empty space above', size: [912, 1136] },
    story: { name: 'story', add: 'Tall composition, the subject in the middle, calm empty space at the top and the bottom', size: [768, 1360] },
    wide: { name: 'wide', add: 'Wide composition, the subject to the right, calm empty space at the left', size: [1360, 768] },
    menu: { name: 'menu', add: 'Square composition, one dish alone in the middle, seen from slightly above, plain surroundings', size: [1024, 1024] },
  },
};

// Always added: no other brand, no writing (it comes out wrong), nobody who exists.
const ALWAYS = 'Plain unbranded cups, plates and packaging. No logos, no brand names, no lettering or watermark anywhere. No real or famous person; anyone in the picture is invented and seen from behind or out of focus.';

function compose(words, c, start) {
  const pick = (k) => CHOICES[k][c[k]].add;
  const subject = [words || pick('what'), words && c.what && !start ? `(${CHOICES.what[c.what].name})` : ''].filter(Boolean).join(' ');
  return [
    start ? `Start from image 0. Keep its food, drink or place recognisable: the same shape, colours and ingredients. ${subject ? `Change it like this: ${subject}` : 'Make it a better photo'}` : subject,
    pick('background'), pick('season'), pick('style'), pick('shape'), ALWAYS,
  ].filter(Boolean).map((t) => t.replace(/[\s.]+$/, '')).join('. ') + '.';
}

const BRANDS = ['starbucks', 'coca[- ]?cola', 'coke', 'pepsi', 'fanta', 'sprite', 'red ?bull', 'mc ?donald\'?s?', 'kfc', 'burger king', 'pizza hut', 'domino\'?s', 'subway', 'dunkin\'?', 'nescaf[eé]', 'nestl[eé]', 'kit ?kat', 'oreo', 'nutella', 'lavazza', 'illy', 'costa coffee', 'tim hortons', 'himalayan java', 'wai ?wai', 'maggi', 'cadbury', 'dairy milk', 'lotus biscoff', 'disney', 'marvel', 'pokemon', 'hello kitty', 'nike', 'adidas', 'gucci', 'apple logo', 'instagram logo', 'स्टारबक्स', 'कोकाकोला', 'पेप्सी', 'वाई ?वाई'];
const PEOPLE = ['celebrit(?:y|ies)', 'famous (?:person|people|face|actor|actress|singer|player)', 'film star', 'movie star', 'prime minister', 'president', 'messi', 'ronaldo', 'neymar', 'virat kohli', 'dhoni', 'sha(?:h )?rukh(?: khan)?', 'salman khan', 'deepika padukone', 'priyanka chopra', 'rajesh hamal', 'balen(?:dra)?(?: shah)?', 'narendra modi', 'taylor swift', 'bts', 'blackpink', 'selena gomez', 'elon musk', 'donald trump'];
const find = (list, words) => { const m = words.match(new RegExp(`(?:^|[^\\p{L}\\p{N}])(${list.join('|')})(?![\\p{L}\\p{N}])`, 'iu')); return m ? m[1] : ''; };
// '' when the words are fine, otherwise a sentence for the owner.
function refused(words) {
  const brand = find(BRANDS, words || '');
  if (brand) return `"${brand}" belongs to another company, so the picture must not show it. Take it out, or say what it is: a cola, a chocolate biscuit.`;
  const person = find(PEOPLE, words || '');
  if (person) return `The photo maker does not make pictures of real people ("${person}"). Write "a guest" or "a barista" instead.`;
  return '';
}
module.exports = { CHOICES, compose, refused };
