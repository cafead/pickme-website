// iPad (owner, 3 Dec 2026: "new ipad app" for both apps). On a wide screen the app is one centred column, no wider
// than FRAME_MAX, with the cafe's background on both sides; sheets and anything sized from the screen width use the
// column's width (useFrame), so a phone and an iPad show the same layout.
import { useWindowDimensions } from 'react-native';

export const FRAME_MAX = 720;
export const frameStyle = { flex: 1, width: '100%', maxWidth: FRAME_MAX, alignSelf: 'center' };
export function useFrame() {
  const d = useWindowDimensions();
  return { ...d, width: Math.min(d.width, FRAME_MAX), screenWidth: d.width };
}
