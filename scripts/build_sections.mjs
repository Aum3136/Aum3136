import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import opentype from 'opentype.js';
import { buildTextPath, measureTextWidth, sanitizeText, wrapText } from './lib/svg_text.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const BG = '#0d1117';
const CARD_BG = '#161b22';
const BORDER = '#30363d';
const LIME = '#c6ff00';
const WHITE = '#ffffff';
const TEXT_LIGHT = '#c9d1d9';
const MUTED = '#8b949e';

const LANG_COLORS = {
  TypeScript: '#3178c6',
  JavaScript: '#f1e05a',
  Python: '#3572a5',
  'C++': '#f34b7d',
  Java: '#b07219',
  HTML: '#e34c26',
  CSS: '#563d7c',
  Shell: '#89e051',
  Go: '#00add8',
  Rust: '#dea584',
};

async function loadFonts() {
  const [antonFont, monoFont] = await Promise.all([
    opentype.load(path.join(ROOT, 'assets', 'fonts', 'Anton-Regular.ttf')),
    opentype.load(path.join(ROOT, 'assets', 'fonts', 'JetBrainsMono-Regular.ttf')),
  ]);
  return { antonFont, monoFont };
}

function renderSectionHeader(antonFont, title, outFile) {
  const width = 900;
  const height = 90;
  const textPath = buildTextPath(antonFont, title.toUpperCase(), 0, 60, 54, { letterSpacing: 1.5 });

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${sanitizeText(title)}">
  <title>${sanitizeText(title)}</title>
  <rect width="${width}" height="${height}" fill="${BG}"/>
  <path d="${textPath.d}" fill="${WHITE}"/>
  <line x1="0" y1="82" x2="${width}" y2="82" stroke="${BORDER}" stroke-width="1"/>
  <rect x="0" y="80" width="120" height="4" fill="${LIME}"/>
</svg>
`;
}

function buildAboutSvg(antonFont, monoFont, config) {
  const width = 900;
  const height = 420;
  const termHeight = 348;

  const lines = [
    { prefix: '$ ', text: 'whoami', prefixColor: LIME, textColor: WHITE },
    {
      prefix: '',
      text: `${config.name || 'Aum Pandya'} | B.Tech IT @ CSPIT, CHARUSAT | Vadodara, India`,
      prefixColor: LIME,
      textColor: TEXT_LIGHT,
    },
    { prefix: '$ ', text: 'cat focus.txt', prefixColor: LIME, textColor: WHITE },
    {
      prefix: '> ',
      text: 'backend-heavy full-stack products (Node.js, Python, TypeScript)',
      prefixColor: LIME,
      textColor: TEXT_LIGHT,
    },
    {
      prefix: '> ',
      text: 'grinding DSA in C++ for product-company placements',
      prefixColor: LIME,
      textColor: TEXT_LIGHT,
    },
    {
      prefix: '> ',
      text: 'building: KnowBot, NutriScann, Sahyog, Slipstream Gateway',
      prefixColor: LIME,
      textColor: TEXT_LIGHT,
    },
    { prefix: '$ ', text: 'ls internships/', prefixColor: LIME, textColor: WHITE },
    {
      prefix: '',
      text: 'synent-technologies/  web-brains-technologies/',
      prefixColor: LIME,
      textColor: MUTED,
    },
  ];

  const titleText = 'aum@vadodara:~';
  const titleFontSize = 12;
  const titleWidth = measureTextWidth(monoFont, titleText, titleFontSize, { letterSpacing: 0.5 });
  const titlePath = buildTextPath(monoFont, titleText, (width - titleWidth) / 2, 24, titleFontSize, {
    letterSpacing: 0.5,
  });

  const lineFontSize = 14;
  const startX = 28;
  const startY = 74;
  const lineStep = 33;
  const totalDur = 14;

  const clipDefs = [];
  const lineElements = [];
  let lastLineEndX = startX;
  let lastLineY = startY;

  lines.forEach((line, idx) => {
    const y = startY + idx * lineStep;
    let cursorX = startX;
    const paths = [];

    if (line.prefix) {
      const p = buildTextPath(monoFont, line.prefix, cursorX, y, lineFontSize, { precision: 0 });
      paths.push(`<path d="${p.d}" fill="${line.prefixColor}"/>`);
      cursorX += p.width;
    }

    const t = buildTextPath(monoFont, line.text, cursorX, y, lineFontSize, { precision: 0 });
    paths.push(`<path d="${t.d}" fill="${line.textColor}"/>`);
    const totalW = Math.ceil(cursorX - startX + t.width + 6);

    if (idx === lines.length - 1) {
      lastLineEndX = cursorX + t.width + 8;
      lastLineY = y - 13;
    }

    const tStart = (idx * 0.9) / totalDur;
    const tEnd = ((idx + 1) * 0.9) / totalDur;
    const k1 = tStart.toFixed(4);
    const k2 = tEnd.toFixed(4);

    clipDefs.push(`
    <clipPath id="term-line-${idx}">
      <rect x="${startX - 2}" y="${y - 16}" width="${totalW}" height="24">
        <animate
          attributeName="width"
          dur="${totalDur}s"
          repeatCount="indefinite"
          keyTimes="0; ${k1}; ${k2}; 0.95; 1"
          values="0; 0; ${totalW}; ${totalW}; 0"
        />
      </rect>
    </clipPath>`);

    lineElements.push(`  <g clip-path="url(#term-line-${idx})">\n    ${paths.join('\n    ')}\n  </g>`);
  });

  // Lime pill chips below the terminal
  const chips = ['BACKEND-HEAVY', 'DSA IN C++', 'SHIPS FAST'];
  const chipY = 372;
  const chipH = 34;
  const chipFontSize = 13;
  const chipPadX = 18;
  const chipGap = 14;

  let chipX = 0;
  const chipElements = chips.map((label) => {
    const wText = measureTextWidth(monoFont, label, chipFontSize, { letterSpacing: 1.2 });
    const pillW = Math.ceil(wText + chipPadX * 2);
    const textPath = buildTextPath(monoFont, label, chipX + chipPadX, chipY + 21.5, chipFontSize, {
      letterSpacing: 1.2,
    });
    const el = `  <rect x="${chipX}" y="${chipY}" width="${pillW}" height="${chipH}" rx="17" fill="${LIME}"/>\n  <path d="${textPath.d}" fill="${BG}"/>`;
    chipX += pillW + chipGap;
    return el;
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Terminal card: about Aum Pandya">
  <title>Terminal card: about Aum Pandya</title>
  <defs>${clipDefs.join('')}
  </defs>

  <rect width="${width}" height="${height}" fill="${BG}"/>

  <!-- Terminal window -->
  <rect x="0.5" y="0.5" width="${width - 1}" height="${termHeight}" rx="10" fill="${CARD_BG}" stroke="${BORDER}" stroke-width="1"/>
  <line x1="1" y1="38" x2="${width - 1}" y2="38" stroke="${BORDER}" stroke-width="1"/>

  <!-- Window controls -->
  <circle cx="22" cy="19" r="6" fill="#ff5f56"/>
  <circle cx="42" cy="19" r="6" fill="#ffbd2e"/>
  <circle cx="62" cy="19" r="6" fill="#27c93f"/>
  <path d="${titlePath.d}" fill="${MUTED}"/>

  <!-- Animated terminal lines -->
${lineElements.join('\n')}

  <!-- Blinking lime cursor -->
  <rect x="${lastLineEndX.toFixed(1)}" y="${lastLineY.toFixed(1)}" width="9" height="16" fill="${LIME}">
    <animate attributeName="opacity" values="1;1;0;0;1" dur="1s" repeatCount="indefinite"/>
  </rect>

  <!-- Pill chips -->
${chipElements.join('\n')}
</svg>
`;
}

function starPath(cx, cy, outerR = 6.5, innerR = 2.8) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const angle = (-Math.PI / 2) + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? outerR : innerR;
    pts.push([cx + Math.cos(angle) * r, cy + Math.sin(angle) * r]);
  }
  return (
    pts.map(([px, py], i) => `${i === 0 ? 'M' : 'L'}${px.toFixed(2)} ${py.toFixed(2)}`).join(' ') +
    ' Z'
  );
}

export function renderWorkCard(antonFont, monoFont, project, index) {
  const width = 440;
  const height = 210;
  const numStr = String(index + 1).padStart(2, '0');
  const title = sanitizeText(project.title || project.repo, 40);
  const desc = sanitizeText(project.description || '', 160);
  const lang = sanitizeText(project.liveLanguage || '', 30) || '—';
  const stars =
    typeof project.liveStars === 'number' && Number.isFinite(project.liveStars)
      ? String(project.liveStars)
      : '—';

  // Huge outlined index top-right
  const numFontSize = 96;
  const numW = measureTextWidth(antonFont, numStr, numFontSize);
  const numPath = buildTextPath(antonFont, numStr, width - 22 - numW, 96, numFontSize);

  // Project title
  const titlePath = buildTextPath(antonFont, title, 24, 64, 34, { letterSpacing: 0.6 });

  // Description wrapped to max 2 lines
  const descLines = wrapText(monoFont, desc, 13, 300, 2);
  const descPaths = descLines.map((line, i) => {
    const p = buildTextPath(monoFont, line, 24, 102 + i * 20, 13);
    return `  <path d="${p.d}" fill="${MUTED}"/>`;
  });

  // Bottom row: language dot + label, star icon + count, lime arrow bottom-right
  const bottomY = 178;
  const langColor = LANG_COLORS[lang] || MUTED;
  const langPath = buildTextPath(monoFont, lang, 38, bottomY, 12);
  const starIconX = 38 + langPath.width + 22;
  const starCountPath = buildTextPath(monoFont, stars, starIconX + 12, bottomY, 12);

  // Vector ↗ arrow at bottom-right
  const arrowPath = 'M402 180 L416 166 M405 166 L416 166 L416 177';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${title}: ${desc}">
  <title>${title}: ${desc}</title>
  <defs>
    <clipPath id="card-clip">
      <rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="8"/>
    </clipPath>
  </defs>

  <g clip-path="url(#card-clip)">
    <rect width="${width}" height="${height}" fill="${CARD_BG}"/>
    <rect x="0" y="0" width="${width}" height="4" fill="${LIME}"/>

    <!-- Subtle SMIL scan line -->
    <rect x="0" y="4" width="${width}" height="2" fill="${LIME}" opacity="0.08">
      <animate attributeName="y" from="4" to="${height}" dur="6s" repeatCount="indefinite"/>
    </rect>

    <!-- Top-right outlined index -->
    <path d="${numPath.d}" fill="none" stroke="${LIME}" stroke-opacity="0.5" stroke-width="1.5" stroke-linejoin="round"/>

    <!-- Title & wrapped description -->
    <path d="${titlePath.d}" fill="${WHITE}"/>
${descPaths.join('\n')}

    <!-- Bottom metadata -->
    <circle cx="28" cy="${bottomY - 4}" r="4.5" fill="${langColor}"/>
    <path d="${langPath.d}" fill="${TEXT_LIGHT}"/>
    <path d="${starPath(starIconX, bottomY - 4.5)}" fill="${LIME}"/>
    <path d="${starCountPath.d}" fill="${TEXT_LIGHT}"/>

    <!-- Bottom-right arrow -->
    <path d="${arrowPath}" fill="none" stroke="${LIME}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  </g>

  <rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="8" fill="none" stroke="${BORDER}" stroke-width="1"/>
</svg>
`;
}

export async function buildWorkCards(projects) {
  const { antonFont, monoFont } = await loadFonts();
  const written = [];

  for (let i = 0; i < projects.length; i++) {
    const num = String(i + 1).padStart(2, '0');
    const outPath = path.join(ROOT, 'assets', `work-${num}.svg`);
    const svg = renderWorkCard(antonFont, monoFont, projects[i], i);
    await fs.writeFile(outPath, svg, 'utf8');
    written.push(outPath);
  }
  return written;
}

export async function buildAllSections(projectsOverride = null) {
  const { antonFont, monoFont } = await loadFonts();
  const config = JSON.parse(await fs.readFile(path.join(ROOT, 'config.json'), 'utf8'));
  const projects =
    projectsOverride || JSON.parse(await fs.readFile(path.join(ROOT, 'projects.json'), 'utf8'));

  const headers = [
    ['h-about.svg', '(01) ABOUT'],
    ['h-work.svg', '(02) SELECTED WORK'],
    ['h-toolbox.svg', '(03) TOOLBOX'],
    ['h-numbers.svg', '(04) BY THE NUMBERS'],
    ['h-hi.svg', '(05) SAY HI'],
  ];

  for (const [filename, label] of headers) {
    const svg = renderSectionHeader(antonFont, label, filename);
    await fs.writeFile(path.join(ROOT, 'assets', filename), svg, 'utf8');
  }

  const aboutSvg = buildAboutSvg(antonFont, monoFont, config);
  await fs.writeFile(path.join(ROOT, 'assets', 'about.svg'), aboutSvg, 'utf8');

  await buildWorkCards(projects);
  console.log(`Generated section headers, about.svg, and ${projects.length} work cards.`);
}

// Run directly if invoked as CLI
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  buildAllSections().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
