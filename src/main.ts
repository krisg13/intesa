// @ts-nocheck
import * as d3 from '@/lib/d3';
import { cloud } from '@/data/cloud';
import { init_sample_1, init_sample_2 } from '@/data/sample';
import { init_store_1 } from '@/data/store';
import { animate, canvas, init_draw_1, resize } from '@/graph/draw';
import { init_geo_1 } from '@/graph/geo';
import { fitK, init_interact_1, zoom } from '@/graph/interact';
import { init_sim_1 } from '@/graph/sim';
import { init_model_1, init_model_2 } from '@/model';
import { view } from '@/state';
import { init_contacts_1 } from '@/ui/contacts';
import { hint, q, say } from '@/ui/dom';
import { fillLists, init_edit_1, updateStats } from '@/ui/edit';
import { init_modes_1 } from '@/ui/modes';
import { inViewer } from '@/ui/save';
import { init_search_1 } from '@/ui/search';
import { init_voice_1 } from '@/voice/voice';

init_sample_1();
init_store_1();
init_model_1();
init_sample_2();
init_model_2();
init_draw_1();
init_geo_1();
init_sim_1();
init_interact_1();
init_search_1();
init_modes_1();
init_edit_1();
init_voice_1();
init_contacts_1();
// installable: on its own https address the service worker keeps the shell for offline use; inside the artifact viewer there is nothing to register
if ('serviceWorker' in navigator && !inViewer() && /^https?:$/.test(location.protocol) && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)){ addEventListener('load',()=>{ navigator.serviceWorker.register('sw.js').catch(()=>{}); }); }
q.addEventListener('input',()=>say(''));
updateStats();
fillLists();
cloud.start();
resize();
view.transform=d3.zoomIdentity.translate(view.W/2,view.H/2).scale(fitK());
d3.select(canvas).call(zoom.transform,view.transform);
animate(4500);
setTimeout(()=>hint.classList.add('gone'),9000);
