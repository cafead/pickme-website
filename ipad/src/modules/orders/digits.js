// A phone number typed on a Nepali keyboard (९८...) as 0 to 9, while she types: every check and the server then read the same.
export const latin = (t) => String(t || '').replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 0x966));
