// @ts-nocheck
import { zoomIdentity } from 'd3-zoom';
// What is on screen right now. Shared by the drawing code and the panels, so it lives in one place.
export const view = { W:0, H:0, DPR:1, transform: zoomIdentity, mode:'web', hover:null, selected:null, pathNodes:new Set(), pathLinks:new Set(), pathIdx:new Map(), pathSeq:[], pathT0:0, matchSet:null, sugActive:null, tokens:{}, editing:null, draft:null, dictate:null };
