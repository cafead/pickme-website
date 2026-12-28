#!/usr/bin/env node
// Builds src/modules/studio/enginePage.js: the website studio's own drawing page (public/js/studio*.js, studio.css, the
// fonts' list and the MP4 maker) as one HTML string, so a design looks and exports the same in the app and on the website.
// The page shows only the picture. Its lists and settings are drawn by the app; studio-bridge.js joins the two.
// Run it after changing public/js/studio*.js, public/css/studio.css or the files beside this one:
//   node ipad/scripts/studio-bundle.js            --check: fails when enginePage.js is out of date
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const beside = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
// Each change below must find its line exactly once, so a change on the website that breaks one is seen here, not on the iPad.
let studio = read('public/js/studio.js');
function swap(from, to) {
  const n = studio.split(from).length - 1;
  if (n !== 1) throw new Error(`studio.js: expected this once, found ${n}:\n${from}`);
  studio = studio.replace(from, () => to);
}

swap("  'use strict';\n", "  'use strict';\n  const PM = window.PM, history = { replaceState() {} }; // a page inside the app has no address to change\n");
// Messages, questions and signing in belong to the app.
swap("  function flash(msg, bad, stay) {\n", "  function flash(msg, bad, stay) {\n    PM.emit('flash', { text: PM.say(msg), bad: Boolean(bad), stay: Boolean(stay) });\n");
swap("  function login(msg) {\n", "  function login(msg) {\n    if (PM) return PM.emit('out', { text: msg });\n");
swap('const n = window.prompt(`Name for this ${role}', 'const n = await PM.prompt(`Name for this ${role}');
swap("const n = window.prompt('Name for this template", "const n = await PM.prompt('Name for this template");
swap('if (!window.confirm(`Delete “${m.name', 'if (!await PM.confirm(`Delete “${m.name');
swap('if (!window.confirm(`Delete “${d.name}”?', 'if (!await PM.confirm(`Delete “${d.name}”?');
swap("  function askNewer(name) {\n", "  function askNewer(name) {\n    if (PM) return PM.ask('newer', { name });\n");
swap("out.push(sec('Photo', [", "out.push(sec('Frame and border', [");
swap("viewSteps() ? null : num('Start the song at (s)'", "PM ? null : num('Start the song at (s)'"); // the slider under it does the same
swap("return window.confirm('Leave this design without saving it?');", 'return true; // the app has waited for the save');
// One layout: the app decides where things go.
swap("const phone = () => window.matchMedia('(max-width: 960px)').matches;", 'const phone = () => false;');
swap('    S.tab = id;\n    document', "    S.tab = id;\n    PM.emit('tab', { id });\n    document");
// The panels the app reads, with two that the website only has inside its step-by-step view.
swap('claude: panelAssistant }[S.tab];', 'claude: panelAssistant, look: panelLook, parts: panelParts, music: panelMusic }[S.tab] || (() => []);');
swap('mine: panelMine, ', '');
swap('brand: panelBrand, ', 'brand: panelHeads, ');
swap('const fn = { templates: panelTemplates, photos: panelPhotos, ', 'const fn = { ');
swap('wrap.clientWidth < 700 ? 12 : 48', '48');
swap('  function stepsSoon() {\n', "  function stepsSoon() {\n    PM.panelSoon();\n");
swap('if (viewSteps()) stepsSoon(); });\n    a.src', 'stepsSoon(); });\n    a.src');
swap('        scope,\n        hint,', '        onChips([l]),\n        hint,');
// Small pictures and the play line are sent to the app as they change.
swap('    paint();\n    R.preload(doc, { resolve, kit: S.kit }).then(paint);\n', '    paint();\n    R.preload(doc, { resolve, kit: S.kit }).then(() => { paint(); PM.painted(c); });\n');
swap('  function timeUi() {\n', '  function timeUi() {\n    PM.time();\n');
swap('  start();\n})();', `${beside('studio-bridge.js')}})();`);

const js = (s) => `<script>\n${s.replace(/<\/script/gi, '<\\/script')}\n</script>`;
const css = (s) => `<style>\n${s}\n</style>`;
const page = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Design studio</title>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
${css(read('public/css/print-fonts.css'))}
${css(read('public/css/studio.css'))}
${css(beside('studio-page.css'))}
</head><body>
<div id="st-app" class="st-app"></div><div id="st-flash" class="st-flash"></div>
${js(beside('studio-line.js'))}
${['public/vendor/mp4-muxer.js', 'public/js/studio-gl.js', 'public/js/studio-cutout.js', 'public/js/studio-render.js', 'public/js/studio-templates.js', 'public/js/studio-export.js'].map((f) => js(read(f))).join('\n')}
${js(studio)}
</body></html>`;

const out = `// Made by ipad/scripts/studio-bundle.js from public/js/studio*.js. Do not edit: run the script.
/* eslint-disable */
export const ENGINE_HTML = ${JSON.stringify(page)};
`;
const file = path.join(root, 'ipad', 'src', 'modules', 'studio', 'enginePage.js');
if (process.argv.includes('--check')) {
  if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== out) { console.error('enginePage.js is out of date: run node ipad/scripts/studio-bundle.js'); process.exit(1); }
  console.log('enginePage.js is up to date');
} else { fs.writeFileSync(file, out); console.log(`wrote enginePage.js (${Math.round(out.length / 1024)} KB)`); }
