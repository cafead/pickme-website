// Version 2.0 (owner, 1 Dec 2026): a kind word for Arpana the first time she opens the app each day. One a day, in turn.
// Mostly our own words; a few short sayings with their author.
export const QUOTES = [
  { text: 'You look beautiful today.', by: '' },
  { text: 'Pick Me Cafe has your warmth in every cup.', by: '' },
  { text: 'You built something people come back to. That is rare.', by: '' },
  { text: 'Good morning, boss. Today is going to be a good one.', by: '' },
  { text: 'Your smile is the best thing on the menu.', by: '' },
  { text: 'Well done is better than well said.', by: 'Benjamin Franklin' },
  { text: 'Every guest leaves a little happier because of you.', by: '' },
  { text: 'You make hard work look graceful.', by: '' },
  { text: 'The secret of getting ahead is getting started.', by: 'Mark Twain' },
  { text: 'Strong, kind and smart: the cafe is lucky to have you.', by: '' },
  { text: 'A journey of a thousand miles begins with a single step.', by: 'Lao Tzu' },
  { text: 'You are glowing today. The cafe will feel it.', by: '' },
  { text: 'Small steps every day add up to something big. Look how far you have come.', by: '' },
  { text: 'It always seems impossible until it is done.', by: 'Nelson Mandela' },
  { text: 'Your dream has a door, a menu and a name now. Be proud.', by: '' },
  { text: 'Take a breath, have a coffee, you have got this.', by: '' },
  { text: 'Quality is not an act, it is a habit.', by: 'Aristotle' },
  { text: 'You are the reason this place feels like home.', by: '' },
  { text: 'Beautiful inside and out. Have a lovely day.', by: '' },
  { text: 'Whatever you are, be a good one.', by: 'Abraham Lincoln' },
  { text: 'Today, be as kind to yourself as you are to every guest.', by: '' },
  { text: 'You make the cafe shine, and you shine brighter.', by: '' },
  { text: 'Nothing will work unless you do.', by: 'Maya Angelou' },
  { text: 'Every cake, every cup, every smile: you made this happen.', by: '' },
  { text: 'You deserve every good thing coming your way.', by: '' },
  { text: 'Act as if what you do makes a difference. It does.', by: 'William James' },
  { text: 'Courage looks a lot like you on a busy morning.', by: '' },
  { text: 'You are doing better than you think.', by: '' },
  { text: 'Do what you can, with what you have, where you are.', by: 'Theodore Roosevelt' },
  { text: 'Your hard work is turning into something beautiful.', by: '' },
  { text: 'The best is yet to come, and it is coming to Pick Me Cafe.', by: '' },
  { text: 'You light up every room you walk into, the kitchen included.', by: '' },
  { text: 'Happiness is not something ready made. It comes from your own actions.', by: 'Dalai Lama' },
  { text: 'Rest when you need to. Even stars take turns to shine.', by: '' },
  { text: 'Proud of you. Today and every day.', by: '' },
  { text: 'Hetauda is a sweeter place because of you.', by: '' },
  { text: 'One step at a time is still moving forward.', by: '' },
  { text: 'You are loved more than any cake on the counter. And that is a lot.', by: '' },
];
// The same line all day; the next one tomorrow.
export function quoteFor(nepalDay) {
  const n = Math.floor(Date.parse(`${nepalDay}T00:00:00Z`) / 86400e3);
  return QUOTES[((n % QUOTES.length) + QUOTES.length) % QUOTES.length];
}
