// How things move (DESIGN.md, "Motion"). Only transform and opacity, on the UI thread, and gentler when the iPad is set to
// Reduce Motion. Anything used a hundred times a day (tabs, sections, typing) does not move at all.
import { cubicBezier, Easing, FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';

export const OUT = Easing.bezier(0.23, 1, 0.32, 1);
export const IN_OUT = Easing.bezier(0.77, 0, 0.175, 1);
// How a card arrives when a page opens: put in an Animated.View's style. A CSS animation, so it never touches the layout.
const rise = { from: { opacity: 0, transform: [{ translateY: 14 }] }, to: { opacity: 1, transform: [{ translateY: 0 }] } };
export const enter = (n = 0) => ({ animationName: rise, animationDuration: 420, animationDelay: Math.min(n, 10) * 45, animationFillMode: 'backwards', animationTimingFunction: cubicBezier(0.23, 1, 0.32, 1) });
export const appear = FadeIn.duration(180);
export const vanish = FadeOut.duration(120);
export const settle = LinearTransition.duration(260).easing(OUT);
