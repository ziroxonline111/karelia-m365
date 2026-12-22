const config = {
  name: "Call Window",
  slug: "calls",
  rate: "",
  symbol: "phone-call",
  accent: "#A5414C",
  category: "Voice operations  /  Holiday schedules",
  heading: "Test each change of greeting",
  list: "Call sheet",
  detail: "Manual call test",
  intro:
    "Check the actual greeting before, during and after each local closure.",
  about:
    "Voice operations teams can create a manual holiday test sheet with branch time zones, expected routing and three call windows. Log what a caller heard and export deviations for the customer. The app does not place calls or change Teams Phone settings.",
  guide:
    "Enter one closure per site using YYYY-MM-DDTHH:mm in an IANA time zone. Ambiguous or skipped local minutes are rejected. Test during the ten minutes before closing, any time during the closure and the ten minutes after reopening. Enter actual call times in UTC. Out-of-window results remain flagged. Outcomes are selected manually.",
  optional: ["Before", "During", "After"],
  inputs: {
    Closures:
      "Site,Number,Zone,Close,Reopen,Normal,Holiday,Before,During,After\nHarbour,+1 202 555 0102,America/New_York,2025-12-24T14:00,2025-12-26T09:00,Sales queue,English closure message then voicemail,,,\nKingsway,+44 20 7946 0101,Europe/London,2025-12-24T17:00,2025-12-26T09:00,Welcome menu,Holiday announcement,,,\nPine Hill,+1 415 555 0103,America/Los_Angeles,2025-12-24T12:00,2025-12-26T09:00,Service desk,Forward to central office,,,",
  },
};
function localMinute(t, z) {
  ok(
    /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(t) &&
      /^[A-Za-z_]+(\/[A-Za-z_+-]+)*$/.test(z),
    "Use an IANA time zone and local YYYY-MM-DDTHH:mm.",
  );
  return temporal.Temporal.ZonedDateTime.from(t + "[" + z + "]", {
    disambiguation: "reject",
  }).epochMilliseconds;
}
function build(l) {
  req(l, "Site|Number|Zone|Close|Reopen|Normal|Holiday");
  unique(l, (x) => x.Site);
  let tasks = l.flatMap((r, i) => {
    let s = localMinute(r.Close, r.Zone),
      e = localMinute(r.Reopen, r.Zone);
    ok(e > s, "Reopening must follow closing.");
    return [
      ["Before", s - 600000, s],
      ["During", s, e],
      ["After", e, e + 600000],
    ].map(([stage, start, end]) => {
      let log = r[stage] ? JSON.parse(r[stage]) : null,
        expected = stage === "During" ? r.Holiday : r.Normal;
      if (log)
        ok(
          Array.isArray(log) &&
            log.length === 4 &&
            log.every((t) => typeof t === "string" && t.trim()) &&
            ["Match", "Mismatch"].includes(log[0]) &&
            when(log[1]) <= Date.now(),
          "Check the outcome, tester, notes and actual call time.",
        );
      let [state, tone] = !log
        ? ["Pending", "warn"]
        : when(log[1]) < start || when(log[1]) >= end
          ? ["Outside time", "bad"]
          : log[0] === "Match"
            ? ["Matched", "good"]
            : ["Mismatch", "bad"];
      const view = () =>
        line("Call", r.Number) +
        line("Stage", stage) +
        line("Starts", utc(start)) +
        line("Ends before", utc(end)) +
        head("Expected response") +
        para(expected) +
        field("Tested by", "who", log?.[2]) +
        field(
          "Actual UTC time",
          "at",
          log?.[1] || new Date().toISOString().slice(0, 16) + "Z",
        ) +
        field("What did you hear?", "heard", log?.[3]) +
        select("Outcome", "result", ["Mismatch", "Match"], log?.[0]) +
        button("Save test", () =>
          edit(
            (list) =>
              (list[i][stage] = JSON.stringify([
                val("result"),
                val("at"),
                val("who"),
                val("heard"),
              ])),
          ),
        );
      let local = new Intl.DateTimeFormat("en-GB", {
        timeZone: r.Zone,
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      }).format(start);
      return {
        start,
        item: row(
          i + stage,
          r.Site + "  /  " + stage,
          r.Zone + "  ·  " + local,
          utc(start).slice(11),
          state,
          tone,
          view,
          {
            Site: r.Site,
            Number: r.Number,
            Stage: stage,
            FromUTC: utc(start),
            UntilUTC: utc(end),
            Expected: expected,
            Tester: log?.[2],
            Observed: log?.[3],
            ActualUTC: log?.[1],
            Outcome: log?.[0],
            Status: state,
          },
        ),
      };
    });
  });
  let rows = tasks.sort((a, b) => a.start - b.start).map((r) => r.item);
  return {
    rows,
    intro: config.intro,
    stats: [
      [l.length, "Sites"],
      [rows.filter((r) => r.tone === "warn").length, "Pending"],
      [rows.filter((r) => r.tone === "bad").length, "Exceptions"],
    ],
  };
}
