// @ts-nocheck
import * as d3 from '@/lib/d3';
import { animate } from '@/graph/draw';
import { YOU, links, nodes, radius } from '@/model';
import { view } from '@/state';

export let sim;
export function applyMode(){
  if (view.mode==='web'){
    sim.force('link').distance(l=>l.source.degree===0?150:l.target.degree===3?40:66).strength(.55);
    sim.force('charge').strength(n=>n.degree===0?-1100:n.degree===1?-320:-120).distanceMax(700);
    sim.force('x').x(0).strength(.025); sim.force('y').y(0).strength(.03);
    YOU.fx=0; YOU.fy=0;
  } else {
    sim.force('link').distance(30).strength(.04);
    sim.force('charge').strength(-40).distanceMax(140);
    sim.force('x').x(n=>n.gx).strength(.3); sim.force('y').y(n=>n.gy).strength(.3);
    YOU.fx=null; YOU.fy=null;
  }
  sim.alpha(1).restart();
}
export function init_sim_1(){
sim = d3.forceSimulation(nodes).alphaDecay(.028).velocityDecay(.42)
  .force('link', d3.forceLink(links).id(d=>d.id))
  .force('charge', d3.forceManyBody())
  .force('collide', d3.forceCollide().radius(n=>radius(n)+5).strength(.8))
  .force('x', d3.forceX()).force('y', d3.forceY())
  .on('tick', ()=>animate(0));
nodes.forEach((n,i)=>{ const a=i*2.4, r=n.degree===0?0:n.degree===1?120:n.degree===2?260:360; n.x=Math.cos(a)*r; n.y=Math.sin(a)*r; });
YOU.fx=0;
YOU.fy=0;
applyMode();
}
