import test from "node:test";
import assert from "node:assert/strict";
import {evaluate,benchmark} from "../benchmarks/evaluate.mjs";
test("held-out synthetic metrics are reproducible and counts reconcile",()=>{
 for(const role of ["trader","service"]){
  const a=evaluate(role,20261213,200),b=evaluate(role,20261213,200);
  assert.deepEqual(a,b);
  assert.equal(a.tp+a.fn,10);assert.equal(a.fp+a.tn,190);
  assert.ok(a.recall>=0&&a.recall<=1&&a.falsePositiveRate>=0&&a.falsePositiveRate<=1);
 }
});
test("timing report describes and reconciles measured workload",()=>{
 const r=benchmark(2,20);
 assert.equal(r.requests,40);assert.equal(r.allowed+r.rejected,40);
 assert.ok(r.p50Ms>=0&&r.p99Ms>=r.p95Ms&&r.p95Ms>=r.p50Ms);
});
