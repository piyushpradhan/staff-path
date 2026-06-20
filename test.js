/* Self-check: run `node test.js`. Validates curriculum data + markdown parser. */
const assert = require("assert");
const fs = require("fs");
const { mdRender, mdInline } = require("./md.js");

// --- load curriculum.js (a plain script defining `const CURRICULUM`) into scope ---
const src = fs.readFileSync(__dirname + "/curriculum.js", "utf8");
const CURRICULUM = new Function(src + "\nreturn CURRICULUM;")();

// --- structure ---
const mods = CURRICULUM.modules;
assert(Array.isArray(mods) && mods.length >= 8, "expected many modules");
const modIds = new Set();
let topicCount = 0;
for (const m of mods) {
  for (const k of ["id", "title", "icon", "summary", "topics"]) assert(m[k], `module missing ${k}`);
  assert(!modIds.has(m.id), `dup module id ${m.id}`); modIds.add(m.id);
  assert(Array.isArray(m.topics) && m.topics.length > 0, `${m.id} has no topics`);
  const tIds = new Set();
  for (const t of m.topics) {
    for (const k of ["id", "title", "tl", "body"]) assert(t[k], `${m.id} topic missing ${k}`);
    assert(!tIds.has(t.id), `dup topic id ${m.id}/${t.id}`); tIds.add(t.id);
    assert(t.body.length > 200, `${m.id}/${t.id} body too thin`);
    topicCount++;
    // markdown must not throw on any real body, and must escape raw HTML
    assert.doesNotThrow(() => mdRender(t.body), `md threw on ${m.id}/${t.id}`);
  }
}

// --- markdown parser behavior ---
assert.strictEqual(mdInline("**a**"), "<strong>a</strong>");
assert.strictEqual(mdInline("`x`"), "<code>x</code>");
assert.strictEqual(mdInline("a *b* c"), "a <em>b</em> c");
assert.ok(mdInline("[g](https://x.io)").includes('href="https://x.io"'));
assert.strictEqual(mdInline("a < b & c"), "a &lt; b &amp; c", "must escape HTML");
assert.ok(mdRender("## Head").includes("<h3>Head</h3>"));
assert.ok(mdRender("### Sub").includes("<h4>Sub</h4>"));
assert.ok(mdRender("- one\n- two").includes("<li>one</li><li>two</li>"));
assert.ok(mdRender("```\ncode\n```").includes("<pre><code>code</code></pre>"));
assert.ok(mdRender("para text").includes("<p>para text</p>"));
// a list followed by a paragraph stays separate
const mix = mdRender("- a\n\nplain");
assert.ok(mix.includes("</ul>") && mix.includes("<p>plain</p>"), "list/para boundary");

console.log(`OK — ${mods.length} modules, ${topicCount} topics, markdown parser passes ${"✓"}`);
