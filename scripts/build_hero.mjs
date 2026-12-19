import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import opentype from 'opentype.js';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const WIDTH = 900;
const HEIGHT = 500;
const BG = '#0d1117';
const LIME = '#c6ff00';
const WHITE = '#ffffff';
const MUTED = '#8b949e';
const BORDER = '#30363d';

/**
 * Convert text into an SVG <path> d-string and measure its width using opentype.js.
 */
function buildTextPath(font, text, x, y, fontSize, { letterSpacing = 0 } = {}) {
  const scale = fontSize / font.unitsPerEm;
  const glyphs = font.stringToGlyphs(text);
  const pathObj = new opentype.Path();

  let cursorX = x;
  for (let i = 0; i < glyphs.length; i++) {
    const glyph = glyphs[i];
    const glyphPath = glyph.getPath(cursorX, y, fontSize);
    pathObj.extend(glyphPath);

    let advance = (glyph.advanceWidth || 0) * scale;
    if (i < glyphs.length - 1) {
      const kerning = font.getKerningValue(glyph, glyphs[i + 1]) * scale;
      advance += kerning + letterSpacing;
    }
    cursorX += advance;
  }

  return {
    d: pathObj.toPathData(2),
    width: cursorX - x,
  };
}

/**
 * Measure text width without generating path data.
 */
function measureTextWidth(font, text, fontSize, { letterSpacing = 0 } = {}) {
  return buildTextPath(font, text, 0, 0, fontSize, { letterSpacing }).width;
}

/**
 * Create a 4-pointed star SVG path centered at (cx, cy) with outer radius r.
 */
function fourPointStarPath(cx, cy, r) {
  const inner = r * 0.28;
  const pts = [
    [cx, cy - r],
    [cx + inner, cy - inner],
    [cx + r, cy],
    [cx + inner, cy + inner],
    [cx, cy + r],
    [cx - inner, cy + inner],
    [cx - r, cy],
    [cx - inner, cy - inner],
  ];
  return (
    pts
      .map(([px, py], idx) => `${idx === 0 ? 'M' : 'L'}${px.toFixed(2)} ${py.toFixed(2)}`)
      .join(' ') + ' Z'
  );
}

async function resolvePhotoPath() {
  const candidates = [
    path.join(ROOT, 'assets', 'source', 'photo.jpeg'),
    path.join(ROOT, 'assets', 'source', 'photo.jpg'),
  ];
  for (const candidate of candidates) {
    try {
      await fs.access(candidate);
      return candidate;
    } catch {
      // try next
    }
  }
  throw new Error('Source photo not found. Expected assets/source/photo.jpeg or assets/source/photo.jpg');
}

async function processPortrait(photoPath) {
  // .rotate() applies EXIF orientation first, then sharp strips all EXIF/GPS/XMP metadata by default.
  const buffer = await sharp(photoPath)
    .rotate()
    .grayscale()
    .resize({ width: 700, withoutEnlargement: true })
    .jpeg({ quality: 70, mozjpeg: true })
    .toBuffer();

  const meta = await sharp(buffer).metadata();
  if (meta.exif || meta.icc || meta.iptc || meta.xmp) {
    throw new Error('Metadata was not completely stripped from processed portrait.');
  }

  return `data:image/jpeg;base64,${buffer.toString('base64')}`;
}

function buildMarqueeGroup(antonFont, yBase, height) {
  const items = [
    'TYPESCRIPT',
    'JAVASCRIPT',
    'PYTHON',
    'C++',
    'NODE.JS',
    'REACT',
    'HTML',
    'CSS',
  ];
  const fontSize = 20;
  const letterSpacing = 1.2;
  const gap = 16;
  const starRadius = 6.5;
  const textY = yBase + height / 2 + fontSize * 0.36;
  const starY = yBase + height / 2;

  let cursor = 0;
  const parts = [];

  for (const item of items) {
    const { d, width } = buildTextPath(antonFont, item, cursor, textY, fontSize, { letterSpacing });
    parts.push(`<path d="${d}" fill="${BG}"/>`);
    cursor += width + gap;

    const starCx = cursor + starRadius;
    parts.push(`<path d="${fourPointStarPath(starCx, starY, starRadius)}" fill="${BG}"/>`);
    cursor += starRadius * 2 + gap;
  }

  const unitWidth = Number(cursor.toFixed(2));
  const singleCopy = parts.join('\n      ');
  const copiesNeeded = Math.ceil(WIDTH / unitWidth) + 2;

  const copies = [];
  for (let i = 0; i < copiesNeeded; i++) {
    const offsetX = (i * unitWidth).toFixed(2);
    copies.push(`<g transform="translate(${offsetX}, 0)">\n      ${singleCopy}\n    </g>`);
  }

  return `
  <clipPath id="marquee-clip">
    <rect x="0" y="${yBase}" width="${WIDTH}" height="${height}"/>
  </clipPath>
  <rect x="0" y="${yBase}" width="${WIDTH}" height="${height}" fill="${LIME}"/>
  <g clip-path="url(#marquee-clip)">
    <g>
      ${copies.join('\n      ')}
      <animateTransform
        attributeName="transform"
        type="translate"
        from="0 0"
        to="-${unitWidth} 0"
        dur="18s"
        repeatCount="indefinite"
      />
    </g>
  </g>`;
}

async function main() {
  const config = JSON.parse(await fs.readFile(path.join(ROOT, 'config.json'), 'utf8'));
  const antonFont = await opentype.load(path.join(ROOT, 'assets', 'fonts', 'Anton-Regular.ttf'));
  const monoFont = await opentype.load(path.join(ROOT, 'assets', 'fonts', 'JetBrainsMono-Regular.ttf'));

  const photoPath = await resolvePhotoPath();
  const photoDataUri = await processPortrait(photoPath);

  // Top bar
  const topY = 28;
  const topFontSize = 11;
  const topLS = 1.6;
  const handleText = `@${String(config.handle || 'AUM3136').toUpperCase()}`;
  const centerText = '(PORTFOLIO)';
  const locationText = `BASED IN ${String(config.location || 'VADODARA, GUJARAT').toUpperCase()}`;

  const leftTop = buildTextPath(monoFont, handleText, 36, topY, topFontSize, { letterSpacing: topLS });
  const centerWidth = measureTextWidth(monoFont, centerText, topFontSize, { letterSpacing: topLS });
  const centerTop = buildTextPath(monoFont, centerText, (WIDTH - centerWidth) / 2, topY, topFontSize, {
    letterSpacing: topLS,
  });
  const rightWidth = measureTextWidth(monoFont, locationText, topFontSize, { letterSpacing: topLS });
  const rightTop = buildTextPath(monoFont, locationText, WIDTH - 36 - rightWidth, topY, topFontSize, {
    letterSpacing: topLS,
  });

  // HI, I'M + Lime Square
  const hiText = "HI, I'M";
  const hiPath = buildTextPath(monoFont, hiText, 58, 121, 13, { letterSpacing: 2.5 });

  // Huge AUM PANDYA.
  const nameText = String(config.name || 'Aum Pandya').toUpperCase();
  const nameFontSize = 96;
  const nameX = 36;
  const nameY = 216;
  const namePath = buildTextPath(antonFont, nameText, nameX, nameY, nameFontSize, { letterSpacing: 1.5 });
  const dotPath = buildTextPath(antonFont, '.', nameX + namePath.width + 2, nameY, nameFontSize);

  // Outlined CREATIVE / DEVELOPER
  const subFontSize = 74;
  const creativePath = buildTextPath(antonFont, 'CREATIVE', 36, 296, subFontSize, { letterSpacing: 2 });
  const developerPath = buildTextPath(antonFont, 'DEVELOPER', 36, 372, subFontSize, { letterSpacing: 2 });

  // Bottom-left (SCROLL) + vector down arrow
  const scrollText = '(SCROLL)';
  const scrollPath = buildTextPath(monoFont, scrollText, 36, 434, 11, { letterSpacing: 1.5 });
  const arrowX = 36 + scrollPath.width + 8;
  const arrowPath = `M${arrowX.toFixed(1)} 425 L${arrowX.toFixed(1)} 434 M${(arrowX - 3.5).toFixed(1)} 430.5 L${arrowX.toFixed(1)} 434 L${(arrowX + 3.5).toFixed(1)} 430.5`;

  // Marquee
  const marqueeY = 460;
  const marqueeH = 40;
  const marqueeSvg = buildMarqueeGroup(antonFont, marqueeY, marqueeH);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH}" height="${HEIGHT}" role="img" aria-label="Aum Pandya — Creative Developer">
  <title>Aum Pandya — Creative Developer</title>
  <defs>
    <linearGradient id="photo-fade-x" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${BG}" stop-opacity="1"/>
      <stop offset="22%" stop-color="${BG}" stop-opacity="0.88"/>
      <stop offset="62%" stop-color="${BG}" stop-opacity="0.15"/>
      <stop offset="100%" stop-color="${BG}" stop-opacity="0.1"/>
    </linearGradient>
    <linearGradient id="photo-fade-y" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${BG}" stop-opacity="0.4"/>
      <stop offset="18%" stop-color="${BG}" stop-opacity="0"/>
      <stop offset="82%" stop-color="${BG}" stop-opacity="0"/>
      <stop offset="100%" stop-color="${BG}" stop-opacity="0.65"/>
    </linearGradient>
    <clipPath id="portrait-clip">
      <rect x="400" y="46" width="500" height="414"/>
    </clipPath>
  </defs>

  <!-- Background -->
  <rect width="${WIDTH}" height="${HEIGHT}" fill="${BG}"/>

  <!-- Right-side grayscale portrait with left-edge fade -->
  <g clip-path="url(#portrait-clip)">
    <image href="${photoDataUri}" x="400" y="46" width="500" height="414" preserveAspectRatio="xMidYMid slice"/>
    <rect x="400" y="46" width="500" height="414" fill="url(#photo-fade-x)"/>
    <rect x="400" y="46" width="500" height="414" fill="url(#photo-fade-y)"/>
  </g>

  <!-- Top bar -->
  <path d="${leftTop.d}" fill="${WHITE}"/>
  <path d="${centerTop.d}" fill="${MUTED}"/>
  <path d="${rightTop.d}" fill="${MUTED}"/>
  <line x1="0" y1="46" x2="${WIDTH}" y2="46" stroke="${BORDER}" stroke-width="1"/>

  <!-- Hero typography -->
  <rect x="36" y="109" width="12" height="12" fill="${LIME}"/>
  <path d="${hiPath.d}" fill="${LIME}"/>

  <path d="${namePath.d}" fill="${WHITE}"/>
  <path d="${dotPath.d}" fill="${LIME}"/>

  <path d="${creativePath.d}" fill="none" stroke="${WHITE}" stroke-width="1.6" stroke-linejoin="round"/>
  <path d="${developerPath.d}" fill="none" stroke="${WHITE}" stroke-width="1.6" stroke-linejoin="round"/>

  <!-- Scroll indicator -->
  <path d="${scrollPath.d}" fill="${MUTED}"/>
  <path d="${arrowPath}" fill="none" stroke="${LIME}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>

  <!-- Bottom marquee -->
  ${marqueeSvg}
</svg>
`;

  const outPath = path.join(ROOT, 'assets', 'hero.svg');
  await fs.writeFile(outPath, svg, 'utf8');

  const stats = await fs.stat(outPath);
  const kb = (stats.size / 1024).toFixed(1);
  console.log(`Generated ${outPath} (${kb} KB)`);
  if (stats.size > 400 * 1024) {
    console.warn(`WARNING: hero.svg (${kb} KB) exceeds 400 KB target!`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
