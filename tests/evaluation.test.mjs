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

test("calibrated evaluation is independent of validation and compares original policy",()=>{for(const role of ["trader","service"]){const r=evaluate(role,20261215,1000);assert.notEqual(r.seed,r.policy.validationSeed);assert.ok(r.policy.validationFpr<=.01);assert.equal(r.tp+r.fn,50);assert.equal(r.legacy.tp+r.legacy.fn,50);assert.equal(r.recallLift,r.recall-r.legacy.recall);assert.throws(()=>evaluate(role,r.policy.validationSeed));}});
