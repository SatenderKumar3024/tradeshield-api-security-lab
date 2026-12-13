// Reproducible, feature-level synthetic evaluation of the actual lab model.
import {model,Lab} from "../docs/engine.mjs";
import {performance} from "node:perf_hooks";
import {cpus,platform,arch} from "node:os";
import {pathToFileURL} from "node:url";

export function evaluate(role,seed=20261213,n=1000){
  if(!["trader","service"].includes(role)||!Number.isInteger(n)||n<100||n>100000)throw Error("Invalid evaluation configuration");
  let state=seed|0;
  const random=()=>((state=Math.imul(1664525,state)+1013904223|0)>>>0)/4294967296;
  const score=model(role), rows=[];
  for(let i=0;i<n;i++){
    const positive=i%20===0;
    // Independent fixtures, with overlap and ordinary variability; no attack optimization.
    const typical=(role==="service"?5:1)+Math.floor(random()*4);
    const count=positive?Math.min(10,typical+Math.floor(random()*5)):Math.min(10,typical+(random()<.1?2:0));
    const rejected=positive?Math.floor(random()*(count+1)):Math.floor(random()*Math.max(1,Math.ceil(count*.25)));
    rows.push({positive,score:score([count,rejected/count])});
  }
  const threshold=70;
  let tp=0,fp=0,tn=0,fn=0;
  for(const r of rows){if(r.positive){if(r.score>=threshold)tp++;else fn++;}else{if(r.score>=threshold)fp++;else tn++;}}
  const precision=tp+fp?tp/(tp+fp):null,recall=tp/(tp+fn);
  return {role,seed,n,threshold,tp,fp,tn,fn,precision,recall,falsePositiveRate:fp/(fp+tn),f1:precision===null?null:precision+recall?2*precision*recall/(precision+recall):0};
}
export function benchmark(batches=20,requests=100){
  const timings=[];let allowed=0,rejected=0;
  // Warm the code path; initialization and model training excluded.
  const warm=new Lab();for(let i=0;i<100;i++)warm.handle(warm.request(i%15));
  for(let b=0;b<batches;b++){
    const lab=new Lab();
    for(let i=0;i<requests;i++){
      const req=lab.request(i%15),start=performance.now();
      const result=lab.handle(req);timings.push(performance.now()-start);
      if(result.decision==="ALLOW")allowed++;else rejected++;
    }
  }
  timings.sort((a,b)=>a-b);
  const q=p=>timings[Math.ceil(p*timings.length)-1];
  return {batches,requests:timings.length,allowed,rejected,p50Ms:q(.5),p95Ms:q(.95),p99Ms:q(.99),measuredScope:"In-process Lab.handle only; no network, TLS, exchange, initialization or ML queue drain",node:process.version,platform:platform(),arch:arch(),cpuCount:cpus().length};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  console.log(JSON.stringify({scope:"Independent seeded feature-level synthetic test; not real session accuracy or a calibrated compromise probability",evaluation:["trader","service"].flatMap(role=>[20261213,20261214].map(seed=>evaluate(role,seed))),benchmark:benchmark()},null,2));
}
