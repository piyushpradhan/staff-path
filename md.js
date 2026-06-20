/* Tiny markdown subset → HTML. Supports: ## ### headings, - * lists,
   ```fenced code```, `inline code`, **bold**, *italic*, [text](url), paragraphs.
   Used in the browser (global mdRender) and unit-tested in Node (module.exports). */
(function (root) {
  "use strict";

  function esc(s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function mdInline(s) {
    return esc(s)
      .replace(/`([^`]+)`/g, (_, c) => "<code>" + c + "</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\*([^*]+)\*/g, "<em>$1</em>")
      .replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  }

  function mdRender(src) {
    const lines = src.replace(/\t/g, "  ").split("\n");
    let html = "", i = 0;
    while (i < lines.length) {
      const line = lines[i];
      if (/^```/.test(line)) {
        i++; const code = [];
        while (i < lines.length && !/^```/.test(lines[i])) { code.push(esc(lines[i])); i++; }
        i++; html += "<pre><code>" + code.join("\n") + "</code></pre>"; continue;
      }
      if (/^###\s+/.test(line)) { html += "<h4>" + mdInline(line.replace(/^###\s+/, "")) + "</h4>"; i++; continue; }
      if (/^##\s+/.test(line)) { html += "<h3>" + mdInline(line.replace(/^##\s+/, "")) + "</h3>"; i++; continue; }
      if (/^[-*]\s+/.test(line)) {
        const items = [];
        while (i < lines.length && /^[-*]\s+/.test(lines[i])) { items.push("<li>" + mdInline(lines[i].replace(/^[-*]\s+/, "")) + "</li>"); i++; }
        html += "<ul>" + items.join("") + "</ul>"; continue;
      }
      if (line.trim() === "") { i++; continue; }
      const para = [];
      while (i < lines.length && lines[i].trim() !== "" && !/^(#{2,3}\s|[-*]\s|```)/.test(lines[i])) { para.push(lines[i]); i++; }
      html += "<p>" + mdInline(para.join(" ")) + "</p>";
    }
    return html;
  }

  root.mdRender = mdRender;
  root.mdInline = mdInline;
  if (typeof module !== "undefined" && module.exports) module.exports = { mdRender, mdInline };
})(typeof window !== "undefined" ? window : globalThis);
