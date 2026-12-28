// The paper menu ready to show and print: its HTML, and the fonts and logo that must be inside the page.
import { useMemo } from 'react';
import { dataUrl, fontCss, useFile } from '../page/files';
import { pageHtml } from '../page/frame';
import { MENU_CSS, facesOf, logoPath, menuSheet, okColor } from './sheet';

export function useSheet(d) {
  const P = d && d.printMenu;
  const faces = P ? facesOf(P) : []; const logo = P ? logoPath(P) : '';
  const { data, error, again, fresh } = useFile(async () => { const [fonts, pic] = await Promise.all([fontCss(faces), P.logo.show ? dataUrl(logo) : '']); return { css: MENU_CSS, fonts, files: { logo: pic }, title: 'Pick Me Cafe menu' }; }, P ? JSON.stringify([faces, P.logo.show && logo]) : '');
  const paper = P ? okColor(P.page.paper, '#FFFFFF') : '#FFFFFF';
  const parts = useMemo(() => (data ? { ...data, paper } : null), [data, paper]);
  const body = useMemo(() => (d ? menuSheet(d) : ''), [d]);
  return { parts, body, paper, error, again, ready: Boolean(parts && fresh), html: () => pageHtml(parts, body) };
}
