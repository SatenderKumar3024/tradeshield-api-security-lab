import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {Lab} from "./docs/engine.mjs";

const lab=new Lab();
const reply=(res,status,body)=>{res.writeHead(status,{"Content-Type":"application/json","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});res.end(JSON.stringify(body));};
const publicFiles={"/":["index.html","text/html; charset=utf-8"],"/index.html":["index.html","text/html; charset=utf-8"],"/engine.mjs":["engine.mjs","text/javascript; charset=utf-8"],"/architecture.svg":["architecture.svg","image/svg+xml"],"/visual-lab.html":["visual-lab.html","text/html; charset=utf-8"],"/architecture-atlas.svg":["architecture-atlas.svg","image/svg+xml"],"/visual-audit.md":["visual-audit.md","text/plain; charset=utf-8"]};
export const server=createServer(async(req,res)=>{
  try{
    // Restrict loopback authority as well as network binding (DNS rebinding defense).
    if(!["127.0.0.1:8787","localhost:8787"].includes(req.headers.host))
      return reply(res,403,{error:"HOST"});
    if(req.headers.origin&&!["http://127.0.0.1:8787","http://localhost:8787"].includes(req.headers.origin))
      return reply(res,403,{error:"ORIGIN"});
    if(!req.url?.startsWith("/")||req.url.startsWith("//"))return reply(res,400,{error:"TARGET"});
    const url=new URL(req.url,"http://127.0.0.1");
    if(req.method==="GET"&&Object.hasOwn(publicFiles,url.pathname)){
      const [file,type]=publicFiles[url.pathname];
      const data=await readFile(new URL("./docs/"+file,import.meta.url));
      res.writeHead(200,{"Content-Type":type,"X-Content-Type-Options":"nosniff"});return res.end(data);
    }
    if(req.method==="GET"&&url.pathname==="/health")return reply(res,200,{status:"ok",mode:"LOCAL_SYNTHETIC",queue:lab.queue.length});
    if(!["GET","POST","DELETE"].includes(req.method))return reply(res,405,{error:"METHOD"});
    let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>4096){reply(res,413,{error:"BODY_TOO_LARGE"});return;}chunks.push(chunk);}
    let raw;try{raw=new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat(chunks));}catch{return reply(res,400,{error:"UTF8"});}
    let body={};if(raw){try{body=JSON.parse(raw);}catch{return reply(res,400,{error:"JSON"});}}
    if(!body||typeof body!=="object"||Array.isArray(body))return reply(res,400,{error:"SCHEMA"});
    const token=(req.headers.authorization||"").startsWith("Bearer ")?req.headers.authorization.slice(7):"";
    // Only known request fields cross the API boundary; failure-injection flags never do.
    const r={token,method:req.method,path:url.pathname,account:body.account??url.searchParams.get("account"),
      instrument:body.instrument,quantity:body.quantity,price:body.price,key:req.headers["idempotency-key"]};
    const event=lab.handle(r);
    const response={correlationId:event.id,decision:event.decision,reason:event.reason};
    if(event.decision==="ALLOW"){response.order=event.order;response.balance=event.balance;}
    reply(res,event.code,response);
  }catch{if(!res.headersSent)reply(res,500,{error:"LOCAL_FAILURE"});else res.end();}
});
server.requestTimeout=10000;
server.headersTimeout=5000;
const worker=setInterval(()=>{for(let i=0;i<8&&lab.queue.length;i++)lab.analyzeNext();},100);
worker.unref();
server.on("close",()=>clearInterval(worker));
server.listen(8787,"127.0.0.1",()=>console.log("TradeShield synthetic lab: http://127.0.0.1:8787"));
