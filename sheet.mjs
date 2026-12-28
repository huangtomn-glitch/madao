// 生成缩略图拼图，便于整体巡检
import { connect } from "./cdp.mjs";
import { writeFileSync, mkdirSync } from "node:fs";
const ROOT = new URL(".", import.meta.url).pathname;
const cdp = await connect(9334);
await cdp.send("Page.enable"); await cdp.send("Runtime.enable");
await cdp.send("Page.navigate", { url: "file://"+ROOT+"index.html" });
for (let i=0;i<150;i++){ if (await cdp.evaluate("!!window.__ready").catch(()=>false)) break; await new Promise(r=>setTimeout(r,150)); }
const times = process.argv.slice(2).map(Number);
mkdirSync(ROOT+"sheet", { recursive: true });
for (const t of times){
  await cdp.evaluate(`window.renderFrame(${t})`);
  const url = await cdp.evaluate(`document.getElementById('gl').toDataURL('image/jpeg',0.85)`);
  writeFileSync(`${ROOT}sheet/f_${String(t).replace('.','_')}.jpg`, Buffer.from(url.split(',')[1],'base64'));
}
console.log("done", times.length);
cdp.close();
