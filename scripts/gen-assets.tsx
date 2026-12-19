// ファビコン・アプリアイコン・OGP 画像を生成する
// 実行: npm run gen:assets  （ローカルの Google Chrome とネット接続（Google Fonts）が必要）
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import puppeteer from "puppeteer-core";
import { renderToStaticMarkup } from "react-dom/server";
import { CardBack, CardDefs, CardFront, Pig } from "../src/components/art";

const ROOT = join(import.meta.dirname, "..");
const APP = join(ROOT, "src/app");
const PUBLIC = join(ROOT, "public");
const CHROME = process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

// ---------------------------------------------------------------
// アイコン用のぶた（小さいサイズでもつぶれないよう線を太めに簡略化）
// ---------------------------------------------------------------
const ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <defs>
    <radialGradient id="h" cx="45%" cy="35%" r="70%">
      <stop offset="0" stop-color="#ffd3e0"/><stop offset="0.7" stop-color="#ffa3bf"/><stop offset="1" stop-color="#f58aae"/>
    </radialGradient>
  </defs>
  <path d="M11 24 L6 4 Q21 6 27 16 Z" fill="#f58aae" stroke="#b83d6c" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M53 24 L58 4 Q43 6 37 16 Z" fill="#f58aae" stroke="#b83d6c" stroke-width="2.5" stroke-linejoin="round"/>
  <ellipse cx="32" cy="37" rx="28" ry="24.5" fill="url(#h)" stroke="#b83d6c" stroke-width="2.5"/>
  <ellipse cx="21.5" cy="31" rx="3.4" ry="4.3" fill="#3a1e2a"/>
  <ellipse cx="42.5" cy="31" rx="3.4" ry="4.3" fill="#3a1e2a"/>
  <ellipse cx="32" cy="44.5" rx="12.5" ry="8.8" fill="#f0779d" stroke="#b83d6c" stroke-width="2.2"/>
  <ellipse cx="27.3" cy="44.5" rx="2.5" ry="3.6" fill="#93294f"/>
  <ellipse cx="36.7" cy="44.5" rx="2.5" ry="3.6" fill="#93294f"/>
</svg>`;

const FONTS = `<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Dela+Gothic+One&family=M+PLUS+Rounded+1c:wght@800;900&display=block" rel="stylesheet">`;

const BASE_CSS = `
  :root { --font-display: "Dela Gothic One"; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { background: transparent; }
  body { font-family: "M PLUS Rounded 1c", sans-serif; }
  .card-svg { width: 100%; height: 100%; display: block; }
`;

function page(body: string, css = "") {
  return `<!doctype html><html><head><meta charset="utf-8">${FONTS}<style>${BASE_CSS}${css}</style></head><body>${body}</body></html>`;
}

/** 透明背景のぶたアイコン */
function iconHtml(size: number) {
  return page(`<div style="width:${size}px;height:${size}px">${ICON_SVG.replace("<svg ", `<svg width="${size}" height="${size}" `)}</div>`);
}

/** ホーム画面用：背景つき（iOS は角を丸めるので全面を塗る） */
function appIconHtml(size: number, maskable = false) {
  const inner = maskable ? 0.58 : 0.72;
  return page(
    `<div class="bg" style="width:${size}px;height:${size}px">
       <div class="ring"></div>
       ${ICON_SVG.replace("<svg ", `<svg class="pig" width="${size * inner}" height="${size * inner}" `)}
     </div>`,
    `.bg { position: relative; display: grid; place-items: center; overflow: hidden;
        background: radial-gradient(circle at 50% 38%, #3a1d44 0%, #1d0e24 70%, #13091a 100%); }
     .ring { position: absolute; inset: ${maskable ? 18 : 9}%; border-radius: 50%;
        background: radial-gradient(circle at 50% 45%, #1f8a5c 0%, #136b48 65%, #0b3f2b 100%);
        box-shadow: 0 0 0 ${size * 0.025}px #8a4a25, inset 0 0 0 ${size * 0.008}px rgba(255,214,120,.6); }
     .pig { position: relative; margin-top: ${size * 0.03}px; filter: drop-shadow(0 ${size * 0.02}px ${size * 0.03}px rgba(0,0,0,.45)); }`,
  );
}

/** OGP 画像 1200x630 */
function ogHtml() {
  const card = (el: React.ReactElement, style: string) => `<div class="card" style="${style}">${renderToStaticMarkup(el)}</div>`;
  const backs = Array.from({ length: 16 }, (_, i) => {
    // 右側のテーブルにうずまき状に並ぶ裏向きカード
    const t = 0.55 + i * 0.36;
    const r = 250 - i * 7.5;
    const x = 905 + r * Math.cos(t);
    const y = 330 + r * Math.sin(t);
    const rot = (t * 180) / Math.PI + 90;
    return card(<CardBack />, `left:${x}px;top:${y}px;width:62px;transform:translate(-50%,-50%) rotate(${rot}deg)`);
  }).join("");
  const faces = [
    card(<CardFront suit="C" rank={7} />, "left:850px;top:318px;width:132px;transform:translate(-50%,-50%) rotate(-16deg)"),
    card(<CardFront suit="D" rank={12} />, "left:925px;top:300px;width:132px;transform:translate(-50%,-50%) rotate(6deg)"),
    card(<CardFront suit="H" rank={1} />, "left:990px;top:340px;width:140px;transform:translate(-50%,-50%) rotate(22deg)"),
  ].join("");
  const title = ["ぶ", "た", "の", "し", "っ", "ぽ"].map((c, i) => `<span class="${i === 2 ? "alt" : ""}">${c}</span>`).join("");
  return page(
    `<div class="og">
      ${renderToStaticMarkup(<CardDefs />)}
      <div class="glow"></div>
      <div class="table"><div class="felt"></div></div>
      ${backs}
      ${faces}
      <div class="buhi">ブヒッ！</div>
      <div class="left">
        <div class="pig">${renderToStaticMarkup(<Pig size={190} />)}</div>
        <h1 class="logo">${title}</h1>
        <p class="tag">めくって、そろえて、<b>ブヒッ！</b></p>
        <p class="sub">友だちとオンラインで遊べるトランプゲーム</p>
        <div class="chips"><span>2〜6人</span><span>登録不要</span><span>無料</span><span>CPU対戦も</span></div>
      </div>
    </div>`,
    `.og { position: relative; width: 1200px; height: 630px; overflow: hidden; color: #fff6ea;
        background: radial-gradient(900px 600px at 10% -10%, rgba(255,92,147,.35), transparent 60%),
                    radial-gradient(ellipse at 40% 0%, #3a1d44 0%, #13091a 75%); }
     .glow { position: absolute; right: -120px; top: -160px; width: 700px; height: 700px; border-radius: 50%;
        background: radial-gradient(circle, rgba(62,224,161,.18), transparent 65%); }
     .table { position: absolute; left: 905px; top: 330px; width: 640px; height: 640px; transform: translate(-50%,-50%);
        border-radius: 50%; background: radial-gradient(circle at 50% 30%, #b86b3c, #8a4a25 45%, #5b2c13);
        box-shadow: 0 30px 80px rgba(0,0,0,.6); }
     .felt { position: absolute; inset: 16px; border-radius: 50%;
        background: radial-gradient(circle at 50% 42%, rgba(255,255,255,.14), transparent 55%),
                    radial-gradient(circle, #17784f 0%, #116241 60%, #0b3f2b 100%);
        box-shadow: inset 0 0 0 3px rgba(255,214,120,.55), inset 0 16px 40px rgba(0,0,0,.45); }
     .card { position: absolute; aspect-ratio: 5/7; filter: drop-shadow(0 6px 10px rgba(0,0,0,.45)); }
     .buhi { position: absolute; left: 935px; top: 455px; transform: translate(-50%,-50%) rotate(-8deg);
        font-family: "Dela Gothic One"; font-size: 64px; color: #fff; white-space: nowrap;
        -webkit-text-stroke: 10px #9f1450; paint-order: stroke fill; text-shadow: 0 7px 0 #5e0b31, 0 12px 24px rgba(0,0,0,.5); }
     .left { position: absolute; left: 70px; top: 0; bottom: 0; width: 560px; display: flex; flex-direction: column; justify-content: center; }
     .pig { margin-left: 6px; filter: drop-shadow(0 10px 18px rgba(0,0,0,.45)); }
     .pig svg { overflow: visible; }
     .logo { margin-top: 6px; font-family: "Dela Gothic One"; font-size: 96px; line-height: 1; font-weight: 400; white-space: nowrap; letter-spacing: .01em; }
     .logo span { display: inline-block; color: #ff9bbd; -webkit-text-stroke: .07em #9f1450; paint-order: stroke fill;
        text-shadow: 0 .06em 0 #9f1450, 0 .12em 0 #5e0b31, 0 .2em .4em rgba(0,0,0,.45); }
     .logo span.alt { color: #fff; }
     .logo span:nth-child(odd) { transform: translateY(-4px) rotate(-3deg); }
     .logo span:nth-child(even) { transform: translateY(3px) rotate(3deg); }
     .tag { margin-top: 30px; font-size: 38px; font-weight: 900; }
     .tag b { color: #ff9bbd; }
     .sub { margin-top: 6px; font-size: 24px; font-weight: 800; opacity: .75; }
     .chips { margin-top: 26px; display: flex; gap: 12px; }
     .chips span { padding: 8px 18px; border-radius: 999px; font-size: 22px; font-weight: 900;
        background: rgba(255,255,255,.1); box-shadow: inset 0 0 0 2px rgba(255,255,255,.2); }
     .chips span:first-child { background: #ffcf4a; color: #4d2e00; box-shadow: 0 4px 0 #b77d00; }`,
  );
}

/** PNG を詰めて .ico を作る（PNG 埋め込み形式。Vista 以降のブラウザ/OS で表示可） */
function toIco(pngs: { size: number; data: Buffer }[]): Buffer {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngs.length, 4);
  const dir = Buffer.alloc(16 * pngs.length);
  let offset = 6 + dir.length;
  pngs.forEach((p, i) => {
    const o = i * 16;
    dir.writeUInt8(p.size >= 256 ? 0 : p.size, o);
    dir.writeUInt8(p.size >= 256 ? 0 : p.size, o + 1);
    dir.writeUInt8(0, o + 2);
    dir.writeUInt8(0, o + 3);
    dir.writeUInt16LE(1, o + 4);
    dir.writeUInt16LE(32, o + 6);
    dir.writeUInt32LE(p.data.length, o + 8);
    dir.writeUInt32LE(offset, o + 12);
    offset += p.data.length;
  });
  return Buffer.concat([header, dir, ...pngs.map((p) => p.data)]);
}

async function main() {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
  const shot = async (html: string, w: number, h: number, transparent: boolean): Promise<Buffer> => {
    const page = await browser.newPage();
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    await page.setContent(html, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    const buf = Buffer.from(await page.screenshot({ type: "png", omitBackground: transparent, clip: { x: 0, y: 0, width: w, height: h } }));
    await page.close();
    return buf;
  };

  // ブラウザのタブ用
  writeFileSync(join(APP, "icon.svg"), ICON_SVG + "\n");
  const icoPngs = [];
  for (const size of [16, 32, 48]) icoPngs.push({ size, data: await shot(iconHtml(size), size, size, true) });
  writeFileSync(join(APP, "favicon.ico"), toIco(icoPngs));

  // iPhone のホーム画面
  writeFileSync(join(APP, "apple-icon.png"), await shot(appIconHtml(180), 180, 180, false));

  // Android / PWA（manifest から参照）
  writeFileSync(join(PUBLIC, "icon-192.png"), await shot(appIconHtml(192), 192, 192, false));
  writeFileSync(join(PUBLIC, "icon-512.png"), await shot(appIconHtml(512), 512, 512, false));
  writeFileSync(join(PUBLIC, "icon-maskable-512.png"), await shot(appIconHtml(512, true), 512, 512, false));

  // SNS / LINE で共有したときの画像
  const og = await shot(ogHtml(), 1200, 630, false);
  writeFileSync(join(APP, "opengraph-image.png"), og);
  writeFileSync(join(APP, "twitter-image.png"), og);
  const alt = "ぶたのしっぽ オンライン — めくって、そろえて、ブヒッ！ 友だちとオンラインで遊べるトランプゲーム";
  writeFileSync(join(APP, "opengraph-image.alt.txt"), alt);
  writeFileSync(join(APP, "twitter-image.alt.txt"), alt);

  await browser.close();
  console.log("generated: favicon.ico, icon.svg, apple-icon.png, opengraph-image.png, twitter-image.png, public/icon-*.png");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
