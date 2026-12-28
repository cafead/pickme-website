// A scanned letter on the screen (a PDF or a photo), and its print and share.
import React, { useEffect, useMemo, useState } from 'react';
import { Platform, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { BASE, authHeader } from '../../../core/api';
import { shareFromServer } from '../../../core/out';
import { Bone, Empty, Icons as I } from '../../../ui';
import { fileUrl } from '../page/files';
import { pageHtml } from '../page/frame';
import { printFromServer, printPaper } from '../page/print';

const web = Platform.OS === 'web';
const isPdf = (l) => /pdf/.test(l.scan.mime);
export const scanName = (l) => `Letter ${l.ref || l.scan.name || 'scan'}`.replace(/\//g, '-').replace(/\.(pdf|jpe?g|png)$/i, '');
const page = (pic, name) => pageHtml({ css: '.pic{display:block;width:100%;height:100%;object-fit:contain}', files: { pic }, title: name }, '<div class="sheet"><img class="pic" src="@@pic" alt=""></div>');
export const shareScan = (l) => shareFromServer(`${l.scan.url}?dl=1`, `${scanName(l)}.${isPdf(l) ? 'pdf' : /png/.test(l.scan.mime) ? 'png' : 'jpg'}`);
export const printScan = async (l) => (isPdf(l) ? printFromServer(l.scan.url, scanName(l)) : printPaper(page(await fileUrl(l.scan.url), scanName(l))));

export function ScanView({ l, style }) {
  const pdf = isPdf(l);
  const own = pdf && !web; // iPadOS shows a PDF from its address by itself
  const [pic, setPic] = useState({ url: '', data: '', error: '' });
  const [n, setN] = useState(0);
  useEffect(() => {
    if (own) return undefined;
    let on = true;
    fileUrl(l.scan.url).then((data) => on && setPic({ url: l.scan.url, data, error: '' }), (e) => on && setPic({ url: l.scan.url, data: '', error: e.message }));
    return () => { on = false; };
  }, [l.scan.url, own, n]);
  const data = pic.url === l.scan.url ? pic.data : '';
  const html = useMemo(() => (data && !pdf ? `<!DOCTYPE html><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=6"><body style="margin:0;background:#fff"><img src="${data}" style="width:100%;display:block"></body>` : ''), [data, pdf]);
  const source = useMemo(() => (own ? { uri: BASE + l.scan.url, headers: authHeader() } : { html }), [own, html, l.scan.url]);
  const label = 'The scanned letter';
  return (
    <View style={[{ flex: 1, backgroundColor: '#FFFFFF' }, style]} accessibilityLabel={label}>
      {pic.url === l.scan.url && pic.error ? <Empty icon={I.ScanLine} title="The scan cannot be shown now" text={pic.error} action="Try again" onAction={() => setN(n + 1)} />
        : !own && !data ? <Bone h="100%" r={0} />
          : web ? React.createElement('iframe', { title: label, ...(pdf ? { src: data } : { srcDoc: html }), style: { border: 0, width: '100%', height: '100%', display: 'block' } })
            : <WebView source={source} originWhitelist={['*']} style={{ flex: 1 }} onShouldStartLoadWithRequest={(r) => r.url === 'about:blank' || r.url.startsWith(BASE)} />}
    </View>
  );
}
