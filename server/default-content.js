'use strict';
// Starting content for the website. After first launch, everything here is
// edited from the admin page (#admin) and saved in the data folder.

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const photo = (id, w = 1400) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=75`;

// Stock photos to start with. Replace each one with your own photo in admin.
const ITEM_PHOTOS = {
  'Blueberry Cheese Cake': '1533134242443-d4fd215305ad', 'Strawberry Cheese Cake': '1565958011703-44f9829ba187',
  'Chocolate Cheese Cake': '1578985545062-69928b1d9587', 'Coconut Snow White Cheese Cake': '1535141192574-5d4897c12636',
  'Original Cheese Cake': '1524351199678-941a58a3df50', 'Coconut Cream Cake': '1588195538326-c5b1e9f80a1b',
  'Dark Chocolate Truffle Cake': '1606890737304-57a1ca8a5b62', 'Black Forest Cake': '1606313564200-e75d5e30476c',
  'White Forest Cake': '1542826438-bd32f43d626f', 'Red Velvet Cake': '1586788680434-30d324b2d46f',
  'Butterscotch Cake': '1571115177098-24ec42ed204d', 'Muffin (Cup Cake)': '1558961363-fa8fdf82db35', Cookie: '1499636136210-6f4ee915583e',
  Espresso: '1510591509098-f4fdc6d0ff04', Cappuccino: '1534778101976-62847782c213', Americano: '1551030173-122aabc4489c',
  'Cafe Latte': '1570968915860-54d5c301fa9f', Doppio: '1514432324607-a09d9b4aefdd', 'Long Black': '1497935586351-b67a49e012bf',
  'Iced Americano': '1517701550927-30cf4ba1dba5', 'Iced Latte': '1461023058943-07fcbe16d735', 'Iced Cappuccino': '1572490122747-3968b75cc699',
  'Iced Mocha': '1578314675249-a6910f80cc4e', 'Pick Me Double Shot on Ice': '1509042239860-f550ce710b93',
  'Virgin Mojito': '1513558161293-cdaf765ed2fd', 'Shirley Temple': '1551024709-8f23befc6f87', 'Virgin Pina Colada': '1546171753-97d7676e4602',
  'Virgin Daiquiri': '1560512823-829485b8bf24', Cinderella: '1536935338788-846bb9981813', 'Virgin Bellini': '1563223771-5fe4038fbfc9',
  'Virgin Margarita': '1514362545857-3bc16c4c7d1b', 'Blue Lagoon': '1560512823-829485b8bf24',
  'Chocolate Milkshake': '1572490122747-3968b75cc699', 'Strawberry Milkshake': '1579954115545-a95591f28bfc', 'Blueberry Milkshake': '1553177595-4de2bb0842b9',
  'Matcha Latte': '1536256263959-770b48d82b0a', 'Strawberry Matcha Latte': '1515823064-d6e0c04616a7', 'Blueberry Matcha Latte': '1536256263959-770b48d82b0a',
  'Iced Cherry Chai Latte': '1576092768241-dec231879fc3', 'Hot Chocolate': '1542990253-0d0f5be5f0ed', 'Hot Milk': '1550583724-b2692b85b150',
  'Jasmine Tea': '1576092768241-dec231879fc3', 'Green Tea': '1627435601361-ec25f5b1d0e5', 'Black Tea': '1594631252845-29fc4cc8cde9', Water: '1548839140-29a749e1cf4d',
  'Hot Dog (Chicken)': '1619740455993-9e612b1af08a', 'Hot Dog (Veg)': '1619740455993-9e612b1af08a',
  'Sandwich (Chicken)': '1528735602780-2552fd46c7af', 'Sandwich (Veg)': '1528735602780-2552fd46c7af',
  Brownie: '1606313564200-e75d5e30476c', 'Brownie with Icecream': '1563805042-7684c019e1cb', Vanilla: '1570197788417-0e82375c9371',
  Chocolate: '1563805042-7684c019e1cb',
};
const GROUP_PHOTOS = { tea: '1561336313-0bd5e0b27ec8', ramen: '1569718212165-3a8278d5f624', 'ice-cream': '1497034825429-c343d7c6a68f' };

function cat(name, note, rows) {
  const id = slug(name);
  return {
    id, name, note,
    items: rows.map(([itemName, prices, extra]) => {
      const pid = ITEM_PHOTOS[itemName] || GROUP_PHOTOS[id];
      return {
        id: `${id}-${slug(itemName)}`,
        name: itemName,
        desc: '',
        badge: '',
        image: pid ? photo(pid, 600) : '',
        available: true,
        tags: [],
        prices,
        ...(extra || {}),
      };
    }),
  };
}
const one = (p) => [{ label: '', price: p }];
const two = (a, b, la = 'Regular', lb = 'Large') => [{ label: la, price: a }, { label: lb, price: b }];
const cake = (slice, pound, half, size = '1 Pound') => [
  { label: 'Slice', price: slice },
  ...(half ? [{ label: 'Half Pound', price: half, whole: true }] : []),
  { label: size, price: pound, whole: true },
];
// Every whole cheesecake is one and a half pounds.
const cheese = (slice, price) => cake(slice, price, 0, '1½ Pound');

module.exports = {
  brand: {
    name: 'Pick Me Cafe',
    shortName: 'Pick Me',
    logo: '/img/logo.png',
    tagline: 'Coffee • Cakes • Icecream',
    address: 'Sigreni, Hetauda-12, Makawanpur, Nepal',
    phone: '9768578666',
    whatsapp: '9779768578666',
    open: '07:00',
    close: '20:00',
    hoursText: '7 AM to 8 PM, every day',
  },
  theme: {
    bg: '#FBF6EE',
    surface: '#FFFDF9',
    ink: '#3B2A1A',
    muted: '#6F5B48',
    accent: '#8C6A2E',
    gold: '#C4A265',
    fontDisplay: 'Marcellus',
    fontScript: 'Allura',
    fontBody: 'Jost',
    button: '#8C6A2E',
    radius: 18,
    headingScale: 1,
    bodySize: 16,
    width: 1180,
    heroHeight: 760,
    blend: true,
    animations: true,
    motion: false, // off for customers until the owner switches it on (17 Dec 2026: "Put it on, switched off"); ?motion=1 previews it
    sectionGap: 56,
    border: 'gold',
  },
  sections: [
    { id: 'hero', label: 'Home', show: true, nav: true },
    { id: 'highlights', label: 'Specialities', show: true, nav: false },
    { id: 'events', label: 'Events', show: true, nav: false },
    // Barista School (8 Dec 2026): a short section on the home page and the full page at /school.
    { id: 'school', label: 'Barista School', show: true, nav: true, place: 'both' },
    // place: 'page' = its own page (/menu, /cake, /gallery), 'home' = on the home page, 'both'.
    { id: 'menu', label: 'Menu', show: true, nav: true, place: 'page' },
    { id: 'cake', label: 'Order a Cake', show: true, nav: true, place: 'page' },
    { id: 'booking', label: 'Book a Table', show: true, nav: true },
    { id: 'story', label: 'Our Story', show: true, nav: true },
    { id: 'gallery', label: 'Gallery', show: true, nav: true, place: 'page' },
    { id: 'moments', label: 'Guest moments', show: true, nav: false, place: 'page' },
    { id: 'reviews', label: 'Reviews', show: true, nav: true },
    { id: 'visit', label: 'Visit', show: true, nav: true },
  ],
  hero: {
    script: 'Welcome to',
    title: 'Pick Me Cafe',
    line: 'Coffee • Cheesecake • Mocktails',
    tagline: 'Little moments, beautiful memories.',
    button: 'Explore Our Menu',
    button2: 'Book a Table',
    button3: 'Order a Cake',
    card: { show: true, image: photo('1533134242443-d4fd215305ad', 300), label: 'House speciality', title: 'Cheesecake', text: 'By the slice, or pre-order a whole one' },
    image: photo('1554118811-1e0d58224f24', 1800),
    layout: 'right',
    glass: true,
    glassText: '',
    glassXmas: 'Merry Christmas',
    greet: { show: true, line: 'Happy New Year', big: '2027', until: '2027-01-14' },
    marquee: 'Fresh espresso • Baked cheesecake • Handmade mocktails • Ice cream • Celebration cakes',
  },
  highlights: {
    script: 'What we do best',
    title: 'Three things we are known for',
    cards: [
      { title: 'Coffee', text: 'Espresso, cappuccino and iced coffee, made to order.', image: photo('1509042239860-f550ce710b93', 900), category: 'hot-coffee' },
      { title: 'Cheesecake', text: 'Blueberry, strawberry, chocolate and coconut snow white.', image: photo('1533134242443-d4fd215305ad', 900), category: 'cheesecake' },
      { title: 'Mocktails', text: 'Virgin mojito, blue lagoon, pina colada and more.', image: photo('1513558161293-cdaf765ed2fd', 900), category: 'mocktails' },
    ],
  },
  events: {
    script: 'Happening at Pick Me',
    title: 'Events & specials',
    seconds: 5,
    // Where the photo starts, in % of the box width from the left edge (computers). 0 = the photo fills the whole box.
    photoStart: 0,
    items: [
      {
        id: 'christmas-week', template: 'christmas', enabled: true, tag: 'Christmas Week', title: 'Christmas theme cakes',
        text: 'Our Christmas cakes and drinks arrive for Christmas Week, 19 to 25 December. Pre-order your cake now.',
        image: photo('1512389142860-9c449e58a543', 1600), button: 'See the Christmas specials', link: '', start: '2026-11-17', days: 39,
        message: 'Choose your Christmas cake, tell us the name to write on it, and grab it on the day.',
        menuTitle: 'Christmas specials',
        photos: [],
        menu: [],
      },
      {
        id: 'christmas-tables', template: '', enabled: true, tag: 'Christmas Week', title: 'Celebrate with friends',
        text: 'Book a table for your group, and tell us the cake and decoration you want ready when you arrive.',
        image: photo('1513558161293-cdaf765ed2fd', 1600), button: 'Book a table', link: '#booking', start: '2026-11-17', days: 39,
        message: '', menuTitle: '', photos: [], menu: [],
      },
    ],
  },
  // Days to plan themed cakes for. The admin page reminds you before each one.
  // rule: fixed = same English date every year (md MM-DD); bs = same Nepali date (md MM-DD);
  // nth = nth weekday of a month (month 1-12, weekday 0=Sunday, n); dates = changes every year, so list the dates.
  eventTemplates: [
    { key: 'christmas', name: 'Christmas', rule: 'fixed', md: '12-25', remind: 14, before: 7, tag: 'Christmas Week', title: 'Christmas theme cakes', text: 'Christmas cakes, cookies and winter drinks for the season.', message: 'Choose your Christmas cake and grab it on the day.' },
    { key: 'new-year', name: 'English New Year', rule: 'fixed', md: '01-01', remind: 14, before: 5, tag: 'New Year', title: 'New Year party cakes', text: 'Welcome the new year with a cake to share.', message: 'Pick your New Year cake and we will have it ready.' },
    { key: 'valentine', name: "Valentine's Day", rule: 'fixed', md: '02-14', remind: 14, before: 7, tag: "Valentine's Day", title: "Valentine's cakes for two", text: 'Heart cakes, red velvet and drinks for two.', message: 'Choose a cake for someone special and write their name on it.' },
    { key: 'womens-day', name: "Women's Day", rule: 'fixed', md: '03-08', remind: 14, before: 4, tag: "Women's Day", title: "Women's Day specials", text: 'A treat for the women who inspire us.', message: 'Pick a cake or a box of cookies to say thank you.' },
    { key: 'holi', name: 'Holi', rule: 'dates', dates: '2027-03-21', usual: 'March', remind: 14, before: 5, tag: 'Holi', title: 'Holi colour treats', text: 'Colourful cakes and cool drinks for Holi.', message: 'Grab a colourful cake for your Holi party.' },
    { key: 'nepali-new-year', name: 'Nepali New Year', rule: 'bs', md: '01-01', remind: 14, before: 7, tag: 'Naya Barsha', title: 'Nepali New Year cakes', text: 'Celebrate the new year with family and a cake.', message: 'Choose your New Year cake and we will have it ready.' },
    { key: 'mothers-day-nepal', name: "Mother's Day (Mata Tirtha Aunsi)", rule: 'dates', dates: '', usual: 'April or May', remind: 14, before: 7, tag: "Mother's Day", title: "Mother's Day cakes", text: 'Say thank you to your mother with her favourite cake.', message: 'Choose a cake for your mother and write her name on it.' },
    { key: 'mothers-day', name: "International Mother's Day", rule: 'nth', month: 5, weekday: 0, n: 2, remind: 14, before: 7, tag: "Mother's Day", title: "Mother's Day cakes", text: 'Say thank you to your mother with her favourite cake.', message: 'Choose a cake for your mother and write her name on it.' },
    { key: 'fathers-day', name: "International Father's Day", rule: 'nth', month: 6, weekday: 0, n: 3, remind: 14, before: 7, tag: "Father's Day", title: "Father's Day cakes", text: 'Special cakes and cookies for dad.', message: 'Choose your cake and grab it for dad.' },
    { key: 'teachers-day', name: "Teachers' Day (Guru Purnima)", rule: 'dates', dates: '', usual: 'July', remind: 14, before: 7, tag: "Teachers' Day", title: "Teachers' Day cakes", text: 'Thank your teachers with a cake from the whole class.', message: 'Order a cake for your teacher and we will write the message.' },
    { key: 'friendship-day', name: 'Friendship Day', rule: 'nth', month: 8, weekday: 0, n: 1, remind: 14, before: 5, tag: 'Friendship Day', title: 'Friendship Day treats', text: 'Bring your friends for cake and mocktails.', message: 'Pick a cake to share with your friends.' },
    { key: 'fathers-day-nepal', name: "Father's Day (Kushe Aunsi)", rule: 'dates', dates: '', usual: 'August or September', remind: 14, before: 7, tag: "Father's Day", title: "Father's Day cakes", text: 'Special cakes and cookies for dad.', message: 'Choose your cake and grab it for dad.' },
    { key: 'teej', name: 'Teej', rule: 'dates', dates: '', usual: 'August or September', remind: 14, before: 5, tag: 'Teej', title: 'Teej specials', text: 'Red velvet cakes and treats for Teej.', message: 'Choose your Teej cake and grab it on the day.' },
    { key: 'childrens-day', name: "Children's Day", rule: 'bs', md: '05-29', remind: 14, before: 5, tag: "Children's Day", title: "Children's Day treats", text: 'Fun cakes, cupcakes and ice cream for the kids.', message: 'Pick a cake the kids will love.' },
    { key: 'dashain', name: 'Dashain', rule: 'dates', dates: '', usual: 'September or October', remind: 21, before: 10, tag: 'Dashain', title: 'Dashain celebration cakes', text: 'Cakes for family gatherings this Dashain.', message: 'Order your Dashain cake early and pick it up on the day.' },
    { key: 'halloween', name: 'Halloween', rule: 'fixed', md: '10-31', remind: 14, before: 7, tag: 'Halloween', title: 'Spooky Halloween cakes', text: 'Pumpkin, chocolate and spooky cupcakes.', message: 'Choose your Halloween cake if you dare.' },
    { key: 'tihar', name: 'Tihar', rule: 'dates', dates: '', usual: 'October or November', remind: 21, before: 7, tag: 'Tihar', title: 'Tihar sweets and cakes', text: 'Cakes and sweet boxes for Bhai Tika and Laxmi Puja.', message: 'Choose your Tihar cake or sweet box and grab it on the day.' },
  ],
  menu: {
    script: 'Our Menu',
    title: 'Pick what you love',
    note: 'All prices in NPR. Delivery inside Hetauda costs Rs. 150 (Rs. 250 over 9 km by road).',
    layout: 'list',
    // Small marks on items (veg, eggless...) and the search box above the tabs.
    marks: { show: true, filter: true },
    // On the menu page, show live events ("Happening at Pick Me") under the menu.
    showEvents: true,
    search: true,
    categories: [
      cat('Hot Coffee', '', [
        ['Espresso', two(140, 200, 'Single', 'Double')],
        ['Cappuccino', two(170, 220)],
        ['Americano', two(165, 215)],
        ['Cafe Latte', two(170, 230)],
        ['Doppio', one(220)],
        ['Long Black', two(150, 210)],
      ]),
      cat('Iced Coffee', '', [
        ['Iced Americano', two(175, 210)],
        ['Iced Latte', two(260, 300)],
        ['Iced Cappuccino', two(260, 300)],
        ['Iced Mocha', two(240, 290)],
        ['Pick Me Double Shot on Ice', two(230, 270), { badge: 'House special' }],
      ]),
      cat('Cheesecake', 'Whole cheesecakes need 4 hours notice.', [
        ['Blueberry Cheese Cake', cheese(270, 2600)],
        ['Strawberry Cheese Cake', cheese(270, 2600)],
        ['Chocolate Cheese Cake', cheese(280, 2600)],
        ['Coconut Snow White Cheese Cake', cheese(290, 2900)],
        ['Original Cheese Cake', cheese(250, 2500)],
      ]),
      cat('Mocktails', '', [
        ['Virgin Mojito', one(300)],
        ['Shirley Temple', one(440)],
        ['Virgin Pina Colada', one(495)],
        ['Virgin Daiquiri', one(500)],
        ['Cinderella', one(400)],
        ['Virgin Bellini', one(480)],
        ['Virgin Margarita', one(550)],
        ['Blue Lagoon', one(400)],
      ]),
      cat('Cakes & Pastries', 'Whole cakes need 4 hours notice.', [
        ['Coconut Cream Cake', cake(170, 1700)],
        ['Dark Chocolate Truffle Cake', cake(195, 1600)],
        ['Black Forest Cake', cake(120, 900, 650)],
        ['White Forest Cake', cake(130, 900, 650)],
        ['Red Velvet Cake', cake(170, 2000)],
        ['Butterscotch Cake', cake(170, 1800)],
        ['Muffin (Cup Cake)', one(100)],
        ['Cookie', one(20)],
      ]),
      cat('Shakes & Lattes', '', [
        ['Chocolate Milkshake', one(250)],
        ['Strawberry Milkshake', one(270)],
        ['Blueberry Milkshake', one(280)],
        ['Matcha Latte', one(385)],
        ['Strawberry Matcha Latte', one(390)],
        ['Blueberry Matcha Latte', one(395)],
        ['Iced Cherry Chai Latte', one(375)],
        ['Hot Chocolate', one(200)],
        ['Hot Milk', one(150)],
      ]),
      cat('Tea', '', [
        ['Jasmine Tea', one(120)],
        ['Regular Tea', one(50)],
        ['Masala Tea', one(100)],
        ['Green Tea', one(110)],
        ['Black Tea', one(40)],
        ['Hot Lemon + Honey', one(150)],
        ['Water', one(20)],
      ]),
      cat('Ice Cream', '', [
        ['Strawberry', one(180)],
        ['Butterscotch', one(140)],
        ['Brownie', one(220)],
        ['Brownie with Icecream', one(300)],
        ['Blueberry', one(180)],
        ['Chocolate', one(150)],
        ['Vanilla', one(165)],
        ['Caramel', one(170)],
        ['Oreo', one(180)],
        ['Chocolate Chip', one(180)],
        ['Coconut', one(185)],
        ['Cherry', one(200)],
        ['Imported Ice Cream of Choice', one(200)],
        ['21st Love', one(185)],
        ['Choco Bar', one(200)],
        ['Butter Bar', one(160)],
        ['Cup Ice-Cream', one(110)],
        ['Cookies and Cream', one(180)],
      ]),
      cat('Snacks', '', [
        ['Hot Dog (Chicken)', one(265), { tags: ['nonveg'] }],
        ['Hot Dog (Veg)', one(0), { available: false, tags: ['veg'] }],
        ['Sandwich (Chicken)', one(280), { tags: ['nonveg'] }],
        ['Sandwich (Veg)', one(250), { tags: ['veg'] }],
      ]),
      cat('Ramen', '', [
        ['Veg Ramen', one(290), { tags: ['veg'] }],
        ['Egg Ramen', one(360), { tags: ['nonveg'] }],
        ['Sausage Ramen', one(390), { tags: ['nonveg'] }],
        ['Mix Ramen', one(430), { tags: ['nonveg'] }],
      ]),
    ],
  },
  cake: {
    script: 'For your celebration',
    title: 'Order a cake for later',
    text: 'Birthday, anniversary or a surprise. Pick the cake, tell us the name to write on it, and choose when you want it.',
    image: photo('1464349095431-e9a21285b5f3', 1200),
    noticeHours: 4,
    button: 'Continue',
    // How many people one pound of cake serves, for the guide next to each size.
    // A photo for each cake (menu item id: photo). Empty means the cake's menu photo is used.
    photos: {},
    serveMin: 4,
    serveMax: 6,
    // Choices on a whole cake. Prices are per pound when "perPound" is on. Extra notice is in hours.
    options: [
      { id: 'candles', name: 'Candles and a cake knife', note: '', price: 0, perPound: false, notice: 0, show: true },
      { id: 'eggless', name: 'Eggless', note: '', price: 100, perPound: true, notice: 0, show: false },
      { id: 'sugarfree', name: 'Sugar-free', note: '', price: 100, perPound: true, notice: 0, show: false },
      { id: 'photo', name: 'Photo printed on top', note: 'Add your photo at the next step', price: 300, perPound: false, notice: 48, show: false },
    ],
    // Things sold with a whole cake (not with a slice), chosen by number. One shows to guests once it has a price.
    addons: [
      { id: 'fountain', name: 'Fountain candle', price: 0, show: true },
      { id: 'spray', name: 'Party spray', price: 0, show: true },
      { id: 'popper', name: 'Party popper', price: 0, show: true },
      { id: 'tiara', name: 'Tiara', price: 0, show: true },
      { id: 'hat', name: 'Birthday hat', price: 0, show: true },
      { id: 'number-candle', name: 'Number candle', price: 0, show: true },
    ],
  },
  booking: {
    script: 'Save your seat',
    title: 'Book a table',
    text: 'Choose a date and tell us how many people are coming. We will call or message you to confirm.',
    image: photo('1559925393-8be0ec4767c8', 1200),
    maxPeople: 30,
    seating: 'Main lounge, Quiet corner table, Celebration group table',
    button: 'Request booking',
  },
  story: {
    script: 'Our Story',
    title: 'Pick Me Cafe',
    text: 'A cosy place in Sigreni where coffee, cake and ice cream come together. Come to relax, to celebrate, or just for a slice of cheesecake.',
    side: 'Good Food, Good Mood',
    image: photo('1501339847302-ac426a4a7cbb', 1600),
  },
  gallery: {
    script: 'Our Gallery',
    title: '',
    images: [
      { image: photo('1495474472287-4d71bcdd2085', 900), caption: 'Morning coffee', tag: 'Coffee bar' },
      { image: photo('1578985545062-69928b1d9587', 900), caption: 'Celebration cakes', tag: 'Cakes' },
      { image: photo('1563805042-7684c019e1cb', 900), caption: 'Ice cream', tag: 'Ice cream' },
      { image: photo('1517248135467-4c7edcad34c4', 900), caption: 'Our space', tag: 'Sigreni' },
      { image: photo('1536935338788-846bb9981813', 900), caption: 'Mocktails', tag: 'Cold bar' },
    ],
  },
  // Albums of guest photos. Each shows from its date for a number of days, then hides itself.
  moments: {
    script: 'Guest moments',
    title: 'Smiles at Pick Me',
    text: 'Our guests, our favourite part of the day. Find yourself here.',
    privacy: 'Want a photo of you removed? Message us on WhatsApp and we will take it down.',
    albums: [],
  },
  reviews: {
    script: 'Kind words',
    title: 'What our guests say',
    formTitle: 'Leave a review',
    // In Google Business Profile, "Ask for reviews" gives a link that opens the review box. Paste it here.
    googleLink: 'https://g.page/r/CckcWxfTyjsMEBM/review',
    googleAsk: 'Enjoyed it? A Google review helps a small cafe a lot.',
    googleButton: 'Review us on Google',
    rating: '',
    count: '',
    // Google reviews shown as cards (27 Nov 2026), copied word for word from the cafe's Google page.
    // Blocks separated by an empty line: first line = name, then the review.
    googleQuotes: [
      'Bishwash Khatri\nWhile traveling to Chitwan, I stopped in Hetauda to take a little rest. I heard about this cafe and decided to give it a visit. Honestly, I’m so glad I did! The cheesecake and the drink were absolutely amazing. Loved the experience! ❤️',
      'Pushpa Thing\nReally beautiful cafe with a lovely atmosphere! The place looks clean, cozy, and welcoming. The staff are friendly, and the overall experience is wonderful. A perfect place to enjoy coffee, cake, and spend some quality time. Highly recommended! ❤️',
      'Ramesh Bohora\nmy friend suggested me this cafe and im so glad i visited, the place is so aesthetic and the food were so delicious',
      'Kristan Dharel\nVery good customer service, food was also good, highly recommended',
    ].join('\n\n'),
    thanks: 'Thank you. Your review will appear here after we read it.',
  },
  visit: {
    script: 'Find us',
    title: 'Visit Pick Me Cafe',
    mapLink: 'https://maps.app.goo.gl/FLCbKPk2KrxUKMND6',
    mapEmbed: 'https://www.google.com/maps?q=27.415735,84.985909&z=17&output=embed',
    messageTitle: 'Send us a message',
    messageText: 'Your message opens in WhatsApp, so we can reply to you there.',
  },
  social: [
    { type: 'instagram', url: '', show: true },
    { type: 'facebook', url: '', show: true },
    { type: 'tiktok', url: '', show: true },
  ],
  // Choices customers can add to a drink (less sugar, extra shot...). Each set applies to the menu groups listed.
  extras: {
    show: true,
    title: 'Make it yours',
    groups: [
      { id: 'coffee', name: 'Coffee', categories: ['hot-coffee', 'iced-coffee'], show: true, options: [
        { id: 'less-sugar', name: 'Less sugar', price: 0, show: true },
        { id: 'no-sugar', name: 'No sugar', price: 0, show: true },
        { id: 'extra-shot', name: 'Extra shot', price: 60, show: false },
        { id: 'whipped-cream', name: 'Whipped cream', price: 50, show: false },
      ] },
      { id: 'cold', name: 'Cold drinks', categories: ['iced-coffee', 'mocktails', 'shakes-lattes'], show: true, options: [
        { id: 'less-ice', name: 'Less ice', price: 0, show: true },
        { id: 'no-ice', name: 'No ice', price: 0, show: true },
      ] },
      { id: 'tea', name: 'Tea', categories: ['tea'], show: true, options: [
        { id: 'less-sugar', name: 'Less sugar', price: 0, show: true },
        { id: 'no-sugar', name: 'No sugar', price: 0, show: true },
      ] },
    ],
  },
  // "Goes well with" suggestions in the cart: when the cart has something from the first group, suggest items from the second.
  upsell: {
    show: true,
    title: 'Goes well with your order',
    pairs: [
      { from: 'hot-coffee', to: 'cheesecake' },
      { from: 'iced-coffee', to: 'cheesecake' },
      { from: 'tea', to: 'cakes-pastries' },
      { from: 'mocktails', to: 'snacks' },
    ],
  },
  // What Google and link previews (WhatsApp, Facebook) show.
  seo: {
    title: 'Pick Me Cafe | Coffee, Cheesecake and Mocktails in Hetauda',
    description: 'Pick Me Cafe in Sigreni, Hetauda-12. Coffee, cheesecake, mocktails and ice cream. Order online, book a table or pre-order a cake. Open 7 AM to 8 PM every day.',
    image: '',
    city: 'Hetauda',
    region: 'Bagmati Province',
    lat: 27.415735,
    lng: 84.985909,
  },
  // The round buttons in the bottom corner of every page.
  socialBar: { show: true, whatsapp: true },
  // Shown when the cafe is closed for a day (or until a date).
  closure: {
    on: false,
    title: 'We are closed today',
    text: 'Sorry, the cafe is closed today. We will be back tomorrow at 7 AM.',
    image: '',
    until: '',
    allowLater: true,
  },
  payment: {
    deliveryFee: 150,
    // Version 2.0.1: further than farKm from the cafe (map pin), delivery costs farFee instead.
    farFee: 250,
    farKm: 9,
    deliveryNote: 'Delivery inside Hetauda only.',
    esewa: { enabled: true, name: 'eSewa', qr: '', account: '' },
    fonepay: { enabled: true, name: 'Fonepay', qr: '', account: '' },
    instructions: 'Scan the QR, pay the total, then upload a screenshot of the payment. You can also pay later at the counter or on delivery.',
  },
  footer: {
    line: 'Coffee. Cakes. Icecream.',
    note: '',
  },
  // Sizes set by dragging in admin ("Edit layout"), and photo positions and zoom.
  // Version 11: switches for the new parts, so any of them can be turned off from admin without a new version.
  features: { accounts: true, points: true, tableButtons: true, soldOut: true, liveStatus: true, orderAgain: true, googleSignIn: true, cod: true, mapPin: true, driverTracking: true, favourites: true, referrals: true, offers: true, reviewAsk: true, googleMap: true, fonepayCheckout: false },
  // 13 Dec 2026 (owner): the Christmas look for the website and the customers' app. On between the two dates (Nepal
  // days, both included), then the normal look comes back by itself. look: velvetroyal (velvet green with royal red,
  // the owner's choice) | velvet | royal | frost (winter white). Each effect has its own switch.
  christmas: { on: true, look: 'velvetroyal', from: '2026-12-15', to: '2027-01-01', snow: true, garland: true, sleigh: true, elf: true, frames: true },
  // 13 Dec 2026: SMS to customers about their order (Sparrow SMS; sent only while SPARROW_SMS_TOKEN and SPARROW_SMS_FROM
  // are set on Railway, to Nepali mobiles). {id} = order number, {link} = the order's tracking link, {rider} = the
  // rider's name and phone, {phone} = the cafe's phone.
  sms: {
    orders: false, received: true, ready: true, onway: true, cancelled: true,
    receivedText: 'Pick Me Cafe: we have received your order {id} and are preparing it. Follow it here: {link}',
    readyText: 'Pick Me Cafe: your order {id} is ready for pickup. See you soon!',
    onwayText: 'Pick Me Cafe: your order {id} is on the way. Rider: {rider}. Follow it: {link}',
    cancelledText: 'Pick Me Cafe: your order {id} was cancelled. Questions? Call us on {phone}.',
  },
  // 13 Dec 2026 (owner): which ways customers can order online (website and app). Off = hidden and refused. Guests who
  // scanned a table QR can still order to their table, and whole cakes can still be picked up.
  ordering: { dinein: true, pickup: true, delivery: true },
  // Version 12: where the cafe is and how far it delivers (Hetauda only). The map pin must be inside the circle.
  delivery: { on: true, lat: 27.4287, lng: 85.0322, radiusKm: 9, noAnswerMin: '1', note: 'We deliver inside Hetauda.' },
  // Loyalty points: a share of each finished order comes back as points (1 point = Rs. 1 by default).
  // Version 16: refer a friend. The friend gets Rs. 100 off their first order, you get 100 points when it is done.
  referral: {
    on: true, welcome: 100, reward: 100, cap: 500,
    title: 'Refer friends',
    text: 'Give your code to a friend. They get Rs. 100 off their first order, and you get 100 Pick Me points when it is done.',
  },
  loyalty: {
    percent: 2, rupeesPerPoint: 1, minSpend: 50, expiryMonths: 12, birthdayPoints: 100, birthdayDays: 7,
    title: 'Pick Me points',
    text: 'Every order gives you 2% back as points. 1 point = Rs. 1 off a later order.',
    // Next build (7 Dec 2026): the rules on the points page, one rule a line. Empty = written from the numbers above.
    rules: '',
  },
  // Barista School (owner, 8 Dec 2026): barista, mocktail and waiter classes. The fee is never shown: guests ask
  // through the website message box or WhatsApp. Text lists are one item a line. `certificates` stay private:
  // /api/content leaves them out for everyone but the owner, and /api/school/certificate checks one number.
  school: {
    // live false = only the owner's login sees the school and "Work at Pick Me" (owner, 8 Dec 2026: check it first).
    live: false,
    script: 'Learn with us',
    title: 'Pick Me Barista School',
    text: 'Learn coffee, mocktails and table service inside a working cafe, right here in Hetauda. Small groups, real machines and a small fee.',
    image: photo('1510591509098-f4fdc6d0ff04', 1800),
    batch: { show: true, title: 'Next batch', date: '', seats: '', text: 'Ask us for the start date of the next batch.' },
    classesTitle: 'Our classes',
    classes: [
      {
        id: 'barista', title: 'Barista class', length: '10 days · 2 hours a day', image: photo('1570968915860-54d5c301fa9f', 900),
        text: 'From the coffee bean to a cup you are proud of, on our own espresso machine.',
        learn: 'Coffee from farm to cup, and Nepali coffee\nThe espresso machine and the grinder\nPulling a good espresso shot\nSteaming silky milk\nLatte art: heart, tulip and rosetta\nEvery coffee on our menu, hot and iced\nMatcha, chai and hot chocolate\nCleaning, hygiene and working fast at the counter',
      },
      {
        id: 'mocktail', title: 'Mocktail class', length: '3 days · 2 hours a day', image: photo('1513558161293-cdaf765ed2fd', 900),
        text: 'Fresh, colourful drinks without alcohol, made the way we make them for our guests.',
        learn: 'Bar tools and glasses\nSyrups, fresh fruit and ice\nBalancing sweet, sour and fizz\nGarnish and presentation\nOur mocktails: virgin mojito, blue lagoon, pina colada, Shirley Temple and more\nWorking clean and safe behind the bar',
      },
      {
        id: 'waiter', title: 'Waiter and service class', length: '5 days · 2 hours a day', image: photo('1554118811-1e0d58224f24', 900),
        text: 'The skills that make guests come back: a warm welcome, good manners and calm service.',
        learn: 'Greeting and seating guests\nTaking an order and suggesting dishes\nCarrying trays and serving at the table\nSetting and clearing tables\nHandling a complaint politely\nGrooming, hygiene and teamwork\nBilling and payments at the counter',
      },
    ],
    // Page polish (owner, 8 Dec 2026): numbers band, latte art you will pour, "which class is for me?" quiz, tools.
    stats: '10 days\n20 hours\n30+ drinks\n1 certificate',
    poursTitle: 'What you will pour',
    pours: 'Day 5: your first heart\nDay 7: the tulip\nDay 10: the rosetta',
    quizTitle: 'Which class is for me?',
    quizText: 'Three quick questions and we will suggest one.',
    toolsTitle: 'Tools you will use',
    tools: [
      { icon: 'machine', name: 'Espresso machine', text: 'The heart of the bar. It pushes hot water through finely ground coffee at high pressure to make an espresso shot in about 25 to 30 seconds, and its steam wand turns milk silky.' },
      { icon: 'grinder', name: 'Grinder', text: 'Grinds the beans fresh for every shot. You learn to set it finer or coarser until the shot runs just right.' },
      { icon: 'tamper', name: 'Tamper', text: 'Presses the ground coffee flat and firm in the basket, so the water flows through it evenly.' },
      { icon: 'jug', name: 'Milk jug', text: 'A steel pitcher with a pointed spout. You steam milk in it and pour the heart, tulip and rosetta from it.' },
      { icon: 'scale', name: 'Scale and timer', text: 'Weighs the coffee in and the espresso out, and times the shot, so every cup tastes the same.' },
      { icon: 'shaker', name: 'Shaker and jigger', text: 'For mocktails: the jigger measures, the shaker mixes and chills fruit, syrup and ice.' },
    ],
    // Three levels (owner, 8 Dec 2026), each with its own long scrolling page at /school/<id>.
    levels: [
      {
        id: 'foundation', level: 'Level 1', tag: 'Beginner', name: 'Barista Foundation', length: '10 days · 2 hours a day',
        headline: 'Pull. Steam. Pour.',
        text: 'Your first ten days behind a real espresso machine. Start from zero and finish with a cup you are proud to serve.',
        image: photo('1563311977-d285756282dc', 1800),
        tags: 'Espresso, Milk, Latte art, Cafe menu',
        bars: { hands: 80, career: 55, difficulty: 30 },
        highlightsTitle: 'Get the highlights.',
        highlights: [
          { title: 'Real machine, from day one', text: 'You learn on the espresso machine we serve our guests with.', image: photo('1542067953-528621275a71', 900) },
          { title: 'Small groups', text: 'Everyone gets their hands on the machine, every day.', image: photo('1580644043501-627f569f7e25', 900) },
          { title: 'Your first latte art', text: 'A heart by the middle of the class. A rosetta by the end.', image: photo('1512568400610-62da28bc8a13', 900) },
          { title: 'The whole coffee menu', text: 'Espresso, americano, cappuccino, latte and the iced ones too.', image: photo('1558416165-5fb04b79b0e7', 900) },
          { title: 'A certificate with your name', text: 'Pass the practical test and take it home.', image: photo('1650097364104-eef0e54af0da', 900) },
        ],
        chapters: [
          { kicker: 'The bean', title: 'It starts long before the cup.', text: 'Where coffee grows, how it is roasted and why it tastes the way it does. You taste Nepali coffee next to coffee from other countries and learn to say what you taste.', facts: 'Farm to cup\nNepali coffee\nTasting', image: photo('1607681034540-2c46cc71896d', 1400) },
          { kicker: 'Espresso', title: 'Eighteen grams. Twenty-five seconds.', text: 'Grind, dose, tamp and pull. You learn to read a shot by its colour and its time, and to fix it when it runs too fast or too slow.', facts: 'Grind and dose\nTamping\nReading a shot', image: photo('1776548736734-0654a4d8b7ec', 1400) },
          { kicker: 'Milk', title: 'Silky, never bubbly.', text: 'The sound, the swirl and the temperature of well-steamed milk. Once your milk shines like wet paint, the drinks start to look like ours.', facts: 'Steaming\nTexture\nTemperature', image: photo('1611832567923-99dba19bd155', 1400) },
          { kicker: 'Latte art', title: 'Your first heart.', text: 'Hold the cup, start high, come close, and let the milk draw. First a heart, then a tulip, then a rosetta, with a trainer beside you for every pour.', facts: 'Heart\nTulip\nRosetta', image: photo('1596018589878-217d8603c4c6', 1400) },
        ],
        stats: '10 days\n20 hours\n30+ drinks\n1 certificate',
        looksTitle: 'Take a closer look.',
        looks: [
          { name: 'Dose and tamp', text: 'A level bed of coffee is where every good shot begins. You practise until your hands do it without thinking.', image: photo('1522659516672-189a712c29af', 1400) },
          { name: 'The shot', text: 'Honey-coloured and steady. You learn what a good shot looks like, and what to change when it does not.', image: photo('1558416165-5fb04b79b0e7', 1400) },
          { name: 'The milk', text: 'Glossy milk with no big bubbles, at a temperature that is sweet and safe to drink.', image: photo('1611832567923-99dba19bd155', 1400) },
          { name: 'The pour', text: 'The moment everyone films. Steady hands come with practice, and you get plenty of it.', image: photo('1563311977-d285756282dc', 1400) },
          { name: 'The cup', text: 'A drink you would be happy to pay for. That is the standard on the last day.', image: photo('1650097364104-eef0e54af0da', 1400) },
        ],
        pathTitle: 'Ten days, one cup at a time.',
        path: 'Welcome, coffee from farm to cup, and the role of a barista\nThe coffee bar: the machine, the grinder and the tools\nEspresso: dose, tamp and a good shot\nBlack coffees: espresso, doppio, americano and long black\nMilk: steaming, texture and the pour\nMilk coffees: cappuccino and cafe latte\nLatte art practice\nIced coffees, matcha, chai and hot chocolate\nService, speed and keeping the bar clean\nPractical test, feedback and certificates',
        includesTitle: 'Everything is included.',
        includes: 'All the coffee and milk you practise with\nAn apron to wear in class\nPrinted notes to keep\nA practical test on the last day\nA numbered certificate when you pass',
        endTitle: 'Ready for your first pour?',
      },
      {
        id: 'professional', level: 'Level 2', tag: 'Intermediate', name: 'Barista Professional', length: '4 weeks · 2 hours a day',
        headline: 'Sharper. Faster. Finer.',
        text: 'Everything in Level 1, then the skills that set a professional apart: advanced latte art, hand-brewed coffee, tasting, mocktails and speed at a busy bar.',
        image: photo('1579265898841-79c7890d69cf', 1800),
        tags: 'Advanced latte art, Hand brew, Tasting, Mocktails, Speed',
        bars: { hands: 85, career: 80, difficulty: 60 },
        highlightsTitle: 'Get the highlights.',
        highlights: [
          { title: 'Level 1 is inside', text: 'Start from zero. The first two weeks are the full Barista Foundation.', image: photo('1563311977-d285756282dc', 900) },
          { title: 'Latte art that turns heads', text: 'Swans, stacked tulips and fine rosettas.', image: photo('1670722111236-a8b246ed70fe', 900) },
          { title: 'Coffee brewed by hand', text: 'Pour over and other slow brews, measured to the gram.', image: photo('1442512595331-e89e73853f31', 900) },
          { title: 'Train your tongue', text: 'Taste coffees side by side and learn to describe them.', image: photo('1558996163-68db2afefba6', 900) },
          { title: 'Mocktails too', text: 'Shake, build and garnish the drinks on our menu.', image: photo('1654074517750-f854f7c27d62', 900) },
          { title: 'Ready for the rush', text: 'Many orders, one calm barista. You practise working fast and clean.', image: photo('1513663580958-665b7ef55d1b', 900) },
        ],
        chapters: [
          { kicker: 'Latte art', title: 'Beyond the heart.', text: 'Control the flow and the patterns open up: stacked tulips, a fine rosetta and the swan. You pour the same pattern again and again until it comes out the same every time.', facts: 'Stacked tulip\nFine rosetta\nSwan', image: photo('1603374399574-4cf3f4d79d34', 1400) },
          { kicker: 'Hand brew', title: 'Slow coffee, exact numbers.', text: 'A kettle, a filter and a scale. You learn how grind, water and time change the cup, and how to brew one that makes a guest ask what it is.', facts: 'Pour over\nGrind and ratio\nWater and time', image: photo('1587955245893-389f2215c6eb', 1400) },
          { kicker: 'Tasting', title: 'Say what you taste.', text: 'Line up the cups, smell, slurp and compare. Tasting is how a barista knows a coffee is right before the guest does.', facts: 'Cupping\nSweet, sour, bitter\nSpotting a bad shot', image: photo('1558996260-4bac67dbd110', 1400) },
          { kicker: 'Mocktails', title: 'Colour in a glass.', text: 'Fresh fruit, syrups, ice and fizz in balance. You make the mocktails on our menu and then invent one of your own.', facts: 'Shake and build\nBalance\nGarnish', image: photo('1595977514600-72cbc8376c38', 1400) },
          { kicker: 'Speed', title: 'Calm in the rush.', text: 'Six orders on the bar and a queue at the counter. You learn the order to work in, how to keep the bar clean as you go, and how to stay friendly while you do it.', facts: 'Workflow\nClean as you go\nMany orders at once', image: photo('1508766917616-d22f3f1eea14', 1400) },
        ],
        stats: '4 weeks\n40 hours\n3 ways to brew\n1 certificate',
        looksTitle: 'Take a closer look.',
        looks: [
          { name: 'The swan', text: 'The pattern that proves your milk and your hands are under control.', image: photo('1603374399574-4cf3f4d79d34', 1400) },
          { name: 'The hand brew', text: 'A slow, steady pour in circles. Small changes make a big difference in the cup.', image: photo('1522012188892-24beb302783d', 1400) },
          { name: 'The tasting table', text: 'Many cups, one spoon. You learn to tell coffees apart with your eyes closed.', image: photo('1558996111-47c0eab5f737', 1400) },
          { name: 'The shaker', text: 'Measure, shake hard, strain. Cold, bright drinks in under a minute.', image: photo('1695605302278-3c194a4759c7', 1400) },
          { name: 'The rush', text: 'Where everything you learned comes together, with a trainer watching your back.', image: photo('1515860734122-e0d771b36d3e', 1400) },
        ],
        pathTitle: 'Four weeks, step by step.', pathUnit: 'Week',
        path: 'Barista Foundation, part one: the bean, the machine, espresso and black coffees\nBarista Foundation, part two: milk, milk coffees, first latte art and the iced menu\nAdvanced latte art, hand-brewed coffee and tasting\nMocktails, speed at a busy bar, the practical test and certificates',
        includesTitle: 'Everything is included.',
        includes: 'All the coffee, milk, fruit and syrups you practise with\nAn apron to wear in class\nPrinted notes to keep\nTime on the bar during real service\nA practical test and a numbered certificate',
        endTitle: 'Ready to go further?',
      },
      {
        id: 'cafe', level: 'Level 3', tag: 'Professional', name: 'Cafe Professional', length: '8 weeks · 2 hours a day',
        headline: 'Run the room.',
        text: 'Everything in Levels 1 and 2, then the rest of the cafe: serving guests, pricing a menu, looking after stock and leading a shift, with practice shifts in our own cafe.',
        image: photo('1453614512568-c4024d13c247', 1800),
        tags: 'Service, Menu costing, Stock, Team lead, Practice shifts',
        bars: { hands: 75, career: 95, difficulty: 80 },
        highlightsTitle: 'Get the highlights.',
        highlights: [
          { title: 'Levels 1 and 2 are inside', text: 'The full barista training comes first.', image: photo('1579265898841-79c7890d69cf', 900) },
          { title: 'Service guests remember', text: 'A warm welcome, a steady tray and a calm answer to a complaint.', image: photo('1566670735914-b2038696981d', 900) },
          { title: 'Know your numbers', text: 'What a cup costs to make, and what to charge for it.', image: photo('1500989145603-8e7ef71d639e', 900) },
          { title: 'Practice shifts at Pick Me', text: 'Work real shifts in our cafe, beside our team.', image: photo('1778790508237-3c6cb00f152a', 900) },
          { title: 'Lead a team', text: 'Plan a shift, share the work and keep standards high.', image: photo('1597816898404-dd680dcd5a24', 900) },
          { title: 'Plan your own cafe', text: 'Finish with a simple plan for a cafe or coffee cart of your own.', image: photo('1572231086568-6984943e6629', 900) },
        ],
        chapters: [
          { kicker: 'Service', title: 'The welcome is half the coffee.', text: 'Greeting, seating, taking an order and suggesting something the guest will love. You practise on real guests, with our team beside you.', facts: 'Greeting\nTaking orders\nSuggesting', image: photo('1719573019827-d06944a0c2be', 1400) },
          { kicker: 'The floor', title: 'Every table, every time.', text: 'Carrying a tray, serving and clearing, setting a table and reading a room, so nobody waits and nobody feels rushed.', facts: 'Trays\nTable setting\nReading the room', image: photo('1602232037779-30b01ac3c457', 1400) },
          { kicker: 'The numbers', title: 'What does a latte cost?', text: 'Beans, milk, the cup, the rent and your time. You cost a drink, set a fair price and learn to keep count of stock so nothing runs out and nothing is wasted.', facts: 'Costing\nPricing\nStock', image: photo('1726503453396-14e5da2f015f', 1400) },
          { kicker: 'The team', title: 'Lead the shift.', text: 'Opening and closing lists, hygiene, cash at the end of the day and looking after the people who work with you.', facts: 'Opening and closing\nHygiene\nCash and people', image: photo('1597816898404-dd680dcd5a24', 1400) },
          { kicker: 'Your cafe', title: 'Your name on the door.', text: 'Bring your idea. You leave with a first menu, a list of equipment and the costs worked out, ready to show a partner, a landlord or a bank.', facts: 'Menu\nEquipment list\nFirst budget', image: photo('1764489307253-da5c9c311fa2', 1400) },
        ],
        stats: '8 weeks\n80 hours\n10 practice shifts\n1 certificate',
        looksTitle: 'Take a closer look.',
        looks: [
          { name: 'The welcome', text: 'A smile at the counter decides how the coffee tastes. You learn the words and the timing.', image: photo('1778790508237-3c6cb00f152a', 1400) },
          { name: 'The tray', text: 'Balanced, steady and silent. It looks easy only after practice.', image: photo('1516788875874-c5912cae7b43', 1400) },
          { name: 'The table', text: 'Set the same way every time, cleared without a fuss.', image: photo('1574966739987-65e38db0f7ce', 1400) },
          { name: 'The price', text: 'A notebook, a calculator and an honest look at what each drink really costs.', image: photo('1500989145603-8e7ef71d639e', 1400) },
          { name: 'The shift', text: 'A full bar, a full floor and you keeping it all moving.', image: photo('1464979681340-bdd28a61699e', 1400) },
        ],
        pathTitle: 'Eight weeks to the whole cafe.', pathUnit: 'Week',
        path: 'Barista Foundation, part one: the bean, the machine, espresso and black coffees\nBarista Foundation, part two: milk, milk coffees, first latte art and the iced menu\nAdvanced latte art, hand-brewed coffee and tasting\nMocktails and speed at a busy bar\nService: welcome, orders, trays and tables\nThe numbers: costing a menu, pricing and stock\nLeading a shift: opening and closing, hygiene, cash and the team\nPractice shifts, your own cafe plan, the final test and certificates',
        includesTitle: 'Everything is included.',
        includes: 'Everything in Level 1 and Level 2\nPractice shifts in our cafe\nA workbook for costing and planning\nFeedback on your own cafe plan\nA final test and a numbered certificate',
        endTitle: 'Ready to run the room?',
      },
    ],
    levelsTitle: 'Pick your level',
    levelsText: 'Three levels, one path. Start where you are and go as far as you want.',
    compareTitle: 'Which level is right for you?',
    shortTitle: 'Short courses',
    outlineTitle: 'Barista class, day by day',
    outline: 'Welcome, coffee from farm to cup, and the role of a barista\nThe coffee bar: the machine, the grinder and the tools\nEspresso: dose, tamp and a good shot\nBlack coffees: espresso, doppio, americano and long black\nMilk: steaming, texture and the pour\nMilk coffees: cappuccino and cafe latte\nLatte art practice\nIced coffees, matcha, chai and hot chocolate\nService, speed and keeping the bar clean\nPractical test, feedback and certificates',
    moreTitle: 'More ways to learn',
    more: [
      { title: 'One-day taster', text: 'A latte art morning or a mocktail afternoon. Fun for beginners, friends and couples.' },
      { title: 'Cafe Professional', text: 'All three classes together, barista, mocktail and service, as one package.' },
      { title: 'School and college groups', text: 'A half-day coffee and service workshop for a class or a club.' },
    ],
    enrollTitle: 'How to join',
    enroll: 'Send us a message here or on WhatsApp\nWe reply with the fee and the next batch date\nBook your seat and come on the first day',
    feeText: 'Our fee is kept small. Ask us and we will tell you the fee and the dates.',
    certTitle: 'Your certificate',
    certText: 'Pass the practical test at the end of the class and you receive a Pick Me Barista School certificate of completion. Each certificate has its own number, so an employer can check it on this page.',
    certImage: '',
    careersTitle: 'Where it can take you',
    careers: 'Barista in a cafe, hotel or restaurant\nCafe supervisor or shift lead\nMocktail and juice bar maker\nWaiter or captain in a restaurant\nOpening your own cafe or coffee cart\nWork abroad in hospitality\nA place in the Pick Me team for our best students',
    welcome: 'Everyone is welcome. If you use a wheelchair, have low vision or hearing, or learn in your own way, tell us and we will adapt the class for you.',
    refer: 'Know someone who wants to learn? Send them to us. When they join a class, you get Pick Me points.',
    graduatesTitle: 'Our graduates',
    graduates: [],
    faqTitle: 'Questions',
    faq: [
      { q: 'Do I need any experience?', a: 'No. We start from the very beginning.' },
      { q: 'How old do I need to be?', a: 'You should be 16 or older. Younger students can join a one-day taster with a parent.' },
      { q: 'What language is the class in?', a: 'Nepali and English, whichever you are comfortable with.' },
      { q: 'What should I bring?', a: 'Just yourself, a notebook and comfortable closed shoes. We give you an apron and everything you need at the bar.' },
      { q: 'What if I miss a day?', a: 'Tell us in advance and we will help you catch up in the next session or batch.' },
    ],
    askTitle: 'Ask the fee and dates',
    askText: 'Tell us which class you are interested in. We usually reply within a day.',
    checkTitle: 'Check a certificate',
    certificates: [],
  },
  // Work at Pick Me (owner, 8 Dec 2026): a form in the footer of every page, on the home page and on the school page.
  jobs: {
    show: true,
    hiring: true,
    title: 'Work at Pick Me',
    text: 'We are always happy to meet friendly, hard-working people. Tell us about yourself and we will get back to you.',
    closedText: 'We are not hiring right now, but send us your details and we will call you when a place opens.',
    roles: 'Barista, Waiter, Kitchen, Delivery rider, Other',
    strip: 'Want to work at Pick Me?',
  },
  // Next build (7 Dec 2026): questions and answers in the app (Me > FAQ) and on the website (account > Help).
  faq: {
    title: 'Questions and answers',
    items: [
      { id: 'faq-hours', q: 'When are you open?', a: 'Every day from 7 AM to 8 PM.', show: true },
      { id: 'faq-delivery', q: 'Do you deliver, and how much does it cost?', a: 'Yes, anywhere in Hetauda. Delivery is Rs 150 within 9 km of the cafe and Rs 250 beyond 9 km.', show: true },
      { id: 'faq-time', q: 'How long does delivery take?', a: 'The app shows the time once the cafe and the rider accept your order, and you can follow the rider on the map.', show: true },
      { id: 'faq-pay', q: 'How can I pay?', a: 'In cash or by scanning our Fonepay QR, at the cafe counter or to the rider at your door.', show: true },
      { id: 'faq-points', q: 'How do Pick Me points work?', a: 'You get 2% of every order back as points. 1 point = Rs 1. Use them at checkout.', show: true },
      { id: 'faq-cancel', q: 'Can I cancel my order?', a: 'Yes, within 1 minute in the app. After that, please call us on 9768578666.', show: true },
      { id: 'faq-account', q: 'Do I need an account?', a: 'No, you can order as a guest. With an account you get points, saved addresses and your past orders on any phone.', show: true },
      { id: 'faq-cake', q: 'Can I pre-order a cake?', a: 'Yes. Order whole cakes with candles and toppers in the app, at least 4 hours before you need them.', show: true },
      { id: 'faq-table', q: 'Can I book a table?', a: 'Yes, in the app or on the website, or call us on 9768578666.', show: true },
      { id: 'faq-refer', q: 'What do I get for referring a friend?', a: 'Your friend gets Rs 100 off their first order and you get 100 points (up to 500 points in all).', show: true },
    ],
  },
  // Next build (7 Dec 2026): the order of the rows in the app's Me page (admin: "App: order of the Me page rows").
  // The app shows them in this order; rows the app knows but are missing here come at the end.
  appMenu: {
    rows: [
      { id: 'orders', label: 'Order history', show: true },
      { id: 'points', label: 'Pick Me points', show: true },
      { id: 'addresses', label: 'Delivery addresses', show: true },
      { id: 'refer', label: 'Refer friends', show: true },
      { id: 'help', label: 'Help (Chat with us)', show: true },
      { id: 'faq', label: 'FAQ', show: true },
      { id: 'security', label: 'Account and security', show: true },
      { id: 'settings', label: 'App settings', show: true },
      { id: 'privacy', label: 'Privacy policy', show: true },
    ],
  },
  // Customer accounts are optional: nobody needs one to order.
  accounts: {
    title: 'Your Pick Me account',
    text: 'Optional. Keep your orders and points on any phone, and order faster next time.',
  },
  // Buttons for guests who scanned the QR on their table.
  tableHelp: { show: true, wifiName: '', wifiPassword: '' },
  // "Get the app" card under the map.
  appCard: {
    show: true, soon: false, betaText: 'Want to try the app before the launch?', title: 'Get the app', text: 'Order, follow your order and collect points from your phone.',
    qrText: 'Scan with your phone to get the Pick Me Cafe app',
    appStore: 'https://apps.apple.com/app/id6838835257', googlePlay: 'https://play.google.com/store/apps/details?id=np.com.pickmecafe.app', apk: '',
  },
  sizes: { map: { h: 240 } },
  crops: {},
  // The printable paper menu (Admin > Print menu). One A4 page. Items and prices come from the
  // website menu above (linked); this keeps only the paper's layout and looks.
  // Font sizes are in points (pt), spaces in millimetres (mm). Sections are filled in on first start.
  printMenu: {
    made: false,
    page: {
      paper: '#FFFFFF', top: 8, bottom: 7, left: 14, right: 12, gap: 9, split: 50,
      border: { show: false, width: 0.8, color: '#231F20', style: 'solid', inset: 6, radius: 0 },
      dots: { show: true, color: '#C9C9C9', size: 54, dot: 0.68, step: 1.9, tl: true, br: true },
      section: 4, afterHeading: 1, row: 0.55, priceWidth: 17, priceAlign: 'left', labelGap: 0.6, lineUp: true,
      headingLine: { show: false, width: 0.5, color: '#231F20', gap: 1 },
      rowLine: { show: false, width: 0.3, color: '#D9D4CC', style: 'dotted' },
      scale: 100,
    },
    logo: { show: true, src: '/img/print-logo.png', width: 35, color: '#231F20', gap: 5 },
    note: { text: '', show: false },
    styles: {
      big: { font: 'Rokkitt', weight: 800, size: 30, color: '#231F20', italic: false, upper: true, spacing: -1, line: 0.92 },
      bigSub: { font: 'Rokkitt', weight: 800, size: 9.5, color: '#231F20', italic: false, upper: true, spacing: 0, line: 1 },
      tagline: { font: 'Rokkitt', weight: 300, size: 13, color: '#231F20', italic: false, upper: true, spacing: 12, line: 1.1 },
      small: { font: 'Rokkitt', weight: 800, size: 11.5, color: '#231F20', italic: false, upper: true, spacing: 0, line: 1.1 },
      label: { font: 'Jost', weight: 400, size: 7.6, color: '#231F20', italic: false, upper: true, spacing: 0, line: 1.2 },
      item: { font: 'Jost', weight: 400, size: 8.2, color: '#231F20', italic: false, upper: true, spacing: 0, line: 1.25 },
      price: { font: 'Jost', weight: 400, size: 8.2, color: '#231F20', italic: false, upper: true, spacing: 0, line: 1.25 },
      note: { font: 'Jost', weight: 400, size: 7.5, color: '#231F20', italic: false, upper: false, spacing: 0, line: 1.3 },
    },
    over: {},
    sections: [],
  },
};
