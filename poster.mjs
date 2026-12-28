// 海报 v3：t=8.6 刀横躺，但相机拉到能看见整刀（刀长 8 世界单位）
import { connect } from "./cdp.mjs";
import { writeFileSync } from "node:fs";
const ROOT = new URL(".", import.meta.url).pathname;
const cdp = await connect(9334);
await cdp.send("Page.enable"); await cdp.send("Runtime.enable");
await cdp.send("Emulation.setDeviceMetricsOverride", { width:1920, height:1080, deviceScaleFactor:1, mobile:false });
await cdp.send("Page.navigate", { url: "file://"+ROOT+"index.html" });
for (let i=0;i<150;i++){ if (await cdp.evaluate("!!window.__ready").catch(()=>false)) break; await new Promise(r=>setTimeout(r,150)); }
const shot = await cdp.evaluate(`(() => {
  window.renderFrame(8.6);
  const s = window.__scene, cam = window.__camera, p = window.__post, r = window.__renderer;
  // 刀横躺 y=-57，在 x∈[-4,4]，z=0。要全刀 + 斜 32° 对角的构图
  cam.position.set(-1.0, -52.6, -14.0);
  cam.lookAt(0.2, -56.7, 0);
  cam.up.set(0,1,0);
  cam.fov = 52;
  cam.lookAt(0.2, -56.7, 0);
  cam.rotateZ(-0.38);            // 33° Dutch
  cam.updateProjectionMatrix();
  const u = p.mFinal.uniforms;
  u.uDOF.value = 0; u.uMotion.value = 0; u.uFlash.value = 0; u.uChroma.value = 0.3;
  r.setRenderTarget(p.sceneRT); r.clear(); r.render(s, cam); r.setRenderTarget(null); p.render();
  return document.getElementById('gl').toDataURL('image/jpeg', 0.95).split(',')[1];
})()`);
writeFileSync(ROOT+"shots/poster_v3.jpg", Buffer.from(shot,'base64'));
console.log('saved');
cdp.close();
