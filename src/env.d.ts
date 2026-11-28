// Things the page may find on `window` that TypeScript does not know about.
interface Window {
  /** Present only inside the claude.ai artifact viewer, where the page can ask Claude to read a sentence. */
  claude?: { use(name: string): Promise<{ json(prompt: string, options?: { modelTier?: string }): Promise<unknown> } | null> };
}
