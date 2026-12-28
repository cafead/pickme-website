// A save that says the truth. When the internet goes away after it was sent, nobody knows whether it arrived. A draft is put on the
// newest version of the website, so sending it once more is safe: it changes nothing if the first one arrived.
export async function sure(send, edit) {
  let sent = false;
  const run = () => send((c) => { sent = true; return edit(c); });
  try { return await run(); } catch (e) {
    if (!e.offline || !sent) throw e.offline ? Object.assign(new Error('No internet connection, so it is not on the website yet. Your changes are safe on this iPad.'), { offline: true }) : e;
    try { return await run(); } catch (x) {
      if (!x.offline) throw x;
      throw Object.assign(new Error('The internet went away while saving, so we could not check whether it was saved. Your changes are safe on this iPad. Press Save again.'), { offline: true });
    }
  }
}
