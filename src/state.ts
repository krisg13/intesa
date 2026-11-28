import { zoomIdentity } from 'd3-zoom';
import type { Tokens, View } from '@/types';

/** What is on screen right now. The drawing code and the panels both read and change it, so it lives in one place. */
export const view: View = {
  W: 0, H: 0, DPR: 1, transform: zoomIdentity, mode: 'web', hover: null, selected: null,
  pathNodes: new Set(), pathLinks: new Set(), pathIdx: new Map(), pathSeq: [], pathT0: 0,
  matchSet: null, sugActive: null, tokens: {} as Tokens, editing: null, draft: null, dictate: null, writing: false,
};
