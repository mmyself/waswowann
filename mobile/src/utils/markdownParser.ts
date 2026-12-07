export type InlineSpan =
  | { type: "text"; text: string }
  | { type: "bold"; text: string }
  | { type: "italic"; text: string }
  | { type: "code"; text: string }
  | { type: "link"; label: string; url: string };

export type MarkdownBlock =
  | { type: "heading"; level: 1 | 2 | 3; spans: InlineSpan[] }
  | { type: "paragraph"; spans: InlineSpan[] }
  | { type: "blockquote"; lines: InlineSpan[][] }
  | { type: "list"; ordered: boolean; items: { marker: string; spans: InlineSpan[] }[] }
  | { type: "table"; headers: InlineSpan[][]; rows: InlineSpan[][][] }
  | { type: "code"; language: string; code: string }
  | { type: "hr" };

const HEADING_RE = /^(#{1,3})\s+(.+)$/;
const UL_RE = /^[-*•]\s+(.+)$/;
const OL_RE = /^(\d+)\.\s+(.+)$/;
const HR_RE = /^(-{3,}|\*{3,}|_{3,})$/;
const CODE_FENCE_RE = /^```([a-zA-Z0-9_-]*)\s*$/;
const TABLE_SEP_RE = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/;

function isTableRow(line: string): boolean {
  const trimmed = line.trim();
  return trimmed.includes("|") && !trimmed.startsWith(">");
}

function splitTableCells(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith("|")) trimmed = trimmed.slice(1);
  if (trimmed.endsWith("|")) trimmed = trimmed.slice(0, -1);
  return trimmed.split("|").map((cell) => cell.trim());
}

export function parseInlineSpans(input: string): InlineSpan[] {
  if (!input) return [];
  const spans: InlineSpan[] = [];
  const tokenRe =
    /(`[^`]+`|\[[^\]]+\]\(https?:\/\/[^\s)]+\)|\*\*[^*]+\*\*|\*[^*\n]+\*|https?:\/\/[^\s<>()]+[^\s<>().,;!?])/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = tokenRe.exec(input)) !== null) {
    if (match.index > lastIndex) {
      spans.push({ type: "text", text: input.slice(lastIndex, match.index) });
    }
    const token = match[0];
    if (token.startsWith("`") && token.endsWith("`")) {
      spans.push({ type: "code", text: token.slice(1, -1) });
    } else if (token.startsWith("[")) {
      const linkMatch = /^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/.exec(token);
      if (linkMatch) {
        spans.push({ type: "link", label: linkMatch[1], url: linkMatch[2] });
      } else {
        spans.push({ type: "text", text: token });
      }
    } else if (token.startsWith("**") && token.endsWith("**")) {
      spans.push({ type: "bold", text: token.slice(2, -2) });
    } else if (token.startsWith("*") && token.endsWith("*")) {
      spans.push({ type: "italic", text: token.slice(1, -1) });
    } else if (token.startsWith("http://") || token.startsWith("https://")) {
      spans.push({ type: "link", label: token, url: token });
    } else {
      spans.push({ type: "text", text: token });
    }
    lastIndex = tokenRe.lastIndex;
  }

  if (lastIndex < input.length) {
    spans.push({ type: "text", text: input.slice(lastIndex) });
  }
  return spans;
}

export function parseEditorialMarkdown(markdown: string): MarkdownBlock[] {
  const normalized = String(markdown || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = normalized.split("\n");
  const blocks: MarkdownBlock[] = [];
  let idx = 0;

  while (idx < lines.length) {
    const line = lines[idx];
    const trimmed = line.trim();

    if (!trimmed) {
      idx++;
      continue;
    }

    const fenceMatch = CODE_FENCE_RE.exec(trimmed);
    if (fenceMatch) {
      const language = fenceMatch[1] || "";
      const codeLines: string[] = [];
      idx++;
      while (idx < lines.length && !lines[idx].trim().startsWith("```")) {
        codeLines.push(lines[idx]);
        idx++;
      }
      if (idx < lines.length) idx++;
      blocks.push({ type: "code", language, code: codeLines.join("\n") });
      continue;
    }

    if (HR_RE.test(trimmed)) {
      blocks.push({ type: "hr" });
      idx++;
      continue;
    }

    const headMatch = HEADING_RE.exec(trimmed);
    if (headMatch) {
      const level = Math.min(3, headMatch[1].length) as 1 | 2 | 3;
      blocks.push({ type: "heading", level, spans: parseInlineSpans(headMatch[2].trim()) });
      idx++;
      continue;
    }

    if (idx + 1 < lines.length && isTableRow(line) && TABLE_SEP_RE.test(lines[idx + 1])) {
      const headerCells = splitTableCells(line).map((c) => parseInlineSpans(c));
      idx += 2;
      const rows: InlineSpan[][][] = [];
      while (idx < lines.length && isTableRow(lines[idx]) && lines[idx].trim() !== "") {
        const rowCells = splitTableCells(lines[idx]);
        while (rowCells.length < headerCells.length) rowCells.push("");
        rows.push(rowCells.slice(0, headerCells.length).map((c) => parseInlineSpans(c)));
        idx++;
      }
      blocks.push({ type: "table", headers: headerCells, rows });
      continue;
    }

    if (trimmed.startsWith(">")) {
      const quoteLines: InlineSpan[][] = [];
      while (idx < lines.length && lines[idx].trim().startsWith(">")) {
        const content = lines[idx].trim().replace(/^>\s?/, "");
        if (content) quoteLines.push(parseInlineSpans(content));
        idx++;
      }
      if (quoteLines.length > 0) blocks.push({ type: "blockquote", lines: quoteLines });
      continue;
    }

    const ulMatch = UL_RE.exec(trimmed);
    if (ulMatch) {
      const items: { marker: string; spans: InlineSpan[] }[] = [];
      while (idx < lines.length) {
        const m = UL_RE.exec(lines[idx].trim());
        if (!m) break;
        items.push({ marker: "•", spans: parseInlineSpans(m[1]) });
        idx++;
      }
      blocks.push({ type: "list", ordered: false, items });
      continue;
    }

    const olMatch = OL_RE.exec(trimmed);
    if (olMatch) {
      const items: { marker: string; spans: InlineSpan[] }[] = [];
      while (idx < lines.length) {
        const m = OL_RE.exec(lines[idx].trim());
        if (!m) break;
        items.push({ marker: `${m[1]}.`, spans: parseInlineSpans(m[2]) });
        idx++;
      }
      blocks.push({ type: "list", ordered: true, items });
      continue;
    }

    const paraLines: string[] = [];
    while (idx < lines.length) {
      const cur = lines[idx];
      const curTrim = cur.trim();
      if (
        !curTrim ||
        CODE_FENCE_RE.test(curTrim) ||
        HR_RE.test(curTrim) ||
        HEADING_RE.test(curTrim) ||
        curTrim.startsWith(">") ||
        UL_RE.test(curTrim) ||
        OL_RE.test(curTrim) ||
        (idx + 1 < lines.length && isTableRow(cur) && TABLE_SEP_RE.test(lines[idx + 1]))
      ) {
        break;
      }
      paraLines.push(curTrim);
      idx++;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: "paragraph", spans: parseInlineSpans(paraLines.join(" ")) });
    }
  }

  return blocks;
}
