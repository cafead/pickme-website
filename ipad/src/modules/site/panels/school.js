import { ChefHat, Layers, Coffee, FileText, ShieldCheck, User } from '../../../ui/icons';
import { area, block, lines, list, num, part, photo, pick, slide, text, uid, yes } from '../f';

const see = '/school';
const pct = (k, l) => slide(k, l, { min: 0, max: 100, step: 5, say: (v) => `${v} of 100` });
const cards = (k, l, add, fields, x) => list(k, l, { add, thumb: 'image', blank: () => ({ title: 'New', text: '', image: '' }), fields, ...x });
// The next number after the highest one given so far: PMBS-0007 gives PMBS-0008.
const nextNo = (c) => { const n = (c.school.certificates || []).map((x) => /^(.*?)(\d+)$/.exec(x.no || '')).filter(Boolean).sort((a, b) => Number(b[2]) - Number(a[2]))[0]; return n ? `${n[1]}${String(Number(n[2]) + 1).padStart(n[2].length, '0')}` : 'PMBS-0001'; };
const level = [
  block('The level', [text('name', 'Name', { half: true }), text('level', 'Label', { half: true, ph: 'Level 1' }), text('tag', 'For whom', { half: true, ph: 'Beginner' }), text('length', 'Length', { half: true, ph: '10 days' }), text('headline', 'Big headline on its page'), area('text', 'Short text'), photo('image', 'Big photo', { ratio: 1.6 }), text('tags', 'Skills', { hint: 'With commas between' })]),
  block('Bars in the comparison', [pct('bars.hands', 'Hands-on'), pct('bars.career', 'Career boost'), pct('bars.difficulty', 'Difficulty')]),
  block('Highlights', [text('highlightsTitle', 'Title'), cards('highlights', '', 'Add a card', [text('title', 'Title'), text('text', 'Text'), photo('image', 'Photo', { ratio: 0.8, max: 1200 })])], 'Cards that slide sideways.'),
  block('Chapters', [cards('chapters', '', 'Add a chapter', [text('kicker', 'Small word above'), text('title', 'Headline'), area('text', 'Text'), lines('facts', 'Small tags'), photo('image', 'Photo', { ratio: 1.3 })], { blank: () => ({ kicker: '', title: 'New chapter', text: '', facts: '', image: '' }) })], 'The photo stays while the words scroll.'),
  block('Big numbers', [lines('stats', 'Numbers', { hint: 'The first word of a line shows big.' })]),
  block('Closer look', [text('looksTitle', 'Title'), cards('looks', '', 'Add a tab', [text('name', 'Tab name'), area('text', 'Text'), photo('image', 'Photo', { ratio: 1.5 })], { blank: () => ({ name: 'New', text: '', image: '' }) })]),
  block('Path', [text('pathTitle', 'Title'), pick('pathUnit', 'It counts in', { options: [['Day', 'Days'], ['Week', 'Weeks']] }), lines('path', 'One day or week a line', { hint: 'Day 1, Day 2 and so on are added for you.' })]),
  block('End of the page', [text('includesTitle', 'Included: title'), lines('includes', 'What is included'), text('endTitle', 'Last headline, above the ask form')]),
];
const TOOLS = [['machine', 'Espresso machine'], ['grinder', 'Grinder'], ['tamper', 'Tamper'], ['jug', 'Milk jug'], ['scale', 'Scale'], ['shaker', 'Shaker'], ['cup', 'Cup']];

export default [
  { id: 'school', name: 'Barista School', icon: ChefHat, see, words: 'classes course training live next batch seats school', say: (c) => (c.school.live ? 'Live' : 'Only you can see it'), note: 'The fee is never shown: people ask, and their questions arrive in Bookings and guests, marked "Class".', blocks: [
    block('', [yes('school.live', 'Live: customers can see it', { def: false, hint: 'Also "Work at Pick Me". While off, only you see both, when you are signed in on the website.' }), part('school', 'Show it on the home page, its own page and the footer')]),
    block('Top', [text('school.script', 'Handwritten line', { half: true }), text('school.title', 'Title', { half: true }), area('school.text', 'Short text'), photo('school.image', 'Big photo', { ratio: 1.6 })]),
    block('Next batch', [yes('school.batch.show', 'Show the next batch'), text('school.batch.title', 'Label', { half: true }), text('school.batch.date', 'Start date', { half: true, ph: '1 Poush 2083, 10 AM', hint: 'As people should read it. Empty: the text below' }), text('school.batch.text', 'Text while there is no date'), num('school.batch.seats', 'Seats left', { half: true, empty: true, max: 500, hint: 'Empty: not shown' })]),
  ] },
  { id: 'levels', name: 'The three levels', icon: Layers, see, words: 'school foundation professional cafe level course chapters', say: (c) => (c.school.levels || []).map((k) => k.name).join(', '), blocks: [
    block('', [text('school.levelsTitle', 'Title', { half: true }), text('school.compareTitle', 'Title of the comparison', { half: true }), text('school.levelsText', 'Line under the title')]),
    block('Levels', [list('school.levels', '', { add: 'Add a level', thumb: 'image', title: (k) => k.name, sub: (k) => [k.level, k.tag, k.length].filter(Boolean).join(' · '), blocks: level,
      blank: () => ({ id: uid('level'), level: 'Level', tag: '', name: 'New level', length: '', headline: '', text: '', image: '', tags: '', bars: { hands: 50, career: 50, difficulty: 50 }, highlightsTitle: 'Get the highlights.', highlights: [], chapters: [], stats: '', looksTitle: 'Take a closer look.', looks: [], pathTitle: '', pathUnit: 'Day', path: '', includesTitle: 'Everything is included.', includes: '', endTitle: '' }) })], 'Each level has its own page.'),
  ] },
  { id: 'classes', name: 'Short courses and tools', icon: Coffee, see, words: 'school class mocktail waiter barista tools taster', say: (c) => `${(c.school.classes || []).length} classes`, blocks: [
    block('Classes', [text('school.shortTitle', 'Title', { half: true }), text('school.classesTitle', 'Title without levels', { half: true }), list('school.classes', '', { add: 'Add a class', thumb: 'image', sub: (k) => k.length, blank: () => ({ id: uid('class'), title: 'New class', length: '', text: '', image: '', learn: '' }), fields: [text('title', 'Name'), text('length', 'How long', { ph: '10 days · 2 hours a day' }), area('text', 'Short text'), photo('image', 'Photo', { ratio: 1.4 }), lines('learn', 'What you learn')] })], 'The Barista class is not shown while there are levels.'),
    block('More ways to learn', [text('school.moreTitle', 'Title'), list('school.more', '', { add: 'Add one', sub: (k) => k.text, blank: () => ({ title: 'New', text: '' }), fields: [text('title', 'Name'), area('text', 'Text')] })]),
    block('Tools', [text('school.toolsTitle', 'Title'), list('school.tools', '', { add: 'Add a tool', title: (t) => t.name, sub: (t) => t.text, blank: () => ({ icon: 'cup', name: 'New tool', text: '' }), fields: [pick('icon', 'Drawing', { options: TOOLS }), text('name', 'Name'), area('text', 'What it does')] })]),
  ] },
  { id: 'schoolpage', name: 'Words of the school page', icon: FileText, see, words: 'school quiz latte art day by day join fee certificate careers graduates questions ask', say: () => 'Quiz, steps, careers, questions', blocks: [
    block('Numbers', [lines('school.stats', 'Numbers band', { hint: 'The first word of a line shows big.' })]),
    block('Quiz', [text('school.quizTitle', 'Title'), text('school.quizText', 'Line under the title')]),
    block('Latte art', [text('school.poursTitle', 'Title'), lines('school.pours', 'Three lines', { hint: 'For the heart, the tulip and the rosetta.' })]),
    block('Day by day', [text('school.outlineTitle', 'Title'), lines('school.outline', 'One day a line', { hint: 'Day 1, Day 2 and so on are added for you.' })]),
    block('How to join', [text('school.enrollTitle', 'Title'), lines('school.enroll', 'Steps'), area('school.feeText', 'Line about the fee')]),
    block('Certificate', [text('school.certTitle', 'Title'), area('school.certText', 'Text'), photo('school.certImage', 'Sample photo', { ratio: 1.4, hint: 'Empty: the website draws one' }), text('school.checkTitle', 'Title of the box that checks a number')]),
    block('Careers', [text('school.careersTitle', 'Title'), lines('school.careers', 'Careers')]),
    block('Everyone', [area('school.welcome', 'Everyone is welcome'), area('school.refer', 'Refer a student', { hint: 'Give the points by hand under Customers and points' })]),
    block('Graduates', [text('school.graduatesTitle', 'Title'), list('school.graduates', '', { photos: {}, add: 'Add photos', thumb: 'image', title: (g) => g.caption || 'No caption', empty: 'The section shows once there is a photo.', fields: [photo('image', 'Photo', { ratio: 1 }), text('caption', 'Caption', { ph: 'Batch 1, Poush 2083' })] })]),
    block('Questions', [text('school.faqTitle', 'Title'), list('school.faq', '', { add: 'Add a question', title: (q) => q.q, sub: (q) => q.a, blank: () => ({ q: 'New question', a: '' }), fields: [text('q', 'Question'), area('a', 'Answer')] })]),
    block('Ask box', [text('school.askTitle', 'Title'), area('school.askText', 'Text')]),
  ] },
  { id: 'certificates', name: 'School certificates', icon: ShieldCheck, see, words: 'certificate number student name private list', say: (c) => `${(c.school.certificates || []).length} given`, note: 'This list is private. Visitors type a number on the school page and see the name, class and date when it is real.', blocks: [
    block('', [list('school.certificates', '', { first: true, add: 'Add a certificate', empty: 'No certificates given yet.', title: (x) => x.name || 'No name yet', sub: (x) => [x.no, x.course, x.date].filter(Boolean).join(' · '), blank: (c) => ({ no: nextNo(c), name: '', course: 'Barista class', date: '' }), fields: [text('name', 'Student'), text('no', 'Certificate number', { half: true, input: { autoCapitalize: 'characters', autoCorrect: false } }), text('date', 'Date', { half: true, ph: '15 Poush 2083' }), text('course', 'Class')] })]),
  ] },
  { id: 'jobs', name: 'Work at Pick Me', icon: User, words: 'jobs hiring staff apply vacancy waiter roles', say: (c) => (c.jobs.show === false ? 'Hidden' : c.jobs.hiring === false ? 'Not hiring' : 'Hiring now'), note: 'A form for people who want to work here. It shows together with the Barista School. Applications arrive in Bookings and guests, marked "Job".', blocks: [
    block('', [yes('jobs.show', 'Show "Work at Pick Me"'), yes('jobs.hiring', 'We are hiring now', { hint: 'Off: the other text shows, the form stays' })]),
    block('Words', [text('jobs.title', 'Title'), area('jobs.text', 'Text while hiring'), area('jobs.closedText', 'Text when not hiring'), text('jobs.roles', 'Kinds of work', { hint: 'With commas between' }), text('jobs.strip', 'Line on the home page')]),
  ] },
];
