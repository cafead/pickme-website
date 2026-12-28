// The cafe's mark on the paper: the top part of the website's print logo (the rest of that picture is the old wordmark), or
// the logo uploaded in the set-up. `width` in the set-up is in printer dots, 8 to a millimetre.
import { BASE, imageUrl } from '../../core/api';

export const MARK_PART = 690 / 1036; // height of the round mark for each unit of the picture's width
export const logoMm = (setup) => Math.round((Number(setup.logoWidth) || 320) / 8);
export const logoUrl = (setup) => (setup.logo ? imageUrl(setup.logo) : `${BASE}/img/print-logo.png`);

// A page that is printed carries its pictures inside itself: the iPad does not fetch them while printing.
const kept = new Map();
export async function asData(url) {
  if (/^data:/.test(url)) return url;
  if (kept.has(url)) return kept.get(url);
  const blob = await (await fetch(url)).blob();
  const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); });
  kept.set(url, data);
  if (kept.size > 3) kept.delete(kept.keys().next().value); // guest photos are large: only the last ones stay in memory
  return data;
}
