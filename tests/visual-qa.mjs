import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {chromium} from "playwright";

await mkdir("visual-evidence",{recursive:true});
const browser=await chromium.launch({headless:true});
try{
  const page=await browser.newPage({viewport:{width:1366,height:900}});
  const errors=[],foreign=[];
  page.on("pageerror",e=>errors.push(String(e)));
  await page.route("**/*",route=>{
    if(!route.request().url().startsWith("http://127.0.0.1:8799/")){
      foreign.push(route.request().url());return route.abort();
    }return route.continue();
  });
  await page.goto("http://127.0.0.1:8799/visual-lab.html");
  await page.locator("#scenario").selectOption("0");
  assert.equal(await page.locator("#total").innerText(),"0");
  const step=async()=>{const b=page.locator("#step");for(let i=0;i<12&&await b.isEnabled();i++)await b.click();assert.ok(await b.isDisabled());};
  const run=async value=>{await page.locator("#scenario").selectOption(value);await page.locator("#new").click();await step();};
  await run("5");assert.equal(await page.locator("#total").innerText(),"0");assert.match(await page.locator("#hint").innerText(),/previously accepted/);
  await run("0");assert.match(await page.locator("#decision").innerText(),/ORDER_ACCEPTED/);assert.equal(await page.locator("#exposure").innerText(),"70,000");
  assert.match(await page.locator("#review").innerText(),/REQ-00001/);
  await run("5");assert.match(await page.locator("#decision").innerText(),/IDEMPOTENT_REPLAY/);assert.equal(await page.locator("#exposure").innerText(),"70,000");
  await page.locator("#scenario").selectOption("4");await page.locator("#new").click();
  await page.locator("#step").click();await page.locator("#step").click();await page.locator("#step").click();
  assert.equal(await page.locator(".stage.fail").count(),1);assert.equal(await page.locator(".stage.skipped").count(),5);
  assert.equal(await page.locator(".stage.skipped.active").count(),0);
  await step();assert.match(await page.locator("#decision").innerText(),/AUTHORIZATION/);assert.equal(await page.locator("#counts").innerText(),"2 / 1");
  assert.equal(await page.locator("#exposure").innerText(),"70,000");
  await run("cancel");assert.equal(await page.locator("#exposure").innerText(),"20,000");
  await run("11");assert.match(await page.locator("#decision").innerText(),/ORDER_ACCEPTED/);assert.match(await page.locator("#review").innerText(),/Model unavailable/);
  assert.equal(await page.locator("#total").innerText(),"5");
  await page.locator("#events tr").last().getByRole("button",{name:"Inspect"}).click();
  assert.match(await page.locator("#decision").innerText(),/REQ-00001/);assert.equal(await page.locator("#total").innerText(),"5");
  await page.screenshot({path:"visual-evidence/desktop.png",fullPage:true});
  await page.setViewportSize({width:390,height:844});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.screenshot({path:"visual-evidence/mobile.png",fullPage:true});
  await page.locator("#reset").click();await page.locator("#scenario").selectOption("mixed");await page.locator("#speed").selectOption("120");
  await page.locator("#play").click();await page.waitForFunction(()=>document.getElementById("total").textContent!=="0");
  await page.locator("#pause").click();const active=await page.locator("#decision").innerText();
  await page.waitForTimeout(350);assert.equal(await page.locator("#decision").innerText(),active);
  await page.locator("#reset").click();assert.equal(await page.locator("#total").innerText(),"0");
  await page.goto("http://127.0.0.1:8799/architecture-atlas.svg");assert.equal(await page.locator("svg").count(),1);assert.equal(await page.locator("parsererror").count(),0);
  await page.locator("svg").screenshot({path:"visual-evidence/architecture-atlas.png"});
  assert.deepEqual(errors,[]);assert.deepEqual(foreign,[]);
  console.log("Visual QA passed: duplicate prerequisite, normal, duplicate, denial, skipped stages, cancellation, ML outage, history, pause, reset, responsive width and SVG.");
}finally{await browser.close();}
