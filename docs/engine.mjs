// Local defensive simulation; tokens are fictional fixtures, not real authentication.
export const stages=["Receive","Transport fixture","Identity","Authorization","Validation / rate","Idempotency","Financial risk","Exchange","Reconcile","Telemetry"];
export const limits=Object.freeze({quantity:4,notional:7500000,exposure:10000000,price:250000,multiplier:10});
const identities={"demo-human":{id:"human",account:"A",role:"trader"},"demo-algo":{id:"algo",account:"B",role:"service"},"demo-reader":{id:"reader",account:"A",role:"analyst"}};
const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
export function risk({quantity,price,multiplier=10,existing=2000000,outstanding=0,limit=10000000,maxNotional=7500000}){
  if(![quantity,price,multiplier,limit,maxNotional].every(v=>int(v,1,1000000000))||![existing,outstanding].every(v=>int(v,0,1000000000)))return {pass:false,reason:"INVALID_RISK_INPUT"};
  const notional=quantity*price*multiplier,projected=existing+outstanding+notional;
  if(!Number.isSafeInteger(projected))return {pass:false,reason:"OVERFLOW"};
  const reason=quantity>4?"QUANTITY_LIMIT":notional>maxNotional?"NOTIONAL_LIMIT":Math.abs(price-250000)>12500?"PRICE_COLLAR":projected>limit?"EXPOSURE_LIMIT":"PASS";
  return {pass:reason==="PASS",reason,notional,projected,remaining:limit-projected,limit};
}
// Seeded isolation forest, 32 trees, 32 normal synthetic training samples/tree.
export function model(role){
  let seed=role==="service"?82:41;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296;
  const data=Array.from({length:64},()=>[(role==="service"?5:1)+random()*3,random()*.18]);
  const grow=(rows,d=0)=>{
    if(rows.length<2||d===5)return {n:rows.length};
    const range=f=>[Math.min(...rows.map(x=>x[f])),Math.max(...rows.map(x=>x[f]))];
    const axes=[0,1].filter(f=>range(f)[0]<range(f)[1]);
    if(!axes.length)return {n:rows.length};
    const f=axes[Math.floor(random()*axes.length)],[lo,hi]=range(f),cut=lo+(hi-lo)*Math.max(Number.EPSILON,random());
    return {f,cut,a:grow(rows.filter(x=>x[f]<cut),d+1),b:grow(rows.filter(x=>x[f]>=cut),d+1)};
  };
  const trees=Array.from({length:32},()=>{const a=[...data];for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return grow(a.slice(0,32));});
  const c=n=>n<2?0:2*Array.from({length:n-1},(_,i)=>1/(i+1)).reduce((a,b)=>a+b,0)-2*(n-1)/n;
  const length=(t,x,d=0)=>t.n!==undefined?d+c(t.n):length(x[t.f]<t.cut?t.a:t.b,x,d+1);
  return x=>Math.round(100*2**(-(trees.reduce((s,t)=>s+length(t,x),0)/trees.length)/c(32)));
}

// Validation-only calibration. No production identity or order decision depends on this policy.
export function syntheticWindows(role,seed,n=1000){
  if(!["trader","service"].includes(role)||!Number.isInteger(n)||n<100||n>100000)throw Error("Invalid evaluation configuration");
  let state=seed|0;
  const random=()=>((state=Math.imul(1664525,state)+1013904223|0)>>>0)/4294967296;
  return Array.from({length:n},(_,i)=>{
    const positive=i%20===0,typical=(role==="service"?5:1)+Math.floor(random()*4);
    const count=positive?Math.min(10,typical+Math.floor(random()*5)):Math.min(10,typical+(random()<.1?2:0));
    const rejected=positive?Math.floor(random()*(count+1)):Math.floor(random()*Math.max(1,Math.ceil(count*.25)));
    return {positive,features:[count,rejected/count]};
  });
}
const policyCache=new Map();
export function reviewDecision(features,score,policy){
  return features[1]>=policy.denialThreshold || score>=policy.scoreThreshold;
}
export function calibratedPolicy(role){
  if(policyCache.has(role))return policyCache.get(role);
  const scoring=model(role),validationSeed=role==="trader"?20261201:20261202;
  const rows=syntheticWindows(role,validationSeed,4000).map(x=>({...x,score:scoring(x.features)}));
  const negatives=rows.filter(x=>!x.positive).length;
  let best=null;
  // Include rule-only and model-only candidates; select maximum validation recall within a 1% FPR budget.
  for(const denialThreshold of [.25,.30,.35,.40,.50,2]){
    for(let scoreThreshold=0;scoreThreshold<=101;scoreThreshold++){
      let tp=0,fp=0;const p={denialThreshold,scoreThreshold};
      for(const x of rows)if(reviewDecision(x.features,x.score,p)){if(x.positive)tp++;else fp++;}
      if(fp/negatives>.01)continue;
      if(!best||tp>best.tp||(tp===best.tp&&fp<best.fp))best={...p,tp,fp,validationSeed,validationSize:rows.length,validationFpr:fp/negatives};
    }
  }
  const policy=Object.freeze(best);policyCache.set(role,policy);return policy;
}

export const scenarios=[
 ["Normal human",{}],["Normal algorithm",{token:"demo-algo",account:"B"}],["Invalid credential",{token:"invalid"}],["Expired credential",{token:"demo-expired"}],
 ["Cross-account",{account:"B"}],["Duplicate order",{repeat:true}],["Excessive volume",{burst:true}],["Elevated-risk session",{token:"demo-algo",account:"A"}],
 ["Invalid schema",{quantity:0}],["Exposure violation",{lowLimit:true}],["Unauthorized administration",{path:"/admin"}],["ML unavailable",{mlDown:true}],
 ["Identity unavailable",{identityDown:true}],["Risk storage unavailable",{riskDown:true}],["Emergency restriction",{kill:true}]
];
export class Lab{
  constructor(){this.reset();}
  reset(){this.seq=0;this.orders=new Map();this.keys=new Map();this.rates=new Map();this.sessions=new Map();this.events=[];this.queue=[];this.alerts=[];this.counts={total:0,allow:0,deny:0,dropped:0};this.reasons={};this.models={trader:model("trader"),service:model("service")};this.lastKey=null;}
  request(i=0){const [name,x]=scenarios[i]||scenarios[0];return {name,token:"demo-human",account:"A",method:"POST",path:"/orders",instrument:"GOLD-DEMO",quantity:2,price:250000,key:x.repeat&&this.lastKey?this.lastKey:"K"+(this.seq+1),...x};}
  exposure(account){return [...this.orders.values()].filter(o=>o.account===account&&o.state!=="CANCELLED").reduce((s,o)=>s+o.notional,2000000);}
  handle(r){
    const clock=()=>globalThis.performance?.now()??Date.now();
    const start=clock(),id="REQ-"+String(++this.seq).padStart(5,"0"),trace=stages.map(stage=>({stage,status:"SKIPPED"}));
    let identity=null,order=null,calc=null;
    const mark=(i,status,detail)=>trace[i]={stage:stages[i],status,detail};
    const finish=(code,reason,i=null)=>{
      if(i!==null)mark(i,"FAIL",reason);mark(9,"PASS","Decision recorded");
      const event={id,name:r.name||"API request",identity:identity?.id||"unknown",role:identity?.role||"unknown",account:typeof r.account==="string"?r.account:"unknown",endpoint:r.method+" "+r.path,code,decision:code<300?"ALLOW":"DENY",reason,trace,order:order?{...order}:null,risk:calc,durationMs:clock()-start,time:this.seq,mlDown:r.mlDown===true};
      this.counts.total++;this.counts[code<300?"allow":"deny"]++;this.reasons[reason]=(this.reasons[reason]||0)+1;
      this.events.push(event);if(this.events.length>200)this.events.shift();
      if(this.queue.length<256)this.queue.push(event);else this.counts.dropped++;
      return event;
    };
    mark(0,"PASS",id);mark(1,"PASS","Local fixture; not TLS verification");
    if(r.identityDown)return finish(503,"IDENTITY_UNAVAILABLE",2);
    identity=Object.hasOwn(identities,r.token)?identities[r.token]:null;
    if(!identity)return finish(401,"INVALID_OR_EXPIRED",2);
    mark(2,"PASS",identity.role);
    const target=typeof r.path==="string"?r.path.match(/^\/orders\/(O\d+)$/):null;
    const read=r.method==="GET"&&(r.path==="/positions"||r.path==="/account"||target);
    const create=r.method==="POST"&&r.path==="/orders",cancel=r.method==="DELETE"&&target;
    if(r.account!==identity.account||(!read&&!create&&!cancel)||((create||cancel)&&identity.role==="analyst"))return finish(403,"AUTHORIZATION",3);
    if(target){order=this.orders.get(target[1]);if(!order||order.account!==identity.account){order=null;return finish(404,"RESOURCE_NOT_FOUND",3);}}
    mark(3,"PASS","Account and operation verified");
    const recent=(this.rates.get(identity.id)||[]).filter(x=>x>this.seq-10);recent.push(this.seq);this.rates.set(identity.id,recent);
    if(r.burst||recent.length>8)return finish(429,"RATE_LIMIT",4);
    if(create&&(!int(r.quantity,1,1000000)||!int(r.price,1,1000000000)||r.instrument!=="GOLD-DEMO"||typeof r.key!=="string"||!r.key.length||r.key.length>80))return finish(400,"SCHEMA",4);
    mark(4,"PASS","Schema and synthetic event-window rate");
    if(create){
      const key=JSON.stringify([identity.id,r.path,r.key]),fingerprint=JSON.stringify([r.account,r.instrument,r.quantity,r.price]),prior=this.keys.get(key);
      if(prior){if(prior.fingerprint!==fingerprint)return finish(409,"IDEMPOTENCY_CONFLICT",5);order=prior.snapshot;mark(5,"PASS","Original outcome reused");return finish(200,"IDEMPOTENT_REPLAY");}
      mark(5,"PASS","New request key");
      if(r.riskDown||r.kill)return finish(503,r.kill?"KILL_SWITCH":"RISK_UNAVAILABLE",6);
      calc=risk({quantity:r.quantity,price:r.price,existing:this.exposure(identity.account),limit:r.lowLimit?6000000:limits.exposure});
      if(!calc.pass)return finish(422,calc.reason,6);
      if(this.orders.size>=2000)return finish(503,"CAPACITY",6);
      mark(6,"PASS","Single-event-loop reservation");order={id:"O"+this.seq,account:identity.account,instrument:r.instrument,notional:calc.notional,state:"ACCEPTED"};
      this.orders.set(order.id,order);this.keys.set(key,{fingerprint,snapshot:{...order}});if(identity.id==="human")this.lastKey=r.key;
      mark(7,"PASS","Synthetic exchange accepted");mark(8,"PASS","Reservation retained");return finish(201,"ORDER_ACCEPTED");
    }
    if(cancel){if(order.state!=="ACCEPTED")return finish(409,"ORDER_NOT_OPEN",7);order.state="CANCELLED";mark(7,"PASS","Cancelled");mark(8,"PASS","Reservation released");return finish(200,"CANCELLED");}
    mark(8,"PASS","Read only");const e=finish(200,"READ");if(!target)e.balance={account:identity.account,grossExposure:this.exposure(identity.account)};return e;
  }
  analyzeNext(){
    const e=this.queue.shift();if(!e)return null;
    if(e.mlDown||!Object.hasOwn(this.models,e.role))return {id:e.id,status:"UNAVAILABLE"};
    const s=(this.sessions.get(e.identity)||[]).filter(x=>x.time>e.time-10);s.push(e);this.sessions.set(e.identity,s);
    const features=[s.length,s.filter(x=>x.decision==="DENY").length/s.length],score=this.models[e.role](features);
    const policy=calibratedPolicy(e.role);
    const a={id:e.id,identity:e.identity,score,features,model:"validation-selected-hybrid-v2",policy,band:reviewDecision(features,score,policy)?"REVIEW":"OBSERVE"};
    if(a.band==="REVIEW"){this.alerts.push(a);if(this.alerts.length>200)this.alerts.shift();}return a;
  }
}
