import opentype from 'opentype.js';

/**
 * Convert text into an SVG <path> d-string and measure its advance width.
 */
export function buildTextPath(font, text, x, y, fontSize, { letterSpacing = 0, precision = 1 } = {}) {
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
    d: pathObj.toPathData(precision),
    width: cursorX - x,
  };
}

/**
 * Measure rendered width of text without building a path.
 */
export function measureTextWidth(font, text, fontSize, { letterSpacing = 0 } = {}) {
  return buildTextPath(font, text, 0, 0, fontSize, { letterSpacing }).width;
}

/**
 * Wrap text into at most `maxLines` lines fitting within `maxWidth`,
 * truncating overflow on the final line with an ellipsis ("…").
 */
export function wrapText(font, text, fontSize, maxWidth, maxLines = 2, { letterSpacing = 0 } = {}) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const lines = [];
  let current = '';

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const candidate = current ? `${current} ${word}` : word;
    const width = measureTextWidth(font, candidate, fontSize, { letterSpacing });

    if (width <= maxWidth) {
      current = candidate;
    } else {
      if (!current) {
        // Single long word: truncate directly
        current = word;
      }
      if (lines.length + 1 >= maxLines) {
        // We are on the last allowed line; append remaining and truncate with ellipsis
        let tail = current === word ? word : `${current} ${words.slice(i).join(' ')}`;
        while (
          tail.length > 1 &&
          measureTextWidth(font, `${tail}…`, fontSize, { letterSpacing }) > maxWidth
        ) {
          tail = tail.slice(0, -1).trimEnd();
        }
        lines.push(`${tail}…`);
        return lines;
      }
      lines.push(current);
      current = word;
    }
  }

  if (current) {
    lines.push(current);
  }
  return lines.slice(0, maxLines);
}

/**
 * Sanitise API-sourced text before embedding in SVG or Markdown.
 */
export function sanitizeText(input, maxLen = 200) {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[<>`\[\]*_\\|&"]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}
