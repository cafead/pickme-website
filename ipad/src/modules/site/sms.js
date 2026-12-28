// What an order SMS will read like, and how many paid parts it takes.
export const example = (t, c) => t.replace(/\{id\}/g, 'PM-1024').replace(/\{link\}/g, 'pickmecafe.com.np/t/PM-1024').replace(/\{rider\}/g, 'Ram 98XXXXXXXX').replace(/\{phone\}/g, (c && c.brand.phone) || '');
// A plain SMS holds 160 letters, one with Nepali letters 70; longer ones are sent as several joined parts.
export function parts(t) {
  const n = example(t).length;
  const plain = /^[\x20-\x7E\n]*$/.test(t);
  const k = n <= (plain ? 160 : 70) ? 1 : Math.ceil(n / (plain ? 153 : 67));
  return k === 1 ? '1 SMS' : `${k} SMS each time`;
}
