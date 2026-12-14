/*
 * Tiny Markdown reader for letters. No dependencies.
 * Supports: front matter, # headings, paragraphs, **bold**, *italic*,
 * [links](url), ![images](url), > quotes, - lists, 1. lists, --- rules,
 * and a line ending in two spaces (or a backslash) for a line break.
 */
(function () {
  function unquote(v) {
    const m = v.match(/^(["'])(.*)\1$/);
    return m ? m[2] : v;
  }

  function parseFrontMatter(text) {
    text = text.replace(/^﻿/, "");
    const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)([\s\S]*)$/);
    if (!m) return { data: {}, body: text };
    const data = {};
    for (const line of m[1].split(/\r?\n/)) {
      const kv = line.match(/^([A-Za-z_][\w-]*)\s*:\s*(.*)$/);
      if (!kv) continue;
      let v = kv[2].trim();
      if (/^\[.*\]$/.test(v)) {
        v = v.slice(1, -1).split(",").map((s) => unquote(s.trim())).filter(Boolean);
      } else {
        v = unquote(v);
        if (v === "true") v = true;
        else if (v === "false") v = false;
      }
      data[kv[1]] = v;
    }
    return { data, body: m[2] };
  }

  function esc(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function safeUrl(u) {
    return /^\s*javascript:/i.test(u) ? "#" : u;
  }

  function inline(md) {
    let s = esc(md);
    s = s.replace(/`([^`]+)`/g, "<code>$1</code>");
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, src) => `<img src="${safeUrl(src)}" alt="${alt}" loading="lazy">`);
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, txt, href) => `<a href="${safeUrl(href)}">${txt}</a>`);
    s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
    s = s.replace(/(^|[\s(])_([^_\n]+)_(?=[\s.,;:!?)]|$)/g, "$1<em>$2</em>");
    s = s.replace(/( {2,}|\\)\n/g, "<br>");
    return s;
  }

  function toHtml(md) {
    const lines = md.replace(/\r\n?/g, "\n").split("\n");
    const out = [];
    let para = [];
    let list = null; // { tag, items }

    const flushPara = () => {
      if (para.length) out.push(`<p>${inline(para.join("\n"))}</p>`);
      para = [];
    };
    const flushList = () => {
      if (list) out.push(`<${list.tag}>${list.items.map((i) => `<li>${inline(i)}</li>`).join("")}</${list.tag}>`);
      list = null;
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      let m;
      if (!line.trim()) { flushPara(); flushList(); continue; }

      if ((m = line.match(/^(#{1,6})\s+(.*)$/))) {
        flushPara(); flushList();
        const level = Math.min(m[1].length + 1, 6); // the letter title is the h1
        out.push(`<h${level}>${inline(m[2].trim())}</h${level}>`);
        continue;
      }
      if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
        flushPara(); flushList();
        out.push('<hr>');
        continue;
      }
      if (/^>\s?/.test(line)) {
        flushPara(); flushList();
        const quote = [];
        while (i < lines.length && /^>\s?/.test(lines[i])) quote.push(lines[i++].replace(/^>\s?/, ""));
        i--;
        out.push(`<blockquote>${toHtml(quote.join("\n"))}</blockquote>`);
        continue;
      }
      if ((m = line.match(/^\s*[-*+]\s+(.*)$/)) || (m = line.match(/^\s*\d+[.)]\s+(.*)$/))) {
        flushPara();
        const tag = /^\s*\d/.test(line) ? "ol" : "ul";
        if (list && list.tag !== tag) flushList();
        if (!list) list = { tag, items: [] };
        list.items.push(m[1]);
        continue;
      }
      if (list && /^\s{2,}\S/.test(line)) { // continuation of a list item
        list.items[list.items.length - 1] += " " + line.trim();
        continue;
      }
      flushList();
      para.push(line);
    }
    flushPara(); flushList();
    return out.join("\n");
  }

  window.LetterMarkdown = { parseFrontMatter, toHtml, esc };
})();
