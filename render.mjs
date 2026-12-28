// 逐帧渲染 + ffmpeg 合成：node render.mjs video [fps]
import { connect } from "./cdp.mjs";
import { writeFileSync, mkdirSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";

const ROOT = new URL(".", import.meta.url).pathname;
const FPS = Number(process.argv[3] || 30);
const DURATION = 32.0;
const TOTAL = Math.round(DURATION * FPS);
const OUT = ROOT + "out";
mkdirSync(OUT, { recursive: true });
mkdirSync(OUT + "/frames", { recursive: true });

const cdp = await connect(Number(process.env.CDP_PORT || 9334));
await cdp.send("Page.enable"); await cdp.send("Runtime.enable");
await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
await cdp.send("Page.navigate", { url: "file://" + ROOT + "index.html" });
for (let i = 0; i < 200; i++) {
  if (await cdp.evaluate("!!window.__ready").catch(() => false)) break;
  await new Promise(r => setTimeout(r, 150));
}
const err = await cdp.evaluate("window.__errs ? JSON.stringify(window.__errs) : 'none'");
console.log("boot:", err.slice(0, 200));

const t0 = Date.now();
for (let i = 0; i < TOTAL; i++) {
  const t = i / FPS;
  const b64 = await cdp.evaluate(`(() => {
    window.renderFrame(${t.toFixed(4)});
    return document.getElementById('gl').toDataURL('image/jpeg', 0.94).split(',')[1];
  })()`);
  writeFileSync(`${OUT}/frames/f_${String(i).padStart(5, '0')}.jpg`, Buffer.from(b64, 'base64'));
  if (i % 60 === 0) console.log(`frame ${i}/${TOTAL} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
}
console.log('rendered', TOTAL, 'frames in', ((Date.now() - t0) / 1000).toFixed(1), 's');
cdp.close();

// 合成视频
const ff = "ffmpeg";
const args = [
  "-y", "-framerate", String(FPS), "-i", `${OUT}/frames/f_%05d.jpg`,
  "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-preset", "medium",
  "-movflags", "+faststart", `${OUT}/madao_silent.mp4`,
];
console.log('ffmpeg...');
execFileSync(ff, args, { stdio: 'inherit' });
console.log('done', `${OUT}/madao_silent.mp4`);
