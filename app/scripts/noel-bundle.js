#!/usr/bin/env node
// Builds app/src/noelPage.js: the website's Noel page (public/m-noel.html with /js/xmas.js, /js/xmas-noel.js and
// /js/xmas-sleigh.js) as one HTML string, so the customers' app shows the Christmas garland, snow, Santa and the
// animals from its own copy, without loading them from the website (owner 15 Dec 2026: "add website side items and
// garland ... in app build too"). The three scripts are turned into blob: addresses in the page, and the page's own
// loaders use those. The app passes the page's settings (top, lite, runner ...) as window.__NOEL_Q.
// Run it after changing public/m-noel.html or public/js/xmas*.js:  node app/scripts/noel-bundle.js
// --check: fails when app/src/noelPage.js is out of date.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
function swap(text, from, to, name) {
  const n = text.split(from).length - 1;
  if (n !== 1) throw new Error(`${name}: expected "${from}" once, found ${n}`);
  return text.replace(from, () => to);
}
const js = (s) => JSON.stringify(s).replace(/<\//g, '<\\/').replace(/<!--/g, '<\\!--');

let page = read('public/m-noel.html');
let xmas = read('public/js/xmas.js');
let noel = read('public/js/xmas-noel.js');
const sleigh = read('public/js/xmas-sleigh.js');

xmas = swap(xmas, 'sc.src = `/js/xmas-noel.js?v=${window.PM_V || \'\'}`;', 'sc.src = window.__PMJS.noel;', 'xmas.js');
noel = swap(noel, 'sc.src = `/js/xmas-sleigh.js?v=${window.PM_V || \'\'}`;', 'sc.src = window.__PMJS.sleigh;', 'xmas-noel.js');
page = swap(page, "sc.src = '/js/xmas.js?v=' + (window.PM_V || '');", 'sc.src = window.__PMJS.xmas;', 'm-noel.html');
page = swap(page, 'var q = new URLSearchParams(location.search);', 'var q = new URLSearchParams(window.__NOEL_Q || location.search);', 'm-noel.html');

const head = `<script>
window.__NOEL_Q = "__NOEL_Q__";
window.__PMJS = (function () {
  var u = function (code) { return URL.createObjectURL(new Blob([code], { type: 'text/javascript' })); };
  return { xmas: u(${js(xmas)}), noel: u(${js(noel)}), sleigh: u(${js(sleigh)}) };
}());
</script>
`;
page = swap(page, '<title>Noel</title>', `<title>Noel</title>\n${head}`, 'm-noel.html');

const out = `// Made by app/scripts/noel-bundle.js from public/m-noel.html and public/js/xmas*.js. Do not edit: run the script.
/* eslint-disable */
export const NOEL_HTML = ${JSON.stringify(page)};
`;
const file = path.join(root, 'app', 'src', 'noelPage.js');
if (process.argv.includes('--check')) {
  const now = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  if (now !== out) { console.error('app/src/noelPage.js is out of date: run node app/scripts/noel-bundle.js'); process.exit(1); }
  console.log('noelPage.js is up to date');
} else {
  fs.writeFileSync(file, out);
  console.log(`wrote app/src/noelPage.js (${Math.round(out.length / 1024)} KB)`);
}
