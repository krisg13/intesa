// The force simulation that lays the map out, in either view.
import * as d3 from '@/lib/d3';
import type { ForceLink, ForceManyBody, ForceX, ForceY, Simulation } from 'd3-force';
import { animate } from '@/graph/draw';
import { YOU, links, nodes, radius } from '@/model';
import { view } from '@/state';
import type { Link, Person } from '@/types';

export let sim: Simulation<Person, Link>;
const linkForce = () => sim.force('link') as ForceLink<Person, Link>;
const charge = () => sim.force('charge') as ForceManyBody<Person>;
const forceX = () => sim.force('x') as ForceX<Person>, forceY = () => sim.force('y') as ForceY<Person>;

/** Connections: rings around you. Geography: everyone pulled to their city. */
export function applyMode(){
  if (view.mode==='web'){
    linkForce().distance(l=>l.source.degree===0?150:l.target.degree===3?40:66).strength(.55);
    charge().strength(n=>n.degree===0?-1100:n.degree===1?-320:-120).distanceMax(700);
    forceX().x(0).strength(.025); forceY().y(0).strength(.03);
    YOU.fx=0; YOU.fy=0;
  } else {
    linkForce().distance(30).strength(.04);
    charge().strength(-40).distanceMax(140);
    forceX().x(n=>n.gx).strength(.3); forceY().y(n=>n.gy).strength(.3);
    YOU.fx=null; YOU.fy=null;
  }
  sim.alpha(1).restart();
}
export function initSim(){
  sim = d3.forceSimulation<Person, Link>(nodes).alphaDecay(.028).velocityDecay(.42)
    .force('link', d3.forceLink<Person, Link>(links).id(d=>d.id))
    .force('charge', d3.forceManyBody<Person>())
    .force('collide', d3.forceCollide<Person>().radius(n=>radius(n)+5).strength(.8))
    .force('x', d3.forceX<Person>()).force('y', d3.forceY<Person>())
    .on('tick', ()=>animate(0));
  nodes.forEach((n,i)=>{ const a=i*2.4, r=n.degree===0?0:n.degree===1?120:n.degree===2?260:360; n.x=Math.cos(a)*r; n.y=Math.sin(a)*r; });
  YOU.fx=0;
  YOU.fy=0;
  applyMode();
}
