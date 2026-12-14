// Reproducible, feature-level synthetic evaluation of the actual lab model.
import {model,Lab,syntheticWindows,calibratedPolicy,reviewDecision} from "../docs/engine.mjs";
import {performance} from "node:perf_hooks";
import {cpus,platform,arch} from "node:os";
import {pathToFileURL} from "node:url";

function counts(rows,decision){
  let tp=0,fp=0,tn=0,fn=0;
  for(const r of rows){if(r.positive){if(decision(r))tp++;else fn++;}else{if(decision(r))fp++;else tn++;}}
  const precision=tp+fp?tp/(tp+fp):null,recall=tp/(tp+fn);
  return {tp,fp,tn,fn,precision,recall,falsePositiveRate:fp/(fp+tn),f1:2*tp/(2*tp+fp+fn)};
}
export function evaluate(role,seed=20261215,n=1000){
  const policy=calibratedPolicy(role);
  if(seed===policy.validationSeed)throw Error("Evaluation seed must differ from calibration");
  const score=model(role),rows=syntheticWindows(role,seed,n).map(x=>({...x,score:score(x.features)}));
  const candidate=counts(rows,r=>reviewDecision(r.features,r.score,policy));
  const legacy=counts(rows,r=>r.score>=70);
  const ruleOnly=counts(rows,r=>r.features[1]>=policy.denialThreshold);
  return {role,seed,n,policy,...candidate,legacy,ruleOnly,recallLift:candidate.recall-legacy.recall,targetMet:candidate.recall>=.85&&candidate.falsePositiveRate<=.02};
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
  console.log(JSON.stringify({scope:"Fresh frozen synthetic test seeds 20261215/16; calibration 20261201/02; comparison with legacy threshold 70 and rule-only. Not real session accuracy or probability.",evaluation:["trader","service"].flatMap(role=>[20261215,20261216].map(seed=>evaluate(role,seed))),benchmark:benchmark()},null,2));
}
