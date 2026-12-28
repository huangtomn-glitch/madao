// 用 CDP 把页面渲染到指定时间并截图：node shot.mjs 0 3 6 9 ...
import { connect } from "./cdp.mjs";
import { writeFileSync, mkdirSync } from "node:fs";
const ROOT = new URL(".", import.meta.url).pathname;
const PORT = Number(process.env.CDP_PORT || 9334);
const cdp = await connect(PORT);
await cdp.send("Page.enable"); await cdp.send("Runtime.enable");
await cdp.send("Emulation.setDeviceMetricsOverride", { width:1920, height:1080, deviceScaleFactor:1, mobile:false });
const errs = [];
cdp.on((m)=>{ if (m.method==="Runtime.exceptionThrown") errs.push(JSON.stringify(m.params).slice(0,500)); if (m.method==="Runtime.consoleAPICalled" && m.params.type==="error") errs.push(JSON.stringify(m.params.args).slice(0,500)); });
await cdp.send("Page.navigate", { url: "file://"+ROOT+"index.html" });
for (let i=0;i<150;i++){ const ok = await cdp.evaluate("document.readyState==='complete' && (!!window.__ready || !!window.__errs)").catch(()=>false); if (ok) break; await new Promise(r=>setTimeout(r,150)); }
const err = await cdp.evaluate("window.__errs ? JSON.stringify(window.__errs) : 'none'");
console.log("boot:", err.slice(0,1200));
if (String(err).includes('"')) { }
const times = process.argv.slice(2).map(Number);
mkdirSync(ROOT+"shots", { recursive:true });
for (const t of times){
  const r = await cdp.evaluate(`window.renderFrame(${t}); 'ok'`).catch(e=>String(e));
  if (r !== 'ok') console.log('render err at', t, r.slice(0,600));
  // 用 canvas 2D 提取（CDP 截图会带上 HUD/暗角 overlay）
  const dataUrl = await cdp.evaluate(`(()=>{ const c=document.getElementById("gl"); return c.toDataURL("image/jpeg",0.9); })()`);
  const b64 = String(dataUrl).split(",")[1];
  writeFileSync(`${ROOT}shots/t${String(t).padStart(5,'0')}.jpg`, Buffer.from(b64, "base64"));
  console.log("shot", t);
}
if (errs.length) console.log("ERRORS:", errs.slice(0,10).join("\n").slice(0,2000));
cdp.close();
