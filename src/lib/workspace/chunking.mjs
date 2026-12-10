const HEADING_PATTERN = /^(#{1,3})\s+(.+?)\s*$/;
const FENCE_PATTERN = /^\s*```/;
const TABLE_PATTERN = /^\s*\|/;
const TARGET_MAX = 700;
const HARD_MAX = 900;
const OVERLAP = 80;
const MIN_CHUNK = 40;

function splitSections(markdown) {
  const sections = [];
  const stack = [];
  let current = { headingLine: '', headingPath: '', lines: [] };
  let fence = false;

  for (const line of markdown.split('\n')) {
    if (FENCE_PATTERN.test(line)) {
      fence = !fence;
      current.lines.push(line);
      continue;
    }
    const match = fence ? null : HEADING_PATTERN.exec(line);
    if (match) {
      if (current.headingLine || current.lines.some((item) => item.trim())) {
        sections.push(current);
      }
      const level = match[1].length;
      stack[level - 1] = match[2].trim();
      stack.length = level;
      current = {
        headingLine: line.trim(),
        headingPath: stack.filter(Boolean).join(' > '),
        lines: [],
      };
      continue;
    }
    current.lines.push(line);
  }

  if (current.headingLine || current.lines.some((item) => item.trim())) {
    sections.push(current);
  }
  return sections;
}

function splitBlocks(lines) {
  const blocks = [];
  let current = [];
  let fence = false;
  let table = false;

  const kindOf = (text) => {
    if (text.trimStart().startsWith('```')) return 'code';
    if (text.trimStart().startsWith('|')) return 'table';
    return 'prose';
  };
  const flush = () => {
    const text = current.join('\n').trim();
    if (text) blocks.push({ text, kind: kindOf(text) });
    current = [];
  };

  for (const line of lines) {
    if (fence) {
      current.push(line);
      if (FENCE_PATTERN.test(line)) {
        fence = false;
        flush();
      }
      continue;
    }
    if (FENCE_PATTERN.test(line)) {
      if (table) {
        flush();
        table = false;
      }
      if (current.length > 0) flush();
      current.push(line);
      fence = true;
      continue;
    }
    if (TABLE_PATTERN.test(line)) {
      if (current.length > 0 && !table) flush();
      table = true;
      current.push(line);
      continue;
    }
    if (table) {
      flush();
      table = false;
    }
    if (!line.trim()) {
      flush();
      continue;
    }
    current.push(line);
  }
  flush();
  return blocks;
}

function splitProse(text, max = TARGET_MAX) {
  const pieces = [];
  const sentences = text.split(/(?<=[。！？!?])\s*/);
  let buffer = '';

  for (const raw of sentences) {
    const sentence = raw.trim();
    if (!sentence) continue;
    if (sentence.length > max) {
      if (buffer) {
        pieces.push(buffer);
        buffer = '';
      }
      for (let index = 0; index < sentence.length; index += max) {
        pieces.push(sentence.slice(index, index + max));
      }
      continue;
    }
    if (buffer && buffer.length + 1 + sentence.length > max) {
      pieces.push(buffer);
      buffer = sentence;
    } else {
      buffer = buffer ? `${buffer}\n${sentence}` : sentence;
    }
  }
  if (buffer) pieces.push(buffer);
  return pieces;
}

/**
 * Markdown を検索用チャンクへ分割する。
 * 見出し h1 > h2 > h3 を保持し、本文は 400〜700 字を目標にしつつ
 * コードブロックと表は途中で切らない。
 */
export function chunkDocument(markdown) {
  const normalized = String(markdown ?? '').replace(/\r\n?/g, '\n').trim();
  if (!normalized) return [];

  const chunks = [];
  for (const section of splitSections(normalized)) {
    const blocks = splitBlocks(section.lines);
    if (blocks.length === 0) continue;

    let buffer = '';
    let hasNewContent = false;

    const flush = () => {
      if (!hasNewContent || !buffer.trim()) return;
      const body = buffer.trim();
      const content = section.headingLine
        ? `${section.headingLine}\n${body}`
        : body;
      if (content.length >= MIN_CHUNK) {
        chunks.push({
          ordinal: chunks.length + 1,
          heading: section.headingPath,
          content,
          charCount: content.length,
        });
      }
      buffer = body.slice(-OVERLAP);
      hasNewContent = false;
    };

    const add = (text) => {
      const value = text.trim();
      if (!value) return;
      buffer = buffer ? `${buffer}\n\n${value}` : value;
      hasNewContent = true;
    };

    for (const block of blocks) {
      if (block.kind !== 'prose') {
        if (hasNewContent && buffer.length + block.text.length + 2 > TARGET_MAX) {
          flush();
        }
        add(block.text);
        if (buffer.length >= 400) flush();
        continue;
      }

      if (block.text.length > HARD_MAX) {
        if (hasNewContent) flush();
        buffer = '';
        for (const piece of splitProse(block.text, TARGET_MAX)) {
          add(piece);
          if (buffer.length >= 400) flush();
        }
        continue;
      }

      if (hasNewContent && buffer.length + block.text.length + 2 > TARGET_MAX) {
        flush();
      }
      add(block.text);
      if (buffer.length >= 400) flush();
    }

    flush();
  }

  return chunks;
}
