// What she can choose. The ids are the server's (server/owner/photo-words.js); the first of each list is the usual one.
export const WHAT = [['coffee', 'Coffee'], ['cold', 'Cold drink'], ['cake', 'Cake'], ['dessert', 'Dessert'], ['snack', 'Snack'], ['breakfast', 'Breakfast'], ['place', 'Cafe or garden'], ['party', 'Birthday']];
export const STYLE = [['photo', 'Real photo'], ['daylight', 'Soft daylight'], ['dark', 'Dark cafe'], ['drawing', 'Drawing']];
export const BACKGROUND = [['white', 'White'], ['cream', 'Cream and gold'], ['wood', 'Wooden table'], ['marble', 'Marble'], ['cafe', 'Inside a cafe'], ['garden', 'Garden'], ['hills', 'Hills of Nepal']];
export const SEASON = [['spring', 'Spring'], ['summer', 'Summer'], ['monsoon', 'Monsoon'], ['winter', 'Winter'], ['dashain', 'Dashain'], ['tihar', 'Tihar'], ['christmas', 'Christmas'], ['newyear', 'New Year'], ['love', 'Valentine'], ['holi', 'Holi']];
// id, name, width : height
export const SHAPE = [['post', 'Post', 4 / 5], ['story', 'Story', 9 / 16], ['wide', 'Wide', 16 / 9], ['menu', 'Menu', 1]];
export const QUALITY = [['quick', 'Quick'], ['fine', 'Finest']];
export const START = { words: '', what: '', style: 'photo', background: '', season: '', shape: 'post', many: 2, quality: 'quick' };
export const nameOf = (list, id) => (list.find((o) => o[0] === id) || [])[1] || '';
export const ratioOf = (r) => (r.w && r.h ? r.w / r.h : (SHAPE.find((s) => s[0] === (r.shape || (r.choices || {}).shape)) || SHAPE[0])[2]);
export const titleOf = (r) => r.words || nameOf(WHAT, (r.choices || {}).what) || 'From your photo';
