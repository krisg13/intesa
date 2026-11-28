// Intesa starts here. The order matters: the map's data first, then the canvas that draws it, then the controls.
import * as d3 from '@/lib/d3';
import { CLOUD } from '@/config';
import { cloud } from '@/data/cloud';
import { addSampleThreads, buildSample } from '@/data/sample';
import { restoreLocalEdits } from '@/data/store';
import { animate, canvas, initTheme, resize } from '@/graph/draw';
import { loadPlaces } from '@/data/places';
import { buildLand, geoXY, placeGeo } from '@/graph/geo';
import { fitK, initPointer, zoom } from '@/graph/interact';
import { initSim, sim } from '@/graph/sim';
import { describeTies, nodes, rebuildIndex, stampBirth, weighLinks } from '@/model';
import { isNative } from '@/native';
import { view } from '@/state';
import { initContacts } from '@/ui/contacts';
import { hint, q, say } from '@/ui/dom';
import { fillLists, initEdit, updateStats } from '@/ui/edit';
import { initList } from '@/ui/list';
import { initModes } from '@/ui/modes';
import { initKeyboard } from '@/ui/keyboard';
import { initNotes } from '@/ui/notes';
import { inViewer } from '@/ui/save';
import { initSearch } from '@/ui/search';
import { initVoice } from '@/voice/voice';

// The map. Signed out, it is the sample plus whatever was edited in this browser; signed in, it starts with you alone
// and fills from the database once the session is confirmed (cloud.start, below).
if (!CLOUD){ buildSample(); restoreLocalEdits(); }
rebuildIndex(); describeTies();
if (!CLOUD) addSampleThreads();
weighLinks(); stampBirth();

// The canvas.
initTheme();
buildLand(); nodes.forEach(placeGeo);
initSim();
initPointer();

// The controls.
initSearch(); initModes(); initList(); initNotes(); initEdit(); initVoice(); initContacts(); initKeyboard();
q.addEventListener('input',()=>say(''));

// Installable: on its own https address the service worker keeps the shell for offline use. The phone app carries
// its own copy, and inside the artifact viewer there is nothing to register.
if ('serviceWorker' in navigator && !isNative && !inViewer() && /^https?:$/.test(location.protocol) && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)){ addEventListener('load',()=>{ navigator.serviceWorker.register('sw.js').catch(()=>{}); }); }

updateStats();
fillLists();
cloud.start();
// The full list of places arrives after the first drawing; anyone whose city it can now find moves to where they belong.
setTimeout(()=>{ loadPlaces().then(ok=>{ if (!ok) return;
  let moved=false; for (const n of nodes){ const at=geoXY(n); if (Math.hypot((n.gx??at.x)-at.x,(n.gy??at.y)-at.y)>40 || n.gx===undefined){ placeGeo(n); moved=true; } }
  if (view.mode==='map' && moved) sim.alpha(.6).restart(); else animate(0); }); },400);
resize();
view.transform=d3.zoomIdentity.translate(view.W/2,view.H/2).scale(fitK());
d3.select(canvas).call(zoom.transform,view.transform);
animate(4500);
setTimeout(()=>hint.classList.add('gone'),9000);
