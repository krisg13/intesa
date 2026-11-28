// Where this copy of Intesa keeps your map. With no url, the page shows sample data and offers no sign-in.
// The key is the project's publishable key: it is meant to be public, and row security decides what it can reach.
// A developer can point a browser at another project by storing {"url":"…","anonKey":"…"} under localStorage "intesa.supabase".
window.INTESA_SUPABASE = { url: 'https://sssbxtjqvollmknofuhu.supabase.co', anonKey: 'sb_publishable_rckj02WLBIYmcTW_1CAwAQ_aQkImvkv' };
try { const o = JSON.parse(localStorage.getItem('intesa.supabase') || 'null'); if (o && o.url && o.anonKey) window.INTESA_SUPABASE = o; } catch (e) {}
