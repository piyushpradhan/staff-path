/* Staff Path — client-side learning app. No build, no deps. State in localStorage. */
(function () {
  "use strict";

  const STORE_KEY = "staffpath.done.v1";
  const modules = CURRICULUM.modules;

  // Flatten topics into a linear order for prev/next + lookups.
  const flat = [];
  const byId = {};
  modules.forEach((m) => m.topics.forEach((t) => {
    const ref = { m, t, key: m.id + "/" + t.id };
    flat.push(ref);
    byId[ref.key] = ref;
  }));

  // ---------- progress state ----------
  let done = loadDone();
  function loadDone() {
    try { return new Set(JSON.parse(localStorage.getItem(STORE_KEY) || "[]")); }
    catch { return new Set(); }
  }
  function saveDone() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify([...done])); } catch {}
  }
  const isDone = (key) => done.has(key);
  function setDone(key, val) {
    if (val) done.add(key); else done.delete(key);
    saveDone();
    refreshProgressUI();
  }
  const moduleDone = (m) => m.topics.filter((t) => isDone(m.id + "/" + t.id)).length;

  // ---------- markdown (shared with md.js, also unit-tested in Node) ----------
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const inline = window.mdInline;
  const md = window.mdRender;

  // ---------- DOM refs ----------
  const sidebar = document.getElementById("sidebar");
  const content = document.getElementById("content");
  const search = document.getElementById("search");
  const overallFill = document.getElementById("overallFill");
  const overallPct = document.getElementById("overallPct");
  const menuBtn = document.getElementById("menuBtn");

  // ---------- sidebar ----------
  function buildSidebar() {
    sidebar.innerHTML = "";
    modules.forEach((m) => {
      const wrap = document.createElement("div");
      wrap.className = "mod"; wrap.dataset.mod = m.id;
      const head = document.createElement("button");
      head.className = "mod-head";
      head.innerHTML =
        '<span class="caret">▶</span><span class="m-icon">' + m.icon + '</span>' +
        '<span class="m-title">' + esc(m.title) + '</span>' +
        '<span class="m-count" data-count>' + moduleDone(m) + "/" + m.topics.length + "</span>";
      head.addEventListener("click", () => wrap.classList.toggle("open"));
      wrap.appendChild(head);

      const topics = document.createElement("div");
      topics.className = "mod-topics";
      m.topics.forEach((t) => {
        const key = m.id + "/" + t.id;
        const b = document.createElement("button");
        b.className = "t-link"; b.dataset.key = key;
        b.innerHTML = '<span class="dot"></span><span class="t-text">' + esc(t.title) + "</span>";
        b.addEventListener("click", () => { location.hash = key; });
        topics.appendChild(b);
      });
      wrap.appendChild(topics);
      sidebar.appendChild(wrap);
    });
    const foot = document.createElement("div");
    foot.className = "sidebar-foot";
    foot.innerHTML = modules.length + " modules · " + flat.length +
      " topics<br/>Progress saved in this browser.";
    sidebar.appendChild(foot);
    refreshProgressUI();
  }

  function refreshProgressUI() {
    // sidebar dots + counts
    document.querySelectorAll(".t-link").forEach((el) => {
      el.classList.toggle("done", isDone(el.dataset.key));
    });
    modules.forEach((m) => {
      const c = sidebar.querySelector('.mod[data-mod="' + m.id + '"] [data-count]');
      if (c) c.textContent = moduleDone(m) + "/" + m.topics.length;
    });
    // overall
    const pct = Math.round((done.size / flat.length) * 100);
    overallFill.style.width = pct + "%";
    overallPct.textContent = pct + "%";
    // module cards if on home
    document.querySelectorAll(".mod-card[data-mod]").forEach((card) => {
      const m = modules.find((x) => x.id === card.dataset.mod);
      const d = moduleDone(m);
      const fill = card.querySelector(".mc-bar span");
      const meta = card.querySelector(".mc-count");
      if (fill) fill.style.width = Math.round((d / m.topics.length) * 100) + "%";
      if (meta) meta.textContent = d + "/" + m.topics.length + " done";
    });
  }

  function setActive(key) {
    document.querySelectorAll(".t-link").forEach((el) => el.classList.toggle("active", el.dataset.key === key));
    if (key && byId[key]) {
      const wrap = sidebar.querySelector('.mod[data-mod="' + byId[key].m.id + '"]');
      if (wrap) wrap.classList.add("open");
      const link = sidebar.querySelector('.t-link[data-key="' + CSS.escape(key) + '"]');
      if (link) link.scrollIntoView({ block: "nearest" });
    }
  }

  // ---------- views ----------
  function renderHome() {
    setActive(null);
    const totalPct = Math.round((done.size / flat.length) * 100);
    let cards = modules.map((m, idx) => {
      const d = moduleDone(m);
      return (
        '<button class="mod-card" data-mod="' + m.id + '">' +
        '<div class="mc-icon">' + m.icon + "</div>" +
        '<div class="mc-title">' + (idx + 1) + ". " + esc(m.title) + "</div>" +
        '<div class="mc-sum">' + esc(m.summary) + "</div>" +
        '<div class="mc-bar"><span style="width:' + Math.round((d / m.topics.length) * 100) + '%"></span></div>' +
        '<div class="mc-meta"><span class="mc-count">' + d + "/" + m.topics.length + " done</span><span>→</span></div>" +
        "</button>"
      );
    }).join("");
    content.innerHTML =
      '<div class="home-hero">' +
      "<h1>The Staff Engineer Path</h1>" +
      "<p>A focused, end-to-end curriculum to grow from a strong SDE 2 into a Staff Engineer — system design, distributed systems, reliability, security, new languages, and the technical-leadership craft. Dense by design: every topic is the signal without the padding. You're at <strong>" + totalPct + "%</strong>.</p>" +
      "</div>" +
      '<div class="mod-grid">' + cards + "</div>";
    content.querySelectorAll(".mod-card").forEach((card) => {
      card.addEventListener("click", () => {
        const m = modules.find((x) => x.id === card.dataset.mod);
        location.hash = m.id + "/" + m.topics[0].id;
      });
    });
    refreshProgressUI();
    content.focus();
  }

  function renderTopic(key) {
    const ref = byId[key];
    if (!ref) return renderHome();
    const { m, t } = ref;
    const idx = flat.findIndex((x) => x.key === key);
    const prev = flat[idx - 1], next = flat[idx + 1];
    const doneNow = isDone(key);

    let html =
      '<div class="crumbs"><a href="#" class="crumb-home">Home</a><span class="sep">/</span>' +
      "<span>" + m.icon + " " + esc(m.title) + "</span></div>" +
      '<h1 class="topic-h1">' + esc(t.title) + "</h1>" +
      (t.tl ? '<p class="tl">' + inline(t.tl) + "</p>" : "") +
      '<div class="prose">' + md(t.body) + "</div>";

    if (t.staff) {
      html +=
        '<div class="staff"><div class="staff-label">▲ At the staff level</div>' +
        "<p>" + inline(t.staff) + "</p></div>";
    }

    html +=
      '<div class="topic-foot">' +
      '<button class="btn btn-done' + (doneNow ? " is-done" : "") + '" id="doneBtn">' +
      (doneNow ? "✓ Completed" : "Mark complete") + "</button>" +
      '<div class="spacer"></div>' +
      (prev ? '<button class="btn btn-nav" data-go="' + prev.key + '">← Prev</button>'
            : '<button class="btn btn-nav" disabled>← Prev</button>') +
      (next ? '<button class="btn btn-nav" data-go="' + next.key + '">Next →</button>'
            : '<button class="btn btn-nav" disabled>Next →</button>') +
      "</div>";

    content.innerHTML = html;
    content.scrollTop = 0;
    window.scrollTo(0, 0);

    content.querySelector(".crumb-home").addEventListener("click", (e) => { e.preventDefault(); location.hash = ""; });
    const doneBtn = content.querySelector("#doneBtn");
    doneBtn.addEventListener("click", () => {
      const nv = !isDone(key);
      setDone(key, nv);
      doneBtn.classList.toggle("is-done", nv);
      doneBtn.textContent = nv ? "✓ Completed" : "Mark complete";
      if (nv && next) setTimeout(() => { location.hash = next.key; }, 250);
    });
    content.querySelectorAll("[data-go]").forEach((b) =>
      b.addEventListener("click", () => { location.hash = b.dataset.go; }));

    setActive(key);
    closeMobileSidebar();
  }

  // ---------- search ----------
  function renderSearch(q) {
    const needle = q.toLowerCase();
    const hits = [];
    flat.forEach((ref) => {
      const hay = (ref.t.title + " " + (ref.t.tl || "") + " " + ref.t.body).toLowerCase();
      const pos = hay.indexOf(needle);
      if (pos >= 0) {
        const raw = (ref.t.tl || ref.t.body).replace(/[#*`>\-]/g, " ").replace(/\s+/g, " ").trim();
        hits.push({ ref, snip: raw.slice(0, 150) });
      }
    });
    setActive(null);
    if (!hits.length) {
      content.innerHTML = '<div class="empty">No topics match “' + esc(q) + "”.</div>";
      return;
    }
    content.innerHTML =
      "<h1 class='topic-h1'>Search</h1><p class='tl'>" + hits.length + " result" + (hits.length > 1 ? "s" : "") + " for “" + esc(q) + "”</p>" +
      '<div class="search-results">' + hits.map((h) =>
        '<button class="sr-item" data-go="' + h.ref.key + '">' +
        '<div class="sr-mod">' + h.ref.m.icon + " " + esc(h.ref.m.title) + "</div>" +
        '<div class="sr-title">' + esc(h.ref.t.title) + "</div>" +
        '<div class="sr-snip">' + esc(h.snip) + "…</div></button>"
      ).join("") + "</div>";
    content.querySelectorAll("[data-go]").forEach((b) =>
      b.addEventListener("click", () => { search.value = ""; location.hash = b.dataset.go; }));
  }

  // ---------- routing ----------
  function route() {
    const q = search.value.trim();
    if (q.length >= 2) return renderSearch(q);
    const hash = decodeURIComponent(location.hash.replace(/^#/, ""));
    if (!hash) return renderHome();
    if (byId[hash]) return renderTopic(hash);
    // hash is a module id alone → first topic
    const m = modules.find((x) => x.id === hash);
    if (m) { location.hash = m.id + "/" + m.topics[0].id; return; }
    renderHome();
  }

  // ---------- mobile sidebar ----------
  function closeMobileSidebar() { sidebar.classList.remove("show"); }
  menuBtn.addEventListener("click", () => sidebar.classList.toggle("show"));

  // ---------- events ----------
  let searchTimer;
  search.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(route, 120);
  });
  search.addEventListener("keydown", (e) => { if (e.key === "Escape") { search.value = ""; route(); search.blur(); } });
  window.addEventListener("hashchange", () => { if (search.value) { search.value = ""; } route(); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "/" && document.activeElement !== search) { e.preventDefault(); search.focus(); }
    if (e.target === search) return;
    const cur = decodeURIComponent(location.hash.replace(/^#/, ""));
    const idx = flat.findIndex((x) => x.key === cur);
    if (idx < 0) return;
    if (e.key === "j" || e.key === "ArrowRight") { if (flat[idx + 1]) location.hash = flat[idx + 1].key; }
    if (e.key === "k" || e.key === "ArrowLeft") { if (flat[idx - 1]) location.hash = flat[idx - 1].key; }
  });

  buildSidebar();
  route();
})();
