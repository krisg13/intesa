// @ts-nocheck

// Contact Picker where the browser has one; elsewhere, say so plainly
export const NATIVE = window.intesaNative || null;
export const canPickContacts = !!NATIVE || !!(navigator.contacts && typeof navigator.contacts.select==='function');
// ───────────────────────── adding by voice ─────────────────────────
// Speech becomes a sentence; the sentence becomes fields. Claude parses it inside the artifact viewer; a rule parser does it everywhere else.
export const SR = NATIVE ? null : (window.SpeechRecognition || window.webkitSpeechRecognition || null);
export const canListen = !!(NATIVE || SR);
