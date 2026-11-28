// @ts-nocheck

// Signed in to a Supabase project, the page shows your own people; otherwise the sample below.
export const CFG = (window.INTESA_SUPABASE && window.INTESA_SUPABASE.url) ? window.INTESA_SUPABASE : null;
export const CLOUD = !!(CFG && (()=>{ try{ return Object.keys(localStorage).some(k=>/^sb-.*-auth-token$/.test(k)); }catch(e){ return false; } })());
