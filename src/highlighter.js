const KEYWORD_SETS = {
  javascript: new Set([
    "const", "let", "var", "function", "return", "async", "await", "import",
    "from", "export", "default", "if", "else", "for", "while", "try", "catch",
    "finally", "throw", "new", "class", "extends", "implements", "true", "false",
    "null", "undefined", "type", "interface", "enum", "as", "switch", "case", "break"
  ]),
  python: new Set([
    "def", "return", "import", "from", "as", "async", "await", "class", "if",
    "elif", "else", "for", "in", "while", "with", "try", "except", "finally",
    "raise", "pass", "yield", "lambda", "True", "False", "None", "and", "or", "not"
  ]),
  rust: new Set([
    "fn", "let", "mut", "const", "pub", "use", "mod", "struct", "enum", "impl",
    "trait", "for", "in", "while", "loop", "if", "else", "match", "return",
    "async", "await", "move", "where", "type", "true", "false", "Some", "None",
    "Ok", "Err", "Self", "self", "crate"
  ]),
  go: new Set([
    "package", "import", "func", "return", "var", "const", "type", "struct",
    "interface", "map", "chan", "go", "defer", "select", "case", "default",
    "if", "else", "for", "range", "switch", "break", "continue", "true", "false", "nil"
  ]),
  sql: new Set([
    "SELECT", "FROM", "WHERE", "INSERT", "INTO", "VALUES", "UPDATE", "SET",
    "DELETE", "CREATE", "TABLE", "ALTER", "DROP", "JOIN", "INNER", "LEFT",
    "RIGHT", "ON", "GROUP", "BY", "ORDER", "LIMIT", "AS", "AND", "OR", "NOT",
    "NULL", "TRUE", "FALSE", "RETURNING", "INDEX", "PRIMARY", "KEY",
    "select", "from", "where", "insert", "into", "values", "update", "set",
    "delete", "create", "table", "join", "left", "on", "group", "by", "order",
    "limit", "as", "and", "or", "not", "null", "returning"
  ]),
  yaml: new Set(["true", "false", "null", "yes", "no", "on", "off"]),
  json: new Set(["true", "false", "null"]),
  html: new Set(["import", "export", "const", "let", "var", "return", "from"])
};

export const LANGUAGE_LABELS = {
  javascript: "TS / JS",
  python: "PYTHON",
  bash: "SHELL",
  json: "JSON",
  diff: "GIT DIFF",
  rust: "RUST",
  go: "GO",
  sql: "SQL",
  yaml: "YAML",
  html: "HTML / CSS"
};

const PROMPT_RE = /^(\s*(?:[\w.-]+@[\w.-]+:[^$#\n]*[$#]\s+|\$\s+|❯\s+|➜\s+|>\s+|PS>\s+))(.*)$/;

/**
 * Tokenize an entire code snippet with multi-line state (block comments,
 * Python triple quotes, JS/Go template literals) and semantic terminal parsing.
 * @param {string} code
 * @param {string} lang
 * @param {object} palette
 * @returns {Array<{raw: string, kind: string, promptLen: number, tokens: Array<{text: string, color: string, bold?: boolean}>}>}
 */
export function tokenizeDocument(code, lang, palette) {
  const lines = (code || "").split("\n");
  const result = [];
  const state = {
    blockComment: false,
    tripleQuote: null,
    templateBacktick: false
  };

  for (const line of lines) {
    if (lang === "diff") {
      result.push(tokenizeDiffLine(line, palette));
      continue;
    }
    if (lang === "bash") {
      result.push(tokenizeShellLine(line, palette));
      continue;
    }
    if (lang === "yaml") {
      result.push(tokenizeYamlLine(line, palette));
      continue;
    }
    if (lang === "html") {
      result.push(tokenizeHtmlLine(line, palette, state));
      continue;
    }
    result.push(tokenizeCodeLine(line, lang, palette, state));
  }

  return result;
}

/**
 * Backward-compatible single-line tokenizer.
 */
export function tokenizeLine(line, lang, palette) {
  return tokenizeDocument(line, lang, palette)[0]?.tokens || [{ text: line, color: palette.text }];
}

/**
 * Slice pre-tokenized line tokens up to `maxChars` without disturbing token colors.
 */
export function sliceTokens(tokens, maxChars) {
  if (maxChars <= 0) return [];
  const out = [];
  let remaining = maxChars;
  for (const tok of tokens) {
    if (remaining <= 0) break;
    if (tok.text.length <= remaining) {
      out.push(tok);
      remaining -= tok.text.length;
    } else {
      out.push({ ...tok, text: tok.text.slice(0, remaining) });
      remaining = 0;
    }
  }
  return out;
}

function tokenizeDiffLine(line, palette) {
  if (line.startsWith("+++") || line.startsWith("---")) {
    return { raw: line, kind: "diff-hunk", promptLen: 0, tokens: [{ text: line, color: palette.muted }] };
  }
  if (line.startsWith("+")) {
    return { raw: line, kind: "diff-add", promptLen: 0, tokens: [{ text: line, color: palette.diffAdd || "#4ade80" }] };
  }
  if (line.startsWith("-")) {
    return { raw: line, kind: "diff-del", promptLen: 0, tokens: [{ text: line, color: palette.diffDel || "#f87171" }] };
  }
  if (line.startsWith("@@")) {
    return { raw: line, kind: "diff-hunk", promptLen: 0, tokens: [{ text: line, color: palette.keyword }] };
  }
  return { raw: line, kind: "code", promptLen: 0, tokens: [{ text: line, color: palette.text }] };
}

function tokenizeShellLine(line, palette) {
  const trimmed = line.trim();
  if (!trimmed) {
    return { raw: line, kind: "output", promptLen: 0, tokens: [{ text: line, color: palette.text }] };
  }
  if (trimmed.startsWith("#")) {
    return { raw: line, kind: "comment", promptLen: 0, tokens: [{ text: line, color: palette.comment }] };
  }

  const promptMatch = line.match(PROMPT_RE);
  if (promptMatch) {
    const prompt = promptMatch[1];
    const cmd = promptMatch[2];
    return {
      raw: line,
      kind: "command",
      promptLen: prompt.length,
      tokens: [
        { text: prompt, color: palette.keyword, bold: true },
        ...tokenizeBashArgs(cmd, palette)
      ]
    };
  }

  // Output line semantic classification
  if (/^\s*(✔|✓|\[ok\]|PASS\b|Done\b|Ready\b)/i.test(line)) {
    return {
      raw: line,
      kind: "success",
      promptLen: 0,
      tokens: tokenizeOutputHighlights(line, palette, palette.diffAdd || "#4ade80")
    };
  }

  if (/^\s*(✖|✗|×|ERR\b|ERROR\b|FAIL\b|fatal:)/i.test(line)) {
    return {
      raw: line,
      kind: "error",
      promptLen: 0,
      tokens: tokenizeOutputHighlights(line, palette, palette.diffDel || "#f87171")
    };
  }

  return {
    raw: line,
    kind: "output",
    promptLen: 0,
    tokens: tokenizeOutputHighlights(line, palette, palette.muted || palette.text)
  };
}

function tokenizeOutputHighlights(line, palette, baseColor) {
  const tokens = [];
  const regex = /(https?:\/\/[^\s]+|\b\d+(?:\.\d+)?(?:ms|s|kb|mb|%|x)?\b|✔|✓|✖|✗|PASS\b|FAIL\b)/gi;
  let lastIndex = 0;
  let match;
  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ text: line.slice(lastIndex, match.index), color: baseColor });
    }
    const val = match[0];
    let color = baseColor;
    let bold = false;
    if (/^https?:\/\//i.test(val)) {
      color = palette.fn;
    } else if (/^(✔|✓|PASS)$/i.test(val)) {
      color = palette.diffAdd || "#4ade80";
      bold = true;
    } else if (/^(✖|✗|FAIL)$/i.test(val)) {
      color = palette.diffDel || "#f87171";
      bold = true;
    } else {
      color = palette.number;
    }
    tokens.push({ text: val, color, bold });
    lastIndex = regex.lastIndex;
  }
  if (lastIndex < line.length) {
    tokens.push({ text: line.slice(lastIndex), color: baseColor });
  }
  return tokens.length ? tokens : [{ text: line, color: baseColor }];
}

function tokenizeBashArgs(cmd, palette) {
  const tokens = [];
  const parts = cmd.split(/(\s+)/);
  let expectCommand = true;

  for (const part of parts) {
    if (!part) continue;
    if (/^\s+$/.test(part)) {
      tokens.push({ text: part, color: palette.text });
      continue;
    }
    if (part === "|" || part === "&&" || part === "||" || part === ";" || part === ">" || part === ">>") {
      tokens.push({ text: part, color: palette.punct || palette.keyword });
      expectCommand = part !== ">" && part !== ">>";
      continue;
    }
    if (expectCommand) {
      expectCommand = false;
      if (/^[A-Z0-9_]+=.*/.test(part)) {
        const eqIdx = part.indexOf("=");
        tokens.push({ text: part.slice(0, eqIdx + 1), color: palette.keyword });
        tokens.push({ text: part.slice(eqIdx + 1), color: palette.string });
        expectCommand = true;
      } else {
        tokens.push({ text: part, color: palette.fn, bold: true });
      }
      continue;
    }
    if (part.startsWith("--") || (part.startsWith("-") && part.length > 1)) {
      const eqIdx = part.indexOf("=");
      if (eqIdx > 0) {
        tokens.push({ text: part.slice(0, eqIdx + 1), color: palette.number });
        tokens.push({ text: part.slice(eqIdx + 1), color: palette.string });
      } else {
        tokens.push({ text: part, color: palette.number });
      }
      continue;
    }
    if (part.startsWith("$")) {
      tokens.push({ text: part, color: palette.keyword });
      continue;
    }
    if (part.startsWith('"') || part.startsWith("'") || /^https?:\/\//.test(part)) {
      tokens.push({ text: part, color: palette.string });
      continue;
    }
    tokens.push({ text: part, color: palette.text });
  }
  return tokens;
}

function tokenizeYamlLine(line, palette) {
  const trimmed = line.trim();
  if (!trimmed) return { raw: line, kind: "code", promptLen: 0, tokens: [{ text: line, color: palette.text }] };
  if (trimmed.startsWith("#")) {
    return { raw: line, kind: "code", promptLen: 0, tokens: [{ text: line, color: palette.comment }] };
  }
  const kv = line.match(/^(\s*(?:-\s+)?)([A-Za-z0-9_.-]+)(\s*:\s*)(.*)$/);
  if (kv) {
    const tokens = [];
    if (kv[1]) tokens.push({ text: kv[1], color: palette.punct });
    tokens.push({ text: kv[2], color: palette.keyword });
    tokens.push({ text: kv[3], color: palette.punct });
    const val = kv[4];
    if (val) {
      if (val.startsWith('"') || val.startsWith("'")) {
        tokens.push({ text: val, color: palette.string });
      } else if (/^\d+(\.\d+)?$/.test(val.trim())) {
        tokens.push({ text: val, color: palette.number });
      } else if (KEYWORD_SETS.yaml.has(val.trim())) {
        tokens.push({ text: val, color: palette.keyword });
      } else {
        tokens.push({ text: val, color: palette.string });
      }
    }
    return { raw: line, kind: "code", promptLen: 0, tokens };
  }
  return tokenizeCodeLine(line, "yaml", palette, { blockComment: false, tripleQuote: null, templateBacktick: false });
}

function tokenizeHtmlLine(line, palette, state) {
  const tokens = [];
  let i = 0;

  while (i < line.length) {
    const rest = line.slice(i);
    if (state.blockComment) {
      const endIdx = rest.indexOf("-->");
      if (endIdx === -1) {
        tokens.push({ text: rest, color: palette.comment });
        return { raw: line, kind: "code", promptLen: 0, tokens };
      }
      const chunk = rest.slice(0, endIdx + 3);
      tokens.push({ text: chunk, color: palette.comment });
      i += chunk.length;
      state.blockComment = false;
      continue;
    }

    if (rest.startsWith("<!--")) {
      const endIdx = rest.indexOf("-->", 4);
      if (endIdx === -1) {
        tokens.push({ text: rest, color: palette.comment });
        state.blockComment = true;
        return { raw: line, kind: "code", promptLen: 0, tokens };
      }
      const chunk = rest.slice(0, endIdx + 3);
      tokens.push({ text: chunk, color: palette.comment });
      i += chunk.length;
      continue;
    }

    const tagMatch = rest.match(/^<\/?[A-Za-z][A-Za-z0-9-]*/);
    if (tagMatch) {
      tokens.push({ text: tagMatch[0], color: palette.keyword });
      i += tagMatch[0].length;
      continue;
    }

    const strMatch = rest.match(/^("([^"\\]|\\.)*"|'([^'\\]|\\.)*')/);
    if (strMatch) {
      tokens.push({ text: strMatch[0], color: palette.string });
      i += strMatch[0].length;
      continue;
    }

    const attrMatch = rest.match(/^[A-Za-z-:]+(?==)/);
    if (attrMatch) {
      tokens.push({ text: attrMatch[0], color: palette.fn });
      i += attrMatch[0].length;
      continue;
    }

    tokens.push({ text: line[i], color: palette.text });
    i += 1;
  }
  return { raw: line, kind: "code", promptLen: 0, tokens };
}

function tokenizeCodeLine(line, lang, palette, state) {
  const tokens = [];
  let i = 0;
  const kwSet = KEYWORD_SETS[lang] || KEYWORD_SETS.javascript;
  const supportsSlashBlock = lang !== "python" && lang !== "yaml" && lang !== "json";
  const supportsHashComment = lang === "python" || lang === "yaml";
  const supportsDashComment = lang === "sql";
  const supportsBacktick = lang === "javascript" || lang === "go";

  while (i < line.length) {
    const rest = line.slice(i);

    if (state.blockComment) {
      const endIdx = rest.indexOf("*/");
      if (endIdx === -1) {
        tokens.push({ text: rest, color: palette.comment });
        return { raw: line, kind: "code", promptLen: 0, tokens };
      }
      const chunk = rest.slice(0, endIdx + 2);
      tokens.push({ text: chunk, color: palette.comment });
      i += chunk.length;
      state.blockComment = false;
      continue;
    }

    if (state.tripleQuote) {
      const endIdx = rest.indexOf(state.tripleQuote);
      if (endIdx === -1) {
        tokens.push({ text: rest, color: palette.string });
        return { raw: line, kind: "code", promptLen: 0, tokens };
      }
      const chunk = rest.slice(0, endIdx + 3);
      tokens.push({ text: chunk, color: palette.string });
      i += chunk.length;
      state.tripleQuote = null;
      continue;
    }

    if (state.templateBacktick) {
      const endMatch = rest.match(/^([^`\\]|\\.)*`/);
      if (!endMatch) {
        tokens.push({ text: rest, color: palette.string });
        return { raw: line, kind: "code", promptLen: 0, tokens };
      }
      tokens.push({ text: endMatch[0], color: palette.string });
      i += endMatch[0].length;
      state.templateBacktick = false;
      continue;
    }

    if (supportsSlashBlock && rest.startsWith("/*")) {
      const endIdx = rest.indexOf("*/", 2);
      if (endIdx === -1) {
        tokens.push({ text: rest, color: palette.comment });
        state.blockComment = true;
        return { raw: line, kind: "code", promptLen: 0, tokens };
      }
      const chunk = rest.slice(0, endIdx + 2);
      tokens.push({ text: chunk, color: palette.comment });
      i += chunk.length;
      continue;
    }

    if (
      (supportsSlashBlock && rest.startsWith("//")) ||
      (supportsHashComment && rest.startsWith("#")) ||
      (supportsDashComment && rest.startsWith("--"))
    ) {
      tokens.push({ text: rest, color: palette.comment });
      break;
    }

    if (lang === "python" && (rest.startsWith('"""') || rest.startsWith("'''"))) {
      const delim = rest.slice(0, 3);
      const endIdx = rest.indexOf(delim, 3);
      if (endIdx === -1) {
        tokens.push({ text: rest, color: palette.string });
        state.tripleQuote = delim;
        return { raw: line, kind: "code", promptLen: 0, tokens };
      }
      const chunk = rest.slice(0, endIdx + 3);
      tokens.push({ text: chunk, color: palette.string });
      i += chunk.length;
      continue;
    }

    if (supportsBacktick && rest.startsWith("`")) {
      const fullMatch = rest.match(/^`([^`\\]|\\.)*`/);
      if (fullMatch) {
        tokens.push({ text: fullMatch[0], color: palette.string });
        i += fullMatch[0].length;
        continue;
      }
      tokens.push({ text: rest, color: palette.string });
      state.templateBacktick = true;
      return { raw: line, kind: "code", promptLen: 0, tokens };
    }

    const strMatch = rest.match(/^("([^"\\]|\\.)*"|'([^'\\]|\\.)*')/);
    if (strMatch) {
      tokens.push({ text: strMatch[0], color: palette.string });
      i += strMatch[0].length;
      continue;
    }

    const numMatch = rest.match(/^\b\d+(\.\d+)?\b/);
    if (numMatch) {
      tokens.push({ text: numMatch[0], color: palette.number });
      i += numMatch[0].length;
      continue;
    }

    const idMatch = rest.match(/^[A-Za-z_$@][A-Za-z0-9_$!]*/);
    if (idMatch) {
      const word = idMatch[0];
      const nextChar = line[i + word.length];
      let color = palette.text;
      if (lang === "json" && nextChar === ":") {
        color = palette.keyword;
      } else if (word.startsWith("@") || word.startsWith("#[")) {
        color = palette.number;
      } else if (kwSet.has(word)) {
        color = palette.keyword;
      } else if (nextChar === "(" || word.endsWith("!")) {
        color = palette.fn;
      } else if (/^[A-Z][A-Za-z0-9_]*$/.test(word)) {
        color = palette.number;
      }
      tokens.push({ text: word, color });
      i += word.length;
      continue;
    }

    tokens.push({ text: line[i], color: palette.punct || palette.text });
    i += 1;
  }

  return { raw: line, kind: "code", promptLen: 0, tokens };
}
