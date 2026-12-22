const sheetHeader =
  "Date,Employee Name,Clock In Time,Clock Out Time,Break Start Time,Break End Time,Break Hours Taken,Employee ID,Row";
const original =
  sheetHeader +
  "\n2027-01-21,Blair Avery,08:02,16:30,12:00,12:30,0.5,E402,2\n2027-01-21,Lee Taylor,09:00,17:00,12:00,12:30,0.5,E433,3\n2027-01-21,Charlie Fox,10:00,18:00,,,,E440,4\n2027-01-21,Alex Page,07:00,13:00,,,,,5\n2027-01-21,Hayden West,07:00,13:00,,,,E462,6\n2027-01-21,River Hart,07:00,13:00,,,,E482,7";
const config = {
  name: "Shift Contrast",
  slug: "shifts",
  rate: "",
  symbol: "calendar-clock",
  accent: "#3B59AF",
  category: "Shifts  /  Time card review",
  heading: "Trace time card changes",
  list: "Comparison queue",
  detail: "Original → Final",
  intro:
    "See changes to clock times and breaks. Verify every name-only candidate.",
  about:
    "Compare original and final time clock tabs from a Microsoft Shifts workbook. Surface edits, missing entries and multiple shifts for the same day. Exact IDs give stronger comparisons. Names alone always require review. No payroll amount is calculated and no time record is changed.",
  guide:
    "Open a trusted English Shifts XLSX workbook under 5 MB or supply two CSVs. Use YYYY-MM-DD dates and HH:mm or HH:mm:ss wall times. Include explicit ISO dates for next-day times. Ambiguous formats, nonpositive shifts and out-of-range breaks require manual review. The XLSX reader supports Original Time Clock Report and Final Time Clock Report with English headers, static cells and Excel 1900 dates. Exclude summary rows. Repeated daily entries need manual review. Supply stable Employee ID in both CSVs for stronger matching. Export includes source row numbers.",
  optional: ["Employee ID", "Row"],
  inputs: {
    Original: original,
    Final: original
      .replace("08:02", "07:50")
      .replace("09:00,17:00,12:00,12:30,0.5", "09:00,17:00,12:00,12:45,0.75")
      .replace("10:00,18:00", "10:00,18:15")
      .replace(/\n.*River Hart.*/, ""),
  },
  extra: () =>
    '<input hidden type="file" id="book" accept=".xlsx">' +
    button(
      "Read Shifts workbook",
      () => get("book").click(),
      "plain",
      "upload",
    ),
  bind: () =>
    (get("book").onchange = (e) =>
      guard(async () => {
        let file = e.target.files[0];
        if (!file) return;
        let parts = await readBook(file);
        parts.forEach((s, i) => (get("t" + i).value = s));
      })),
};
async function readBook(file) {
  ok(file.size <= 5000000, "Maximum XLSX size is 5 MB.");
  let z = await JSZip.loadAsync(file),
    left = 18000000;
  ok(Object.keys(z.files).length < 250, "Too many workbook entries.");
  async function xml(path) {
    let f = ok(z.file(path), "Missing workbook part " + path + ".");
    ok(
      f._data.uncompressedSize <= left,
      "Uncompressed workbook parts exceed 18 MB.",
    );
    let chunks = [],
      stream = f.internalStream("uint8array");
    await new Promise((resolve, reject) =>
      stream
        .on("data", (a) => {
          left -= a.length;
          if (left < 0) {
            stream.pause();
            reject(Error("Workbook exceeds the unpacking limit."));
          } else chunks.push(a);
        })
        .on("error", reject)
        .on("end", resolve)
        .resume(),
    );
    let raw = await new Blob(chunks).text();
    ok(!/<!DOCTYPE/i.test(raw), "Unsupported workbook document type.");
    let d = new DOMParser().parseFromString(raw, "application/xml");
    ok(!d.querySelector("parsererror"), "Malformed workbook XML.");
    return d;
  }
  const all = (d, k) => Array.from(d.getElementsByTagNameNS("*", k)),
    attr = (e, k) => e.getAttribute(k);
  let wb = await xml("xl/workbook.xml"),
    rels = await xml("xl/_rels/workbook.xml.rels");
  ok(
    !/^(true|1)$/i.test(all(wb, "workbookPr")[0]?.getAttribute("date1904")),
    "Excel 1904 dates are unsupported.",
  );
  let strings = z.file("xl/sharedStrings.xml")
    ? all(await xml("xl/sharedStrings.xml"), "si").map((r) => r.textContent)
    : [];
  let out = [];
  for (let name of ["Original", "Final"]) {
    let sh = ok(
      all(wb, "sheet").find(
        (e) => attr(e, "name") === name + " Time Clock Report",
      ),
      "Missing " + name + " Time Clock Report tab.",
    );
    let path = attr(
      ok(
        all(rels, "Relationship").find(
          (e) => attr(e, "Id") === attr(sh, "r:id"),
        ),
        "Missing sheet reference.",
      ),
      "Target",
    ).replace(/^\/?xl\//, "");
    ok(/^worksheets\/[\w-]+\.xml$/.test(path), "Unsupported worksheet path.");
    let sheet = await xml("xl/" + path),
      rows = all(sheet, "row");
    ok(rows.length <= 2050, "Too many time clock rows.");
    let indices,
      records = [],
      keys = sheetHeader.split(",").slice(0, 8);
    for (let r of rows) {
      let cells = {};
      for (let c of all(r, "c")) {
        const k = attr(c, "r").replace(/[0-9]/g, ""),
          t = attr(c, "t"),
          v = all(c, "v")[0]?.textContent ?? "";
        cells[k] = {
          v: (t === "s"
            ? ok(strings[+v] !== undefined, "Invalid text reference.") &&
              strings[+v]
            : t === "inlineStr"
              ? c.textContent
              : v
          ).trim(),
          numeric: !t || t === "n",
          invalid: t === "e" || all(c, "f").length,
        };
      }
      if (!indices) {
        let pairs = Object.entries(cells);
        let cols = keys.map(
          (k) =>
            pairs.find(([, c]) => c.v.toLowerCase() === k.toLowerCase())?.[0],
        );
        if (cols.slice(0, 7).every(Boolean)) indices = cols;
        else
          ok(
            +attr(r, "r") <= 12 && pairs.length < 6,
            "Unexpected row before headers. Check the report language.",
          );
        continue;
      }
      let values = indices.map((k, i) => {
        let c = cells[k];
        if (!c || !c.v) return "";
        ok(!c.invalid, "Use static values in row " + attr(r, "r") + ".");
        if (c.numeric && [0, 2, 3, 4, 5].includes(i)) {
          let n = Number(c.v);
          ok(isFinite(n) && n >= 0 && n < 100000, "Unexpected Excel date.");
          let iso = new Date(Math.round((n - 25569) * 86400000)).toISOString();
          return i === 0
            ? iso.slice(0, 10)
            : n < 1
              ? iso.slice(11, 19)
              : iso.slice(0, 19);
        }
        return c.v;
      });
      if (values.some(Boolean)) records.push([...values, attr(r, "r")]);
    }
    ok(indices, "No supported Shifts header found.");
    out.push(Papa.unparse([sheetHeader.split(","), ...records]));
  }
  return out;
}
// Local wall-clock values only. Bare times refer to the shift date. For a
// night shift the following day's date must be explicit, including breaks.
function checkClock(r) {
  function stamp(value) {
    const m =
      /^(?:(\d{4}-\d\d-\d\d)[T ])?([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(
        value,
      );
    if (!m) return NaN;
    const iso =
      (m[1] || r.Date) +
      "T" +
      m[2] +
      ":" +
      m[3] +
      ":" +
      (m[4] || "00") +
      ".000Z";
    const parsed = Date.parse(iso);
    return Number.isFinite(parsed) && new Date(parsed).toISOString() === iso
      ? parsed
      : NaN;
  }
  const start = stamp(r["Clock In Time"]),
    end = stamp(r["Clock Out Time"]);
  if (
    !/^\d{4}-\d\d-\d\d$/.test(r.Date) ||
    !(start < end) ||
    new Date(start).toISOString().slice(0, 10) !== r.Date
  ) {
    return "Check the shift date and clock order. For overnight work, include the next day's date.";
  }
  if (r["Break Start Time"] || r["Break End Time"]) {
    const from = stamp(r["Break Start Time"]),
      to = stamp(r["Break End Time"]);
    if (!(start <= from && from < to && to <= end))
      return "Check both break times and keep the break inside the shift.";
  }
  return "";
}

function build(a, b) {
  req([...a, ...b], "Employee Name|Date");
  let key = (r) =>
    JSON.stringify([
      r["Employee ID"] ? "id" : "name",
      r["Employee ID"] || r["Employee Name"],
      r.Date,
    ]);
  let old = by(a, key),
    now = by(b, key),
    cols = sheetHeader.split(",").slice(2, 7);
  let rows = [...new Set([...old.keys(), ...now.keys()])].map((k) => {
    let left = old.get(k) || [],
      right = now.get(k) || [],
      r = left[0] || right[0],
      x = left[0],
      y = right[0],
      single = left.length === 1 && right.length === 1;
    let changed = single ? cols.filter((c) => x[c] !== y[c]) : [];
    let issue = single ? checkClock(x) || checkClock(y) : "";
    let uncertain =
      !!issue ||
      !r["Employee ID"] ||
      !single ||
      x["Employee Name"] !== y["Employee Name"] ||
      [x, y].some(
        (t) => !t[cols[0]] || !t[cols[1]] || !!t[cols[2]] !== !!t[cols[3]],
      );
    let [state, tone] =
      !x || !y
        ? ["One side", "bad"]
        : uncertain
          ? ["Verify", "warn"]
          : changed.length
            ? ["Changed", "bad"]
            : ["Same fields", "good"];
    const refs = (l, source) =>
      l.map((t) => t.Row || source.indexOf(t) + 2).join(", ") || "Missing";
    const describe = (l, source) =>
      join(
        l,
        (t) =>
          head(
            "Row " +
              (t.Row || source.indexOf(t) + 2) +
              " · " +
              t["Employee Name"],
          ) + join(cols, (c) => line(c, t[c] || "—")),
      );
    const view = () =>
      line("Original rows", refs(left, a)) +
      line("Final rows", refs(right, b)) +
      (uncertain
        ? para(
            issue ||
              "Manual review required. Check identity, missing times and multiple shifts.",
          )
        : para("Compared by employee ID and shift date.")) +
      (single
        ? join(cols, (c) =>
            line(
              c,
              x[c] !== y[c]
                ? (x[c] || "—") + " → " + (y[c] || "—")
                : x[c] || "—",
            ),
          )
        : describe(left, a) + describe(right, b)) +
      para(
        "Only clock and break fields are compared. Totals and pay are outside this review.",
      );
    return row(
      k,
      r["Employee Name"],
      r.Date + "  ·  " + (r["Employee ID"] || "Name only"),
      single ? changed.length + (changed.length === 1 ? " edit" : " edits") : "Check rows",
      state,
      tone,
      view,
      {
        Name: r["Employee Name"],
        Date: r.Date,
        EmployeeID: r["Employee ID"],
        Status: state,
        ReviewReason: issue,
        OriginalRows: refs(left, a),
        FinalRows: refs(right, b),
        Differences: changed
          .map((c) => c + " " + x[c] + " → " + y[c])
          .join("\n"),
      },
    );
  });
  return {
    rows,
    intro: config.intro,
    stats: [
      [rows.length, "Day keys"],
      [rows.filter((r) => r.state === "Changed").length, "Changed"],
      [
        rows.filter((r) => ["Verify", "One side"].includes(r.state)).length,
        "Uncertain",
      ],
    ],
  };
}
