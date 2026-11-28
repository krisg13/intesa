/** Which Supabase project this copy talks to. Set by config.js, which loads before the app. */
export interface SupabaseConfig { url: string; anonKey: string }
declare global { interface Window { INTESA_SUPABASE?: SupabaseConfig } }

const w = typeof window === 'undefined' ? undefined : window;
/** Null when this copy has no backend: the page then shows sample data and offers no sign-in. */
export const CFG: SupabaseConfig | null = (w && w.INTESA_SUPABASE && w.INTESA_SUPABASE.url) ? w.INTESA_SUPABASE : null;

const hasStoredSession = () => { try { return Object.keys(localStorage).some(k => /^sb-.*-auth-token$/.test(k)); } catch (e) { return false; } };
/** Signed in to a Supabase project, the page shows your own people; otherwise the sample. Decided once, at load. */
export const CLOUD = !!(CFG && hasStoredSession());
