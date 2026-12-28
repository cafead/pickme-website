'use strict';
/*
 * The parts that only the owner's iPad app has (28 Dec 2026). Each file in this folder is one part:
 *   module.exports = function part(x) { …routes…; return { addToBackup(zip), restoreFromBackup(read) } }   (both optional)
 * `x` is described in server.js where this is called. A new part: add its file and its name here. All routes are owner only
 * (`x.admin`) under /api/admin/. A part that cannot start is left out with a line in the log; the website itself goes on.
 */
const PARTS = ['profit', 'supplier-bills', 'ask', 'photo-maker', 'ideas', 'watch'];

module.exports = function owner(x) {
  // Only the owner's iPad uses these files. A damaged one without a good copy starts empty (the damaged one is kept beside it and
  // the owner is told) and never stops the server that the cafe works with.
  class Soft extends x.Store { constructor(name, none) { super(name, none, { soft: true }); } }
  x = { ...x, Store: Soft };
  const claude = require('./claude')(x);
  const on = [];
  for (const name of PARTS) {
    try { on.push({ name, ...require(`./${name}`)({ ...x, claude }) }); } catch (e) {
      console.error(`Owner app part "${name}" is off:`, e && e.message);
    }
  }
  // One part that fails never takes the others (or the whole backup) with it.
  const each = async (what, run) => { for (const p of on) if (p[what]) try { await run(p); } catch (e) { console.error(`Owner app part "${p.name}", ${what}:`, e && e.message); } };
  return {
    claude,
    addToBackup(zip, opts) { for (const p of on) if (p.addToBackup) try { p.addToBackup(zip, opts); } catch (e) { console.error(`Owner app part "${p.name}" is missing in this backup:`, e && e.message); } },
    renameKeys: (list) => each('renameKeys', (p) => p.renameKeys(list)),
    async restoreFromBackup(read, file) {
      const out = {};
      await each('restoreFromBackup', async (p) => Object.assign(out, await p.restoreFromBackup(read, file)));
      return out;
    },
  };
};
