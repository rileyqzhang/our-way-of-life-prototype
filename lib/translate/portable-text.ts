type MarkDef = { _key?: string; _type?: string; href?: string };
type Span = { _type?: string; _key?: string; text?: string; marks?: string[] };
type Block = {
  _type?: string;
  _key?: string;
  style?: string;
  listItem?: string;
  level?: number;
  children?: Span[];
  markDefs?: MarkDef[];
  [key: string]: unknown;
};

export type TagCounts = Record<string, number>;

function countTags(tagged: string): TagCounts {
  const counts: TagCounts = {};
  const re = /<\/?([a-zA-Z0-9-]+)(?:\s[^>]*)?>/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(tagged))) {
    const name = match[1].toLowerCase();
    counts[name] = (counts[name] || 0) + 1;
  }
  return counts;
}

export function tagCountsEqual(a: TagCounts, b: TagCounts): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) {
    if ((a[key] || 0) !== (b[key] || 0)) return false;
  }
  return true;
}

function escapeText(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function unescapeText(value: string) {
  return value.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}

function openDecorators(marks: string[], markDefs: MarkDef[]): string {
  let out = "";
  for (const mark of marks) {
    if (mark === "strong") out += "<strong>";
    else if (mark === "em") out += "<em>";
    else if (mark === "highlight") out += '<mark data-m="highlight">';
    else {
      const def = markDefs.find((item) => item._key === mark);
      if (def?._type === "link") {
        out += `<a href="${escapeText(def.href || "")}">`;
      }
    }
  }
  return out;
}

function closeDecorators(marks: string[], markDefs: MarkDef[]): string {
  let out = "";
  for (const mark of [...marks].reverse()) {
    if (mark === "strong") out += "</strong>";
    else if (mark === "em") out += "</em>";
    else if (mark === "highlight") out += "</mark>";
    else {
      const def = markDefs.find((item) => item._key === mark);
      if (def?._type === "link") out += "</a>";
    }
  }
  return out;
}

/** Convert Portable Text (and storySectionText arrays) into tagged plain text for the model. */
export function blocksToTagged(blocks: unknown): { tagged: string; passthrough: Record<string, unknown>; tagCounts: TagCounts } {
  if (!Array.isArray(blocks)) {
    return { tagged: "", passthrough: {}, tagCounts: {} };
  }
  const passthrough: Record<string, unknown> = {};
  const parts: string[] = [];

  for (const raw of blocks) {
    if (!raw || typeof raw !== "object") continue;
    const block = raw as Block;
    const key = block._key || `k${parts.length}`;
    if (block._type && block._type !== "block") {
      passthrough[key] = block;
      parts.push(`<storyImage id="${key}" />`);
      continue;
    }
    const markDefs = block.markDefs || [];
    const style = block.style || "normal";
    const list = block.listItem ? ` list="${block.listItem}"` : "";
    const level = block.level ? ` level="${block.level}"` : "";
    let inner = "";
    for (const child of block.children || []) {
      const marks = child.marks || [];
      inner += openDecorators(marks, markDefs);
      inner += escapeText(child.text || "");
      inner += closeDecorators(marks, markDefs);
    }
    parts.push(`<p data-style="${style}" data-key="${key}"${list}${level}>${inner}</p>`);
  }

  const tagged = parts.join("\n");
  return { tagged, passthrough, tagCounts: countTags(tagged) };
}

type OpenTag = { name: string; href?: string; mark?: string };

function parseInline(inner: string): { children: Span[]; markDefs: MarkDef[] } {
  const children: Span[] = [];
  const markDefs: MarkDef[] = [];
  const stack: OpenTag[] = [];
  let i = 0;
  let span = 0;

  const flushText = (text: string) => {
    if (!text) return;
    const marks = stack.map((tag) => {
      if (tag.name === "a") {
        const key = tag.mark || `link${markDefs.length}`;
        if (!tag.mark) {
          tag.mark = key;
          markDefs.push({ _key: key, _type: "link", href: tag.href || "" });
        }
        return key;
      }
      if (tag.name === "mark") return tag.mark || "highlight";
      return tag.name;
    });
    children.push({ _type: "span", _key: `s${span++}`, text: unescapeText(text), marks });
  };

  while (i < inner.length) {
    if (inner[i] === "<") {
      const close = inner.indexOf(">", i);
      if (close < 0) break;
      const raw = inner.slice(i + 1, close);
      i = close + 1;
      if (raw.startsWith("/")) {
        stack.pop();
        continue;
      }
      if (raw.startsWith("strong")) stack.push({ name: "strong" });
      else if (raw.startsWith("em")) stack.push({ name: "em" });
      else if (raw.startsWith("mark")) stack.push({ name: "mark", mark: "highlight" });
      else if (raw.startsWith("a ")) {
        const hrefMatch = /href="([^"]*)"/.exec(raw) || /href='([^']*)'/.exec(raw);
        stack.push({ name: "a", href: hrefMatch?.[1] || "" });
      }
      continue;
    }
    const next = inner.indexOf("<", i);
    const text = next < 0 ? inner.slice(i) : inner.slice(i, next);
    flushText(text);
    i = next < 0 ? inner.length : next;
  }

  if (!children.length) children.push({ _type: "span", _key: "s0", text: "", marks: [] });
  return { children, markDefs };
}

/** Rebuild Portable Text from tagged text; keep non-block passthrough by id. */
export function taggedToBlocks(
  tagged: string,
  passthrough: Record<string, unknown>,
  expectedCounts: TagCounts,
): { ok: true; blocks: unknown[] } | { ok: false; error: string } {
  const actual = countTags(tagged);
  if (!tagCountsEqual(expectedCounts, actual)) {
    return { ok: false, error: `Tag count mismatch: expected ${JSON.stringify(expectedCounts)}, got ${JSON.stringify(actual)}` };
  }

  const blocks: unknown[] = [];
  const tokenRe = /<storyImage id="([^"]+)"\s*\/>|<p\b([^>]*)>([\s\S]*?)<\/p>/g;
  let match: RegExpExecArray | null;
  while ((match = tokenRe.exec(tagged))) {
    if (match[1]) {
      const saved = passthrough[match[1]];
      if (saved) blocks.push(saved);
      continue;
    }
    const attrs = match[2] || "";
    const inner = match[3] || "";
    const style = /data-style="([^"]*)"/.exec(attrs)?.[1] || "normal";
    const key = /data-key="([^"]*)"/.exec(attrs)?.[1] || `b${blocks.length}`;
    const listItem = /list="([^"]*)"/.exec(attrs)?.[1];
    const levelRaw = /level="([^"]*)"/.exec(attrs)?.[1];
    const { children, markDefs } = parseInline(inner);
    const block: Block = {
      _type: "block",
      _key: key,
      style,
      markDefs,
      children,
    };
    if (listItem) block.listItem = listItem;
    if (levelRaw) block.level = Number(levelRaw) || 1;
    blocks.push(block);
  }

  return { ok: true, blocks };
}

export function stringToTagged(value: string): { tagged: string; tagCounts: TagCounts } {
  const tagged = escapeText(value);
  return { tagged, tagCounts: countTags(tagged) };
}

export function taggedToString(tagged: string, expectedCounts: TagCounts): { ok: true; value: string } | { ok: false; error: string } {
  const actual = countTags(tagged);
  if (!tagCountsEqual(expectedCounts, actual)) {
    return { ok: false, error: `Tag count mismatch for string field` };
  }
  // Strings should not gain structural tags from the model.
  if (Object.keys(actual).length > 0) {
    return { ok: false, error: "Unexpected tags in plain string translation" };
  }
  return { ok: true, value: unescapeText(tagged) };
}
