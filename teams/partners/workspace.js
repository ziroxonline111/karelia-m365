"use strict";
const $ = (s) => document.querySelector(s),
  get = (id) => document.getElementById(id),
  val = (id) => get(id).value.trim(),
  esc = (s) =>
    String(s ?? "").replace(/[<>&"']/g, (x) => "&#" + x.charCodeAt(0) + ";");
const join = (l, fn) => l.map(fn).join(""),
  icon = (n) => icons[n],
  tag = (s, type = "") =>
    '<span class="tag ' + type + '">' + esc(s) + "</span>";
function ok(x, msg) {
  if (!x) throw Error(msg);
  return x;
}
const by = (l, f) => {
  let m = new Map();
  for (let r of l) {
    let k = f(r);
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(r);
  }
  return m;
};
function unique(l, f) {
  let m = by(l, f);
  for (let [k, v] of m)
    ok(v.length === 1, 'Duplicate key "' + k + '". Use one row per key.');
  return m;
}
const req = (list, cols) =>
  list.forEach((r, i) =>
    cols
      .split("|")
      .forEach((k) => ok(r[k], "Missing " + k + " in record " + (i + 1))),
  );
function num(s, min = 0, max = 999999) {
  ok(
    /^\d+$/.test(s) && +s >= min && +s <= max,
    "Expected a whole number from " + min + " to " + max + ".",
  );
  return +s;
}
function when(s) {
  ok(
    /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?Z$/.test(s) &&
      isFinite(Date.parse(s)) &&
      new Date(s).toISOString().slice(0, 16) === s.slice(0, 16),
    'Use a valid UTC time like 2027-01-21T09:00Z. Found "' + s + '".',
  );
  return Date.parse(s);
}
const utc = (t) =>
  new Date(t).toISOString().replace("T", " ").slice(0, 16) + " UTC";
const para = (t) => "<p>" + esc(t) + "</p>",
  head = (t) => "<h3>" + esc(t) + "</h3>",
  line = (k, v) =>
    '<div class="line"><span>' + esc(k) + "</span><b>" + esc(v) + "</b></div>";
const field = (k, id, x = "", t = "text") =>
  "<label>" +
  esc(k) +
  (t === "area"
    ? '<textarea id="' + id + '">' + esc(x) + "</textarea>"
    : '<input id="' +
      id +
      '" type="' +
      t +
      '" ' +
      (t === "file" ? "" : 'value="' + esc(x) + '"') +
      ">") +
  "</label>";
const select = (k, id, opts, v) =>
  "<label>" +
  esc(k) +
  '<select id="' +
  id +
  '">' +
  join(
    opts,
    (x) =>
      "<option " + (x === v ? "selected" : "") + ">" + esc(x) + "</option>",
  ) +
  "</select></label>";
const check = (id, k, c) =>
  '<label class="check"><input type="checkbox" id="' +
  id +
  '" ' +
  (c ? "checked" : "") +
  ">" +
  esc(k) +
  "</label>";
const csv = (arr) =>
  Papa.unparse(arr, {
    escapeFormulae: /^[\s\u0000-\u0020]*[=+\-@＝＋－＠]|^[\r\t]/,
  });
function save(name, text, type = "text/plain") {
  if (
    (self !== top || location.search.includes("inTeams=1")) &&
    !get("dialog").open
  ) {
    popup(
      "Save " + name,
      para(
        "If your client blocks downloads, select the entire text below and save it as a UTF-8 file in an approved location. A workspace contains all imported records and may be sensitive.",
      ) +
        '<textarea id="copytext" aria-label="Export text" readonly>' +
        esc(text) +
        "</textarea>" +
        button(
          "Select text",
          () => {
            get("copytext").focus();
            get("copytext").select();
          },
          "plain",
        ) +
        button("Download file", () => downloadFile(name, text, type)),
    );
    return;
  }
  downloadFile(name, text, type);
}
function downloadFile(name, text, type) {
  const a = document.createElement("a");
  a.download = name;
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
const report = (arr, file = config.slug) => {
  ok(arr.length, "There are no rows to export.");
  save(file + ".csv", "\ufeff" + csv(arr), "text/csv;charset=utf-8");
};
function parse(text, i) {
  ok(
    typeof text === "string" && text.length < 2000000 && !text.includes("\0"),
    "Use a UTF-8 table under 2 MB.",
  );
  let first = text.trimStart().split(/[\r\n]/)[0],
    delimiter = first.includes("\t")
      ? "\t"
      : first.includes(";") && !first.includes(",")
        ? ";"
        : ",";
  let p = Papa.parse(text.replace(/^\ufeff/, ""), {
    delimiter,
    skipEmptyLines: "greedy",
  });
  ok(
    !p.errors.length && p.data.length && p.data.length <= 2001,
    "Check quotes and row count. Include a header and at most 2,000 records.",
  );
  const normalize = (x) => x.toLowerCase().replace(/[\s_-]/g, ""),
    headers = p.data.shift().map(normalize),
    keys = Object.keys(config.inputs),
    cols = config.inputs[keys[i]].split("\n")[0].split(",");
  ok(
    new Set(headers).size === headers.length && headers.every(Boolean),
    "Column headings must be unique and nonempty.",
  );
  let indices = cols.map((k) => {
    const idx = headers.indexOf(normalize(k));
    ok(
      idx >= 0 || config.optional?.includes(k),
      'Missing column "' + k + '" in ' + keys[i] + ".",
    );
    return idx;
  });
  return p.data.map((a, j) => {
    ok(
      a.length === headers.length,
      "Check the column count in " + keys[i] + ", record " + (j + 1) + ".",
    );
    return Object.fromEntries(
      cols.map((k, x) => [k, (a[indices[x]] ?? "").trim()]),
    );
  });
}
let tables,
  data,
  selected,
  handlers = [],
  filter = "",
  query = "",
  page = 0,
  demo = true,
  dirty = false;
function button(t, f, kind = "primary", sym = "") {
  let i = handlers.push(f) - 1;
  return (
    '<button class="' +
    kind +
    '" data-f="' +
    i +
    '">' +
    (sym ? icon(sym) : "") +
    esc(t) +
    "</button>"
  );
}
function popup(t, s) {
  get("dialog").innerHTML =
    '<div class="bar"><h2>' +
    esc(t) +
    "</h2>" +
    button("Close", () => get("dialog").close(), "plain", "x") +
    '</div><div id="body">' +
    s +
    '</div><div role="alert" id="err"></div>';
  if (!get("dialog").open) get("dialog").showModal();
}
function tell(msg) {
  get("note").textContent = msg;
  clearTimeout(tell.id);
  tell.id = setTimeout(() => (get("note").textContent = ""), 6000);
}
async function guard(fn) {
  try {
    if (get("err")) get("err").textContent = "";
    await fn();
  } catch (e) {
    if (get("dialog").open) get("err").textContent = e.message;
    else tell(e.message);
  }
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("button[data-f]");
  if (b) {
    const fn = handlers[+b.dataset.f];
    b.disabled = true;
    guard(fn).finally(() => (b.disabled = false));
  }
});
function row(id, title, detail, metric, state, tone, view, record) {
  return { id, title, detail, metric, state, tone, view, record };
}
function loadTables(raw, isDemo = false) {
  const next = raw.map(parse);
  ok(
    raw.length === Object.keys(config.inputs).length,
    "Wrong number of tables.",
  );
  data = build(...next);
  tables = next;
  selected = null;
  filter = query = "";
  page = 0;
  demo = isDemo;
  dirty = false;
  render();
}
function edit(fn, id = selected) {
  const next = structuredClone(tables);
  fn(...next);
  ok(
    next.every((l) => l.length <= 2000),
    "A table cannot exceed 2,000 rows.",
  );
  serialize(next);
  data = build(...next);
  tables = next;
  dirty = true;
  window.__fileSaved = false;
  selected = id;
  filter = query = "";
  page = Math.max(0, Math.floor(data.rows.findIndex((r) => r.id === id) / 10));
  render();
}
function serialize(ts) {
  let result = ts.map((l, i) =>
    l.length ? Papa.unparse(l) : Object.values(config.inputs)[i].split("\n")[0],
  );
  ok(
    result.every((s) => s.length < 2000000),
    "An edited table exceeds the 2 MB text limit. Split it into smaller batches.",
  );
  return result;
}
function workspace() {
  let content = JSON.stringify({
    app: config.slug,
    version: 1,
    demo,
    tables: serialize(tables),
  });
  ok(
    new Blob([content]).size < 20000000,
    "Workspace exceeds 20 MB. Use smaller tables.",
  );
  save(config.slug + "-work.json", content, "application/json");
  window.__fileSaved = true;
}
function restoreData(text) {
  let w = JSON.parse(text);
  ok(
    w?.app === config.slug && w.version === 1 && Array.isArray(w.tables),
    "Select a matching workspace.",
  );
  loadTables(w.tables, !!w.demo);
}
function pasteWorkspace() {
  popup(
    "Paste workspace JSON",
    para(
      "This replaces the entire open session. Use only a trusted workspace.",
    ) +
      '<textarea id="json" aria-label="Workspace JSON"></textarea>' +
      button("Load workspace", () => restoreData(val("json"))),
  );
}
const samples = () => Object.values(config.inputs);
function importPanel() {
  let keys = Object.keys(config.inputs);
  popup(
    "Import & edit",
    para(config.guide) +
      '<div class="actions">' +
      button(
        "Use examples",
        () => samples().forEach((s, i) => (get("t" + i).value = s)),
        "plain",
      ) +
      button(
        "Headers only",
        () =>
          samples().forEach(
            (s, i) => (get("t" + i).value = s.split("\n")[0] + "\n"),
          ),
        "plain",
      ) +
      button(
        "Restore workspace",
        () => get("restore").click(),
        "plain",
        "folder",
      ) +
      button("Paste workspace", pasteWorkspace, "plain") +
      '<input type="file" id="restore" accept=".json" hidden></div>' +
      (config.extra?.() || "") +
      join(
        keys,
        (k, i) =>
          '<div class="bar"><h3>' +
          esc(k) +
          "</h3><div>" +
          button(
            "Sample CSV",
            () =>
              save(
                config.slug + "-" + (i + 1) + ".csv",
                samples()[i],
                "text/csv",
              ),
            "link",
          ) +
          button("Open file", () => get("u" + i).click(), "link", "upload") +
          '</div></div><input hidden type="file" accept=".csv,.tsv,.txt" id="u' +
          i +
          '"><textarea spellcheck="false" aria-label="' +
          esc(k) +
          '" id="t' +
          i +
          '">' +
          esc(
            demo && !dirty
              ? samples()[i]
              : tables[i].length
                ? Papa.unparse(tables[i])
                : samples()[i].split("\n")[0],
          ) +
          "</textarea>",
      ) +
      para(
        "Paste comma, tab or semicolon separated data. Check every table before replacing the current session. Save a workspace first if you need to return to it.",
      ) +
      button(
        "Apply tables",
        () => {
          let raw = keys.map((k, i) => get("t" + i).value);
          loadTables(
            raw,
            raw.every((x, i) => x === samples()[i]),
          );
        },
        "primary",
        "check",
      ),
  );
  keys.forEach(
    (k, i) =>
      (get("u" + i).onchange = (e) =>
        guard(async () => {
          let f = e.target.files[0];
          if (!f) return;
          ok(f.size <= 2000000, "Maximum file size is 2 MB.");
          get("t" + i).value = new TextDecoder("utf-8", { fatal: true }).decode(
            await f.arrayBuffer(),
          );
        })),
  );
  get("restore").onchange = (e) =>
    guard(async () => {
      let f = e.target.files[0];
      if (!f) return;
      ok(f.size < 20000000, "Workspace is too large.");
      restoreData(await f.text());
    });
  config.bind?.();
}
function render() {
  get("dialog").close();
  handlers = [];
  const rows = data.rows;
  get("main").innerHTML =
    '<header><div class="brand"><img alt="" src="color.png">' +
    esc(config.name) +
    "</div><nav>" +
    button("Import & edit", importPanel, "plain", "upload") +
    button(
      "Export CSV",
      () => report(rows.map((r) => r.record)),
      "primary",
      "download",
    ) +
    button("Guide", guide, "plain", "help") +
    '</nav></header><section class="summary"><div><div class="over">' +
    esc(config.category) +
    "</div><h1>" +
    esc(config.heading) +
    "</h1><p>" +
    esc(data.intro) +
    '</p></div><div class="stats">' +
    join(
      data.stats,
      ([n, l]) =>
        "<div><strong>" + esc(n) + "</strong><span>" + esc(l) + "</span></div>",
    ) +
    '</div></section><div class="tools"><div>' +
    button("Save workspace", workspace, "link", "save") +
    tag(demo ? "Example data" : "Session data", demo ? "sample" : "good") +
    "</div><div>" +
    (data.buttons?.() || "") +
    '</div></div><div class="layout"><section class="pane"><div class="bar controls"><h2>' +
    esc(config.list) +
    '</h2><div><label class="search">' +
    icon("search") +
    '<input id="query" type="search" placeholder="Search" aria-label="Search rows" value="' +
    esc(query) +
    '"></label><select aria-label="Filter by status" id="filter"><option value="">All statuses</option>' +
    join(
      [...new Set(rows.map((r) => r.state))],
      (s) =>
        "<option " +
        (s === filter ? "selected" : "") +
        ">" +
        esc(s) +
        "</option>",
    ) +
    '</select></div></div><div id="rows"></div></section><aside class="pane" id="view"></aside></div><footer><span id="host">' +
    esc(host) +
    "</span><span>Changes stay in this tab. Save a workspace before leaving.</span></footer>";
  let count = handlers.length;
  function refresh() {
    handlers.length = count;
    let list = rows.filter(
      (r) =>
        (!filter || r.state === filter) &&
        [r.title, r.detail, r.metric, r.state]
          .join(" ")
          .toLowerCase()
          .includes(query.toLowerCase()),
    );
    const size = 10;
    if (page * size >= list.length) page = 0;
    let visible = list.slice(page * size, (page + 1) * size);
    let current = visible.find((r) => r.id === selected) || visible[0];
    selected = current?.id;
    get("rows").innerHTML =
      join(visible, (r) => {
        let i =
          handlers.push(() => {
            selected = r.id;
            refresh();
            if (innerWidth < 900)
              get("view").scrollIntoView({ behavior: "smooth" });
          }) - 1;
        return (
          '<button data-f="' +
          i +
          '" class="entry ' +
          (current === r ? "active" : "") +
          '" aria-pressed="' +
          (current === r) +
          '"><span class="entrytext"><strong>' +
          esc(r.title) +
          "</strong><small>" +
          esc(r.detail) +
          "</small></span><b>" +
          esc(r.metric) +
          "</b>" +
          tag(r.state, r.tone) +
          icon("next") +
          "</button>"
        );
      }) +
      (list.length ? "" : '<p class="empty">No records match this view.</p>') +
      '<div class="pages"><small>' +
      list.length +
      (list.length === 1 ? " record" : " records") + "</small>" +
      (page
        ? button(
            "Previous",
            () => {
              page--;
              refresh();
            },
            "link",
          )
        : "") +
      ((page + 1) * size < list.length
        ? button(
            "Next",
            () => {
              page++;
              refresh();
            },
            "link",
          )
        : "") +
      "</div>";
    get("view").innerHTML = current
      ? '<div class="bar">' +
        tag(current.state, current.tone) +
        "<small>" +
        esc(config.detail) +
        "</small></div><h2>" +
        esc(current.title) +
        "</h2>" +
        current.view()
      : para("Choose a record to see details.");
  }
  get("query").oninput = (e) => {
    query = e.target.value;
    page = 0;
    refresh();
  };
  get("filter").onchange = (e) => {
    filter = e.target.value;
    page = 0;
    refresh();
  };
  refresh();
}
function guide() {
  popup(
    config.name,
    para(config.about) +
      head("Prepare your data") +
      para(config.guide) +
      head("Working locally") +
      para(
        "Use Import & edit to paste rows or open UTF-8 CSV files. Your data stays in page memory. Save workspace exports a plain JSON copy of the input tables and changes. Restore it from Import & edit. Protect each download as carefully as the original data.",
      ) +
      para(
        "Export CSV includes the entire report, even when filtered. Spreadsheet formula prefixes are escaped. No messages are sent. There is no shared storage or automatic update from Teams.",
      ) +
      button("Import & edit", importPanel),
  );
}
let host = "Standalone preview";
async function start() {
  loadTables(samples(), true);
  if (location.protocol === "file:" && self === top) {
    window.addEventListener("beforeunload", (event) => {
      if (dirty && !demo && !window.__fileSaved) {
        event.preventDefault();
        event.returnValue = true;
      }
    });
  }
  if (self !== top || location.search.includes("inTeams=1")) {
    try {
      await new Promise((resolve, reject) => {
        let script = document.createElement("script");
        script.onload = resolve;
        script.onerror = reject;
        script.src = "vendor/TeamsJS.js";
        document.head.appendChild(script);
      });
      let a = microsoftTeams.app;
      await a.initialize();
      let ctx = await a.getContext();
      function theme(t) {
        document.documentElement.dataset.theme = t;
      }
      theme(ctx.app.theme);
      a.registerOnThemeChangeHandler(theme);
      host = "Connected to " + ctx.app.host.name;
      a.notifySuccess();
    } catch (e) {
      host = "Host unavailable · Standalone tools only";
    }
    get("host").textContent = host;
  }
  config.launch?.();
}
start();
