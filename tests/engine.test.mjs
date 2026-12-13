import test from "node:test";
import assert from "node:assert/strict";
import {Lab,risk,scenarios} from "../docs/engine.mjs";

const expected=[201,201,401,401,403,200,429,403,400,422,403,201,503,503,503];
for(let i=0;i<scenarios.length;i++){
  test(scenarios[i][0],()=>{
    const lab=new Lab();
    if(i===5)lab.handle(lab.request(0));
    const event=lab.handle(lab.request(i));
    assert.equal(event.code,expected[i]);
    assert.equal(event.trace.length,10);
    assert.equal(event.trace[9].status,"PASS");
    if(event.decision==="DENY")assert.notEqual(event.trace[7].status,"PASS");
    if(i===5)assert.equal(lab.orders.size,1);
    if(i===11)assert.equal(lab.analyzeNext().status,"UNAVAILABLE");
  });
}
test("integer exposure arithmetic",()=>{
  const r=risk({quantity:2,price:250000});
  assert.deepEqual([r.notional,r.projected,r.remaining],[5000000,7000000,3000000]);
  assert.equal(risk({quantity:1,price:1}).reason,"PRICE_COLLAR");
  assert.equal(risk({quantity:1.5,price:250000}).pass,false);
  assert.equal(risk({quantity:5,price:250000}).reason,"QUANTITY_LIMIT");
});
test("atomic reservations and cancellation",()=>{
  const l=new Lab(),a=l.handle(l.request(0));
  assert.equal(l.handle(l.request(0)).reason,"EXPOSURE_LIMIT");
  const cancel=l.handle({...l.request(),method:"DELETE",path:"/orders/"+a.order.id});
  assert.equal(cancel.reason,"CANCELLED");assert.equal(l.exposure("A"),2000000);
  assert.equal(l.handle(l.request()).code,201);
});
test("object ownership and read-only role",()=>{
  const l=new Lab(),a=l.handle(l.request());
  assert.equal(l.handle({...l.request(1),method:"GET",path:"/orders/"+a.order.id}).code,404);
  assert.equal(l.handle({...l.request(),token:"demo-reader"}).code,403);
});
test("idempotency payload mismatch",()=>{
  const l=new Lab();l.handle(l.request());
  assert.equal(l.handle({...l.request(5),quantity:1}).code,409);
  assert.equal(l.orders.size,1);
});
test("separate model inference and reproducibility",()=>{
  const a=new Lab(),b=new Lab();
  for(const i of [1,7,7,1]){
    const x=a.handle(a.request(i)),y=b.handle(b.request(i));
    assert.equal(x.reason,y.reason);
    const p=a.analyzeNext(),q=b.analyzeNext();
    assert.deepEqual(p,q);assert.ok(p.score>=0&&p.score<=100);
  }
});
test("bounded telemetry and accounting",()=>{
  const l=new Lab();for(let i=0;i<300;i++)l.handle(l.request(2));
  assert.equal(l.events.length,200);assert.equal(l.queue.length,256);
  assert.equal(l.counts.dropped,44);assert.equal(l.counts.total,l.counts.deny+l.counts.allow);
});
