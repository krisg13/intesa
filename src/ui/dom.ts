// @ts-nocheck

export const isPhone = () => matchMedia('(max-width:900px)').matches;
export const page=document.getElementById('page'), emptyEl=document.getElementById('empty');
export function sheet(st){ if (st) document.body.dataset.sheet=st; else delete document.body.dataset.sheet; }
export function syncEmpty(){ const none = panel.hidden && sugPanel.hidden; emptyEl.hidden = !none; if (none) sheet(null); }
export function esc(s){ return String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }
// search
export const q=document.getElementById('q'), results=document.getElementById('results'), panel=document.getElementById('panel'), panelBody=document.getElementById('panelBody'), sugPanel=document.getElementById('sugPanel'), sugBody=document.getElementById('sugBody'), hint=document.getElementById('hint'), scrimR=document.getElementById('scrimR'), scrimL=document.getElementById('scrimL');
const importNote=document.getElementById('importNote');
export function say(msg){ importNote.hidden=!msg; importNote.textContent=msg||''; }
