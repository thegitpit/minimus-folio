const PATTERN_TEXT_KEYS = new Set([
  "message", "body", "featureName", "readerOutcome", "importantLimit",
  "question", "answer", "heading", "title", "summary", "purpose",
  "whatToAdd", "instruction", "action", "startingArea", "destination",
  "relatedArticle", "caption", "label", "text",
]);

export const patternLines = (attrs) => {
  const lines = [];
  const push = (value) => {
    const text = String(value ?? "").replace(/\s+/gu, " ").trim();
    if (!text || lines.includes(text)) return;
    lines.push(text);
  };
  push(attrs?.message);
  const walk = (value, key) => {
    if (typeof value === "string") {
      if (!key || PATTERN_TEXT_KEYS.has(key)) push(value);
      return;
    }
    if (Array.isArray(value)) {
      for (const item of value) walk(item, key);
      return;
    }
    if (!value || typeof value !== "object") return;
    for (const [childKey, child] of Object.entries(value)) {
      if (childKey === "__proto__" || childKey === "constructor" || childKey === "prototype") continue;
      walk(child, childKey);
    }
  };
  const data = attrs?.patternData;
  if (typeof data === "string") {
    try {
      walk(JSON.parse(data), "");
    } catch {
      push(data);
    }
  } else {
    walk(data, "");
  }
  return lines;
};


export const searchContent = (document, { includeGuidance = false } = {}) => {
  const headings = [];
  const passages = [];
  const add = (text, heading = false) => {
    const passage = String(text).replace(/\s+/gu, " ").trim();
    if (!passage) return;
    passages.push(passage);
    if (heading) headings.push(passage);
  };
  const walk = (node) => {
    if (!node || typeof node !== "object") return;
    const children = Array.isArray(node.content) ? node.content : [];
    switch (node.type) {
      case "paragraph":
        if (node.attrs?.templateGuidance === true && !includeGuidance) break;
        // Falls through to the other inline-text blocks.
      case "heading":
      case "codeBlock":
        add(children.map((child) => child.type === "hardBreak" ? " " : child.text || "").join(""), node.type === "heading");
        break;
      case "assetBlock":
        if (node.attrs?.alt) add(node.attrs.alt);
        break;
      case "patternBlock":
        patternLines(node.attrs).forEach((line) => add(line));
        break;
      case "managedBlock":
        if (node.attrs?.title) add(node.attrs.title);
        if (node.attrs?.description) add(node.attrs.description);
        break;
      default:
        children.forEach(walk);
    }
  };
  walk(document);
  return { headings, passages };
};
