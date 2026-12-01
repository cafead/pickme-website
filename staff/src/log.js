// Version 2.0: the last lines the app wrote to its log (updates, errors), kept in memory for "Report a problem".
const LINES = [];
const keep = (level, args) => {
  try {
    const t = new Date().toISOString().slice(11, 19);
    LINES.push(`${t} ${level} ${args.map((a) => (typeof a === 'string' ? a : (() => { try { return JSON.stringify(a); } catch (e) { return String(a); } })())).join(' ')}`.slice(0, 600));
    if (LINES.length > 300) LINES.splice(0, LINES.length - 300);
  } catch (e) { /* never break the app for the log */ }
};
['log', 'warn', 'error'].forEach((level) => {
  const orig = console[level]; // eslint-disable-line no-console
  console[level] = (...args) => { keep(level, args); orig.apply(console, args); }; // eslint-disable-line no-console
});
export const logText = async () => LINES.join('\n');
