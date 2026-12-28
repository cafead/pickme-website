import { Palette, Sparkles, SlidersHorizontal } from '../../../ui/icons';
import { block, color, own, range, slide, yes } from '../f';
import { BorderPick, FontPick, LookPick } from '../Picks';
import Sizes, { changedSizes } from '../Sizes';
import { ThemePreview } from '../previews';
import { looksNow, panelXmas } from '../christmas';
import { now } from '../draft';

export default [
  { id: 'theme', name: 'Colours, fonts and sizes', icon: Palette, words: 'theme design style font colour color background button heading border corner animation spacing photo frame', say: (c) => `${c.theme.fontDisplay} and ${c.theme.fontBody}`, top: ThemePreview, blocks: [
    block('Colours', [color('theme.bg', 'Page background'), color('theme.surface', 'Cards and boxes'), color('theme.ink', 'Text', { on: 'theme.bg' }), color('theme.muted', 'Soft text', { on: 'theme.bg' }), color('theme.accent', 'Headings and highlights', { on: 'theme.bg' }), color('theme.button', 'Buttons', { on: 'theme.surface' }), color('theme.gold', 'Fine lines and decoration')]),
    block('Fonts', [own(FontPick, { k: 'theme.fontDisplay', l: 'Headings', kind: 'display' }), own(FontPick, { k: 'theme.fontScript', l: 'Handwriting', kind: 'script' }), own(FontPick, { k: 'theme.fontBody', l: 'Text', kind: 'body' })]),
    block('Sizes', [slide('theme.headingScale', 'Heading size', { min: 0.7, max: 1.5, step: 0.05, say: (v) => `${Math.round(v * 100)}%`, normal: 1 }), slide('theme.bodySize', 'Text size', { min: 13, max: 22, unit: 'px' }), slide('theme.width', 'Page width', { min: 900, max: 1600, step: 20, unit: 'px', hint: 'On computers' }), slide('theme.heroHeight', 'Height of the top photo', { min: 420, max: 1100, step: 20, unit: 'px', hint: 'On computers' }), slide('theme.radius', 'Round corners', { min: 0, max: 40, unit: 'px' }), slide('theme.sectionGap', 'Space between sections', { min: 0, max: 200, step: 4, normal: 56, unit: 'px' })]),
    block('Photo border', [own(BorderPick, { k: 'theme.border', l: 'Photo border' })]),
    block('Movement', [yes('theme.blend', 'Photos melt into the background'), yes('theme.animations', 'Animations'), yes('theme.motion', 'Sections move while scrolling', { def: false, hint: 'And smooth scrolling on computers' })]),
  ] },
  { id: 'christmas', name: 'Christmas look', icon: Sparkles, words: 'xmas snow santa garland noel festive season sleigh elf', say: (c) => looksNow(c.christmas), note: 'For the website and the customers\' app, between its two days. Phones that ask for less motion get no snow.', blocks: [
    block('', [yes('christmas.on', 'Christmas look', { def: false, hint: 'With the days and the look chosen here', now: panelXmas(() => now('christmas')) }), range('christmas.from', 'Days', { to: 'christmas.to' })]),
    block('Which look', [own(LookPick, { k: 'christmas.look', l: 'Christmas look' })]),
    block('Decorations', [yes('christmas.snow', 'Falling snow'), yes('christmas.garland', 'Pine garland with lights under the top bar'), yes('christmas.frames', 'Gold frames and garlands on menu cards'), yes('christmas.sleigh', 'Santa\'s sleigh and moon over the big photo'), yes('christmas.elf', 'Little elf on the big photo', { hint: 'With Noel: the snowmen, reindeer and robin' })]),
  ] },
  { id: 'sizes', keys: ['sizes', 'crops'], name: 'Sizes and photo positions', icon: SlidersHorizontal, words: 'layout bigger smaller width height crop zoom reset photos', say: (c) => { const n = changedSizes(c.sizes); return n ? `${n} changed` : 'All normal'; }, note: 'Sizes are for computers; phones keep their own. To move a photo inside its frame, open the photo in its own page and press "Move and zoom".', blocks: [block('', [own(Sizes)])] },
];
