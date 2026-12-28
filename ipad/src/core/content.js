// The website's content (texts, menu, prices, switches), shared by every part that changes it.
//   const web = useContent();  web.data = the content, web.error, web.reload()
//   await saveContent((c) => { c.menu.note = 'New note'; }, 'Menu note');
// saveContent always starts from the newest version on the server and changes only what the function touches, so two screens, or
// the iPad and the website's admin page, never undo each other. Editing screens keep their draft and call it once on Save.
import { get, put } from './api';
import { change, refresh, useLive } from './live';

export const CONTENT = '/api/content';
export const useContent = (seconds = 120) => useLive(CONTENT, seconds);
let line = Promise.resolve();
export function saveContent(edit, note = '') {
  const run = async (again) => {
    const c = await get(CONTENT);
    const out = edit(c);
    const next = out && typeof out === 'object' && out.menu ? out : c;
    try {
      const r = await put(`/api/admin/content${note ? `?note=${encodeURIComponent(note)}` : ''}`, next);
      change(CONTENT, () => ({ ...next, _rev: r.rev }));
      refresh(CONTENT);
      return next;
    } catch (e) { if (e.status === 409 && again > 0) return run(again - 1); throw e; }
  };
  const p = line.catch(() => {}).then(() => run(2));
  line = p;
  return p;
}
