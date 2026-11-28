// The two things a phone shell does that a browser cannot do well: listen, and read the phone's contacts.
// Each shell (iPhone today, Android next) implements the same two plugins, so the page never knows which is behind it.
import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export interface PickedContact { name?: string; email?: string; phone?: string; company?: string; title?: string; city?: string; state?: string; linkedin?: string }

export type SpeechEvent = 'status' | 'partial' | 'final' | 'error';
export interface SpeechPlugin {
  /** Start listening. `terms` are names and places already on the map, which the recogniser should expect to hear. */
  start(options: { terms: string[]; locale: string }): Promise<void>;
  stop(): Promise<void>;
  /** status and error carry `message`; partial and final carry `text`. Listening ends itself after a pause, with `final`. */
  addListener(event: SpeechEvent, fn: (e: { message?: string; text?: string }) => void): Promise<PluginListenerHandle>;
}
export interface ContactPickerPlugin {
  /** Show the system picker. Resolves with the people chosen, or an empty list if it was dismissed. */
  pick(): Promise<{ items: PickedContact[] }>;
  /** Every person in the phone's contacts, after asking permission once. `denied` is true if the answer was no. Company cards are left out. */
  all(): Promise<{ items: PickedContact[]; denied?: boolean }>;
}

export const isNative = Capacitor.isNativePlatform();
export const Speech = isNative ? registerPlugin<SpeechPlugin>('Speech') : null;
export const ContactPicker = isNative ? registerPlugin<ContactPickerPlugin>('ContactPicker') : null;

// In a browser: the Web Speech API and the Contact Picker API, where they exist.
export interface BrowserRecognition {
  lang: string; interimResults: boolean; continuous: boolean; maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null;
  start(): void; stop(): void;
}
type RecognitionCtor = new () => BrowserRecognition;
const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
export const SR: RecognitionCtor | null = Speech ? null : (w.SpeechRecognition || w.webkitSpeechRecognition || null);
export const canListen = !!(Speech || SR);

type BrowserContact = { name?: string[]; email?: string[]; tel?: string[] };
const nav = navigator as unknown as { contacts?: { select(props: string[], options: { multiple: boolean }): Promise<BrowserContact[]> } };
export const browserContacts = (nav.contacts && typeof nav.contacts.select==='function') ? nav.contacts : null;
export const canPickContacts = !!ContactPicker || !!browserContacts;
