const config = {
  name: "Closing Log",
  slug: "closing",
  rate: "",
  symbol: "list-checks",
  accent: "#0A7057",
  category: "Rental operations  /  Daily returns",
  heading: "Find missing closeouts",
  list: "Expected checks",
  detail: "Dated closeout",
  intro:
    "Compare opening days with submitted checks, keeping late entries visible.",
  about:
    "Rental operations teams can audit each expected evening return check independently. Compare depot schedules with recorded receipt timestamps, account for one-off closures and distinguish missing records from late submissions. Each card belongs to a specific date in your personal tab. There are no scheduled messages or channel posts.",
  guide:
    "Use a date range up to 62 days, UTC deadlines and ISO weekday digits from 1 for Monday to 7 for Sunday. Closed dates use YYYY-MM-DD separated by a vertical bar. Each receipt needs its intended date, checker and actual UTC submission timestamp. No early receipts before the intended date. Import verified timestamps. On-screen logging uses this device clock.",
  inputs: {
    Schedule:
      "Depot,From,Through,Days,DueUTC,Closed\nSouth Yard,2025-11-03,2025-11-05,12345,18:00,\nNorth Yard,2025-11-03,2025-11-05,12345,18:30,\nAirport,2025-11-03,2025-11-05,1234567,21:00,2025-11-04",
    Receipts:
      "Depot,Date,By,Received,Note\nSouth Yard,2025-11-03,Kim,2025-11-03T17:49Z,All returns checked\nSouth Yard,2025-11-04,Kim,2025-11-05T07:11Z,Entered next morning\nNorth Yard,2025-11-04,Reed,2025-11-04T18:24Z,One repair logged\nNorth Yard,2025-11-05,Reed,2025-11-05T18:20Z,All clear\nAirport,2025-11-05,Jo,2025-11-05T20:51Z,All clear",
  },
  optional: ["Closed", "Note"],
};
function build(schedule, receipts) {
  req(schedule, "Depot|From|Through|Days|DueUTC");
  req(receipts, "Depot|Date|By|Received");
  unique(schedule, (r) => r.Depot);
  let date = (d) => when(d + "T00:00Z"),
    key = (name, d) => JSON.stringify([name, d]),
    seen = unique(receipts, (r) => key(r.Depot, r.Date));
  let rows = [],
    now = Date.now();
  for (let r of schedule) {
    let start = date(r.From),
      end = date(r.Through);
    ok(
      end >= start &&
        end - start <= 61 * 86400000 &&
        /^[1-7]{1,7}$/.test(r.Days) &&
        /^\d\d:\d\d$/.test(r.DueUTC),
      "Check date range, weekdays and deadline.",
    );
    let closed = r.Closed ? r.Closed.split("|") : [];
    closed.forEach(date);
    for (let day = start; day <= end; day += 86400000) {
      let d = new Date(day).toISOString().slice(0, 10);
      if (
        closed.includes(d) ||
        !r.Days.includes(new Date(day).getUTCDay() || 7)
      )
        continue;
      ok(rows.length < 2000, "Use fewer than 2,001 expected checks.");
      let k = key(r.Depot, d),
        x = seen.get(k)?.[0],
        cutoff = when(d + "T" + r.DueUTC + "Z"),
        received = x ? when(x.Received) : 0;
      seen.delete(k);
      ok(
        !x || (received >= day && received <= now),
        "Receipt lies before its intended date or in the future.",
      );
      let [state, tone] = !x
        ? now > cutoff
          ? ["Missing", "bad"]
          : ["Due later", "sample"]
        : received > cutoff
          ? ["Late", "warn"]
          : ["On time", "good"];
      const view = () =>
        line("Due", utc(cutoff)) +
        line("Receipt", x ? utc(received) : "No entry") +
        (x
          ? line("Checked by", x.By) +
            para(x.Note || "No note recorded.") +
            para(
              tone === "warn"
                ? "This late submission remains an exception."
                : "Logged before the deadline.",
            )
          : day > now
            ? para("This day has not started yet.")
            : field("Checked by", "checker") +
              field("Return notes", "notes", "", "area") +
              button("Log receipt now", () =>
                edit((s, l) =>
                  l.push({
                    Depot: r.Depot,
                    Date: d,
                    By: val("checker"),
                    Received: new Date().toISOString().slice(0, 19) + "Z",
                    Note: val("notes"),
                  }),
                ),
              ) +
              para(
                "Logs the current time. Use only after completing this check.",
              ));
      rows.push(
        row(
          k,
          r.Depot,
          d + "  ·  " + (x?.By || "No receipt"),
          r.DueUTC + " UTC",
          state,
          tone,
          view,
          {
            Depot: r.Depot,
            Date: d,
            Due: utc(cutoff),
            Status: state,
            CheckedBy: x?.By,
            Received: x?.Received,
            Note: x?.Note,
          },
        ),
      );
    }
  }
  ok(
    !seen.size,
    "A receipt has no scheduled opening day. Check dates, exceptions and depot names.",
  );
  rows.sort(
    (a, b) =>
      ["bad", "warn", "sample", "good"].indexOf(a.tone) -
      ["bad", "warn", "sample", "good"].indexOf(b.tone),
  );
  return {
    rows,
    intro: config.intro,
    stats: [
      [rows.length, "Expected"],
      [rows.filter((r) => r.tone === "bad").length, "Missing"],
      [rows.filter((r) => r.tone === "warn").length, "Late"],
    ],
    buttons: () =>
      button(
        "Refresh deadlines",
        () => {
          data = build(...tables);
          render();
        },
        "plain",
      ),
  };
}
