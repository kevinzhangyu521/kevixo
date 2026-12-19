// Install PGlite only in an isolated temporary directory. Supply its package entry URL via argv.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {randomUUID} from "node:crypto";
import {pathToFileURL} from "node:url";
if (!process.argv[2]) throw Error("Supply a PGlite ESM entry path from a temporary test environment.");
const { PGlite }=await import(pathToFileURL(process.argv[2]));
const db=new PGlite();
await db.exec("create role anon; create role authenticated; create role service_role;");
await db.exec(readFileSync(new URL("./research-budget.sandbox.sql",import.meta.url),"utf8"));
const admit=async (id,subject="a".repeat(64),n=200)=> (await db.query("select kevixo_research_ai_admit($1,$2,$3) ok",[id,subject,n])).rows[0].ok;
const finish=async (id,status="ok",seconds=0)=>(await db.query("select kevixo_research_ai_finish($1,$2,$3) ok",[id,status,seconds])).rows[0].ok;
const next=(i)=>i.toString(16).padStart(64,"0");
const clean=()=>db.exec("truncate kevixo_research_ai_attempts; update kevixo_research_ai_circuit set failures=0, blocked_until=null;");
await db.exec("set role anon;");
await assert.rejects(admit(randomUUID()),/permission denied/);
await assert.rejects(db.query("select * from kevixo_research_ai_attempts"),/permission denied/);
await db.exec("set role authenticated;");
await assert.rejects(admit(randomUUID()),/permission denied/);
await db.exec("set role service_role;");
let a=randomUUID(),b=randomUUID();
assert.equal(await admit(a),true);assert.equal(await admit(a),false);
assert.equal(await admit(randomUUID()),false);
assert.equal(await admit(b,next(2)),true);assert.equal(await admit(randomUUID(),next(3)),false);
assert.equal(await finish(a),true);assert.equal(await finish(a),false);
assert.equal(await finish(b),true);
await db.exec("reset role;");await clean();
for(let i=1;i<=8;i++){const id=randomUUID();assert.equal(await admit(id,next(i)),true);assert.equal(await finish(id),true);}
assert.equal(await admit(randomUUID(),next(14)), false,"minute call cap");
await clean();
a=randomUUID();assert.equal(await admit(a,next(1),6200),true);await finish(a);
assert.equal(await admit(randomUUID(),next(2),201),false,"minute token cap");
await clean();
for(let i=0;i<4;i++){const id=randomUUID();assert(await admit(id,next(1)));await finish(id);}
assert.equal(await admit(randomUUID(),next(1)),false,"per-user attempt cap");
await clean();
for(let i=1;i<=80;i++){const id=randomUUID();assert(await admit(id,next(i)));await finish(id);await db.query("update kevixo_research_ai_attempts set started_at=clock_timestamp()-interval '2 minutes' where request_id=$1",[id]);}
assert.equal(await admit(randomUUID(),next(99)),false,"rolling daily attempt cap");
await clean();
for(let i=1;i<=25;i++){const id=randomUUID();assert(await admit(id,next(i),6200));await finish(id);await db.query("update kevixo_research_ai_attempts set started_at=clock_timestamp()-interval '2 minutes' where request_id=$1",[id]);}
assert.equal(await admit(randomUUID(),next(99),5001),false,"rolling daily token cap");
await clean();
for(let i=1;i<=3;i++){const id=randomUUID();assert(await admit(id,next(i)));await finish(id,"invalid");}
assert.equal(await admit(randomUUID(),next(99)),false,"failure circuit opens");
await clean();
a=randomUUID();b=randomUUID();assert(await admit(a,next(1)));assert(await admit(b,next(2)));
assert(await finish(a,"rate_limited",120));assert(await finish(b,"ok"));
assert.equal(await admit(randomUUID(),next(3)),false,"later success must not cancel provider cooldown");
await clean();
a=randomUUID();assert(await admit(a,next(1)));
await db.query("update kevixo_research_ai_attempts set started_at=clock_timestamp()-interval '31 seconds' where request_id=$1",[a]);
assert(await admit(randomUUID(),next(1)),"stale inflight lease releases concurrency but its attempt is still counted");
assert.equal((await db.query("select count(*)::int n from kevixo_research_ai_attempts")).rows[0].n,2);
await db.close();
console.log("PostgreSQL (PGlite) budget: roles, duplicate/expiry, concurrency, per-user, minute/day request+tokens, circuit, cooldown passed. Single engine only; multi-instance load not tested.");
