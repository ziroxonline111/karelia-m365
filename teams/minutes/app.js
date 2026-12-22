const config = {
  name: "Minute Ledger",
  slug: "minutes",
  rate: "",
  symbol: "timer",
  accent: "#6550A5",
  category: "Course operations  /  Attendance",
  heading: "Count connected minutes once",
  list: "Attendance register",
  detail: "Credited intervals",
  intro:
    "Merge reconnects, cut scheduled breaks and compare each learner with the course minimum.",
  about:
    "Course administrators can reconcile multiple attendance intervals against a roster and scheduled teaching blocks. Overlapping devices count once. Missing or unmatched identifiers stay visible. A time result describes connections only. A human must decide whether to issue a certificate.",
  guide:
    "Prepare three CSVs from your course data. Use a stable case-sensitive ID, never a display name. Enter UTC timestamps and one teaching block per continuous lesson, omitting breaks. Supply a separate join and leave for every connection. Do not use a summary first join and last leave as a substitute. Missing or invalid times flag the whole learner.",
  inputs: {
    Roster:
      "ID,Name,MinimumMinutes\nD408,Reese Morgan,90\nD412,Sam Ellis,90\nD430,Robin Cole,90\nD451,Jordan Lane,90\nD469,Jamie Blake,90\nD471,Drew Fields,90",
    Lessons:
      "Start,End\n2027-01-21T09:00Z,2027-01-21T10:00Z\n2027-01-21T10:15Z,2027-01-21T11:00Z",
    Connections:
      "ID,Join,Leave\nD408,2027-01-21T09:12Z,2027-01-21T09:55Z\nD408,2027-01-21T09:38Z,2027-01-21T10:55Z\nD412,2027-01-21T08:55Z,2027-01-21T11:05Z\nD430,2027-01-21T09:00Z,2027-01-21T10:55Z\nD451,2027-01-21T09:42Z,2027-01-21T11:05Z\nD469,2027-01-21T09:01Z,\nD471,2027-01-21T09:03Z,2027-01-21T11:00Z",
  },
};
function union(l) {
  let out = [];
  for (let [s, e] of l.sort((a, b) => a[0] - b[0])) {
    if (out.length && out.at(-1)[1] >= s)
      out.at(-1)[1] = Math.max(out.at(-1)[1], e);
    else out.push([s, e]);
  }
  return out;
}
function interval(s, e) {
  let x = when(s),
    y = when(e);
  ok(y > x, "End must be after start.");
  return [x, y];
}
function build(roster, slots, l) {
  req(roster, "ID|Name|MinimumMinutes");
  const people = unique(roster, (r) => r.ID),
    sessions = by(l, (r) => r.ID),
    blocks = union(slots.map((r) => interval(r.Start, r.End)));
  ok(blocks.length && roster.length, "Supply both a roster and lesson times.");
  let rows = [...new Set([...people.keys(), ...sessions.keys()])].map((id) => {
    let p = people.get(id)?.[0],
      records = sessions.get(id) || [],
      limit = p ? num(p.MinimumMinutes, 1) : null,
      valid = !!p && !!records.length,
      raw = [];
    for (let r of records) {
      try {
        raw.push(interval(r.Join, r.Leave));
      } catch {
        valid = false;
      }
    }
    let spans = union(raw),
      parts = [];
    for (let [s, e] of spans)
      for (let [a, b] of blocks)
        if (Math.min(e, b) > Math.max(s, a))
          parts.push([Math.max(s, a), Math.min(e, b)]);
    let mins = Math.floor(parts.reduce((n, [a, b]) => n + b - a, 0) / 60000),
      [state, tone] = !valid
        ? ["Check data", "warn"]
        : mins >= limit
          ? ["Time met", "good"]
          : ["Below time", "bad"];
    const fmt = (t) => new Date(t).toISOString().slice(0, 19).replace("T", " "),
      summary = parts.map(([s, e]) => fmt(s) + " – " + fmt(e));
    let view = () =>
      line("Roster ID", id || "Missing") +
      line("Required", limit ? limit + " min" : "Unknown") +
      line("Counted", valid ? mins + " min" : "Unverified") +
      (valid
        ? '<progress value="' +
          Math.min(mins, limit) +
          '" max="' +
          limit +
          '"></progress>'
        : para("Check the ID and every timestamp before making a decision.")) +
      head("Counted intervals · UTC") +
      (valid ? join(summary, (x) => para(x)) : "") +
      head("Original connections") +
      join(records, (r) => para(r.Join + " → " + (r.Leave || "Missing exit"))) +
      para("Connection time alone cannot establish participation.");
    return row(
      id,
      p?.Name || "Unmatched connection",
      id + "  ·  " + records.length + (records.length === 1 ? " connection" : " connections"),
      valid ? mins + " / " + limit + " min" : "Unverified",
      state,
      tone,
      view,
      {
        ID: id,
        Name: p?.Name || "",
        Minutes: valid ? mins : "",
        Minimum: limit,
        Status: state,
        CreditedUTC: valid ? summary.join("\n") : "",
      },
    );
  });
  return {
    rows,
    intro: config.intro,
    stats: [
      [roster.length, "Learners"],
      [rows.filter((r) => r.tone === "good").length, "Time met"],
      [rows.filter((r) => r.tone !== "good").length, "Review"],
    ],
  };
}
