'use strict';
// After express.raw: a photo that is too large gets the limit of its own route in the answer (server.js names only its own 8 MB).
module.exports = (mb) => (err, req, res, next) => (err && err.type === 'entity.too.large' ? res.status(413).json({ error: `That photo is too large (${mb} MB at most). Choose a smaller one.` }) : next(err));
