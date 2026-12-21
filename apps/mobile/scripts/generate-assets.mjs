import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const resRoot = path.resolve('apps/mobile/android/app/src/main/res');
const logoSvg = fs.readFileSync(path.resolve('apps/web/public/logo-mark.svg'));

const splashSvg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1920">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1080" y2="1920" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#198A00"/>
      <stop offset="60%" stop-color="#0F6B00"/>
      <stop offset="100%" stop-color="#EF7D00"/>
    </linearGradient>
    <linearGradient id="copper" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FFB020"/>
      <stop offset="100%" stop-color="#EF7D00"/>
    </linearGradient>
    <linearGradient id="red" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#F03224"/>
      <stop offset="70%" stop-color="#DE2010"/>
      <stop offset="100%" stop-color="#EF7D00"/>
    </linearGradient>
  </defs>
  <rect width="1080" height="1920" fill="url(#bg)"/>
  <g transform="translate(390, 700) scale(4.7)">
    <rect x="2" y="2" width="60" height="60" rx="16" fill="#0B3D00" fill-opacity="0.45" stroke="#FFFFFF" stroke-opacity="0.28" stroke-width="1.5"/>
    <rect x="17" y="13" width="10" height="38" rx="4" fill="url(#red)"/>
    <path d="M23 13H37C44.5 13 49 17.5 49 24.5C49 31.5 44.5 36 37 36H23V28H36.5C39.2 28 41 26.6 41 24.5C41 22.4 39.2 21 36.5 21H23V13Z" fill="url(#copper)"/>
    <circle cx="44.5" cy="45.5" r="5" fill="#111111" stroke="#FFB020" stroke-width="2.2"/>
  </g>
  <text x="540" y="1095" text-anchor="middle" font-family="sans-serif" font-size="86" font-weight="800" fill="#FFFFFF" letter-spacing="-2">Pot<tspan fill="#FFB020">ai</tspan></text>
  <text x="540" y="1160" text-anchor="middle" font-family="sans-serif" font-size="30" font-weight="600" fill="#FFFFFF" fill-opacity="0.9">Zambia's Verified Marketplace, Property &amp; Services</text>
</svg>`);

async function main() {
  const iconBuckets = [
    ['mipmap-mdpi', 48, 108],
    ['mipmap-hdpi', 72, 162],
    ['mipmap-xhdpi', 96, 216],
    ['mipmap-xxhdpi', 144, 324],
    ['mipmap-xxxhdpi', 192, 432],
  ];

  for (const [dir, size, fgSize] of iconBuckets) {
    const outDir = path.join(resRoot, dir);
    fs.mkdirSync(outDir, { recursive: true });
    await sharp(logoSvg).resize(size, size).png().toFile(path.join(outDir, 'ic_launcher.png'));
    await sharp(logoSvg).resize(size, size).png().toFile(path.join(outDir, 'ic_launcher_round.png'));

    const pad = Math.round(fgSize * 0.18);
    const inner = fgSize - pad * 2;
    const innerPng = await sharp(logoSvg).resize(inner, inner).png().toBuffer();
    await sharp({
      create: { width: fgSize, height: fgSize, channels: 4, background: { r: 25, g: 138, b: 0, alpha: 0 } },
    })
      .composite([{ input: innerPng, top: pad, left: pad }])
      .png()
      .toFile(path.join(outDir, 'ic_launcher_foreground.png'));
  }

  let splashCount = 0;
  for (const name of fs.readdirSync(resRoot)) {
    const full = path.join(resRoot, name, 'splash.png');
    if (fs.existsSync(full)) {
      const isLand = name.includes('land');
      const w = isLand ? 1280 : 720;
      const h = isLand ? 720 : 1280;
      await sharp(splashSvg).resize(w, h, { fit: 'cover' }).png().toFile(full);
      splashCount++;
    }
  }

  console.log(`Generated Potai Android icons (5 densities) and ${splashCount} splash screens.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
