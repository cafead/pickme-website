// A saved menu = the menu as a picture for a print shop (A4, 300 dots an inch), kept on the cafe's server with a small copy.
import { upload } from '../../../core/api';
import { refresh } from '../../../core/live';
import { textOf } from '../page/files';

export const SAVED = '/api/admin/print-menus';
const blob = async (address) => (await fetch(address)).blob();
export async function keepPicture(view, paper) {
  const made = await view.picture({ lib: await textOf('/vendor/modern-screenshot.js'), width: 2480, paper });
  const r = await upload(SAVED, await blob(made.picture), 'image/png');
  await upload(`${SAVED}/${r.id}/thumb`, await blob(made.small), 'image/jpeg').catch(() => {}); // without it the list shows the full picture
  refresh(SAVED);
  return r;
}
