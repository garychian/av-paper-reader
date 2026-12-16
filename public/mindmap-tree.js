(function(root){
  'use strict';
  function captureBranch(nodes,id){
    const children=new Map(),lookup=new Map(nodes.map(n=>[n.id,n]));
    for(const n of nodes){if(!children.has(n.parent))children.set(n.parent,[]);children.get(n.parent).push(n.id)}
    if(!lookup.has(id))return [];
    const queue=[id],seen=new Set(),points=[];
    for(let index=0;index<queue.length;index++){const next=queue[index];if(seen.has(next))continue;seen.add(next);const n=lookup.get(next);points.push({id:n.id,x:n.x,y:n.y});queue.push(...(children.get(next)||[]))}
    return points;
  }
  function moveBranch(nodes,points,dx,dy){
    if(!points.length||!Number.isFinite(dx)||!Number.isFinite(dy))return;
    // Clamp the entire branch together so its shape and valid storage coordinates survive.
    const bound=1000000;
    dx=Math.max(...points.map(p=>-bound-p.x),Math.min(dx,...points.map(p=>bound-p.x)));
    dy=Math.max(...points.map(p=>-bound-p.y),Math.min(dy,...points.map(p=>bound-p.y)));
    const lookup=new Map(nodes.map(n=>[n.id,n]));
    for(const p of points){const n=lookup.get(p.id);if(n){n.x=p.x+dx;n.y=p.y+dy}}
  }
  const api={captureBranch,moveBranch};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  root.MindmapTree=api;
})(globalThis);
