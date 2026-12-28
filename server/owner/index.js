'use strict';
/*
 * The parts that only the owner's iPad app has (28 Dec 2026). Each file in this folder is one part:
 *   module.exports = function part(x) { …routes…; return { addToBackup(zip), restoreFromBackup(read) } }   (both optional)
 * `x` is described in server.js where this is called. A new part: add its file and its name here. All routes are owner only
 * (`x.admin`) under /api/admin/. A part that cannot start is left out with a line in the log; the website itself goes on.
 */
const PARTS = ['profit', 'supplier-bills', 'ask', 'photo-maker', 'ideas', 'watch'];

module.exports = function owner(x) {
  const claude = require('./claude')(x);
  const on = [];
  for (const name of PARTS) {
    try { on.push(require(`./${name}`)({ ...x, claude }) || {}); } catch (e) {
      console.error(`Owner app part "${name}" is off:`, e && e.message);
    }
  }
  return {
    claude,
    addToBackup(zip, opts) { for (const p of on) if (p.addToBackup) p.addToBackup(zip, opts); },
    async renameKeys(list) { for (const p of on) if (p.renameKeys) await p.renameKeys(list); },
    async restoreFromBackup(read, file) {
      const out = {};
      for (const p of on) if (p.restoreFromBackup) Object.assign(out, await p.restoreFromBackup(read, file));
      return out;
    },
  };
};
