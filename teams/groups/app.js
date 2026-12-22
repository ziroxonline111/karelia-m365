const config = {
  name: "Room Rotation",
  slug: "groups",
  rate: "",
  symbol: "users-round",
  accent: "#7552AD",
  category: "Facilitator desk  /  Breakout rooms",
  heading: "Rebalance the next round",
  list: "Room assignments",
  detail: "Facilitator notes",
  intro:
    "Separate colleagues, reduce repeat pairs and keep existing seats where possible.",
  about:
    "Facilitators can plan breakout rooms using participant codes, employers, previous rounds and current room numbers. Mark a no-show and recalculate a balanced arrangement. Export changes for the meeting organizer. The tool suggests assignments and cannot move people inside Teams.",
  guide:
    "Use 2 to 60 attending participants and 2 to 12 numbered rooms. Enter yes or no for attending. History lists previous room numbers in round order separated by a vertical bar, such as 1|3|2. Leave a blank slot for a missed round. Every attendee needs a company code. Search is bounded and may miss a better solution. Review every highlighted pair before placing people.",
  optional: ["History", "Current"],
  inputs: {
    Participants:
      "Code,Company,Attending,Current,History\nAvery,Valley,yes,1,1|2\nRory,Valley,yes,1,2|3\nDana,Campbell,yes,2,1|1\nLee,Fox,yes,2,2|2\nKai,Campbell,yes,3,3|1\nJules,Skylark,yes,1,3|3\nJesse,Apex,yes,3,1|2\nRin,Fox,yes,3,3|2\nCleo,Skylark,yes,2,2|1\nBlair,Valley,no,3,2|3",
    Settings: "Rooms,Variation\n3,1",
  },
};
function seating(list, count, seed) {
  let n = list.length,
    slots = Array.from({ length: n }, (_, i) => 1 + (i % count)),
    history = list.map((p) => p.History.split("|"));
  const cost = list.map((p, i) =>
    list.map(
      (q, j) =>
        (p.Company === q.Company ? 1000000 : 0) +
        (history[i].some((v, k) => v && v === history[j][k]) ? 100 : 0),
    ),
  );
  const move = (i, r) => (list[i].Current && +list[i].Current !== r ? 1 : 0);
  let best = Infinity,
    plan;
  const rnd = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let attempt = 0; attempt < 36; attempt++) {
    let rooms = slots.slice();
    for (let i = n - 1; i > 0; i--) {
      let j = Math.floor(rnd() * (i + 1));
      [rooms[i], rooms[j]] = [rooms[j], rooms[i]];
    }
    for (let pass = 0; pass < 6; pass++) {
      let better = false;
      for (let i = 0; i < n; i++)
        for (let j = i + 1; j < n; j++) {
          let a = rooms[i],
            b = rooms[j];
          if (a === b) continue;
          let delta = move(i, b) + move(j, a) - move(i, a) - move(j, b);
          for (let k = 0; k < n; k++)
            if (k !== i && k !== j)
              delta +=
                (cost[i][k] - cost[j][k]) *
                ((rooms[k] === b) - (rooms[k] === a));
          if (delta < 0) {
            rooms[i] = b;
            rooms[j] = a;
            better = true;
          }
        }
      if (!better) break;
    }
    let score = 0;
    for (let i = 0; i < n; i++) {
      score += move(i, rooms[i]);
      for (let j = 0; j < i; j++)
        if (rooms[i] === rooms[j]) score += cost[i][j];
    }
    if (score < best) {
      best = score;
      plan = rooms;
    }
  }
  return plan.map((room, i) => ({
    room,
    conflict: list
      .filter((p, j) => j !== i && plan[j] === room && cost[i][j] >= 1000000)
      .map((p) => p.Code),
    repeat: list
      .filter((p, j) => j !== i && plan[j] === room && cost[i][j] % 1000000)
      .map((p) => p.Code),
  }));
}
function build(l, settings) {
  req(l, "Code|Company|Attending");
  unique(l, (p) => p.Code);
  ok(
    settings.length === 1 &&
      l.length <= 100 &&
      l.every(
        (p) => ["yes", "no"].includes(p.Attending) && p.History.length <= 150,
      ),
    "Use up to 100 people, yes or no, short histories and one settings row.",
  );
  let active = l.filter((p) => p.Attending === "yes");
  ok(
    active.length >= 2 && active.length <= 60,
    "Use 2 to 60 active participants.",
  );
  ok(
    l.every(
      (r) =>
        (!r.Current || /^[1-9]\d?$/.test(r.Current)) &&
        (!r.History ||
          r.History.split("|").every((h) => !h || /^[1-9]\d?$/.test(h))),
    ),
    "Use positive, numbered rooms for current and past rounds.",
  );
  let count = num(settings[0].Rooms, 2, Math.min(active.length, 12)),
    seed = num(settings[0].Variation, 1);
  let plan = seating(active, count, seed);
  let rows = l
    .map((r, i) => {
      let next = plan[active.indexOf(r)],
        changed = next && String(next.room) !== r.Current;
      let [state, tone] = !next
        ? ["Absent", ""]
        : next.conflict.length
          ? ["Same firm", "bad"]
          : next.repeat.length
            ? ["Repeat pair", "warn"]
            : changed
              ? ["Place", "sample"]
              : ["Keep", "good"];
      let reason = !next
        ? "Absent"
        : next.conflict.length
          ? "Separate these colleagues first."
          : next.repeat.length
            ? "Consider moving a repeated pair."
            : changed
              ? "Balance the groups while reducing conflicts."
              : "Keep the current assignment.";
      const view = () =>
        line("Employer", r.Company) +
        line("Current room", r.Current || "Unassigned") +
        line("Suggested room", next?.room || "Absent") +
        para(reason) +
        (next
          ? line("Same company", next.conflict.join(", ") || "None") +
            line("Previous pairs", next.repeat.join(", ") || "None") +
            head("In this room") +
            para(
              active
                .filter((p, j) => plan[j].room === next.room)
                .map((p) => p.Code)
                .join(" · "),
            )
          : "") +
        button(
          next ? "Mark absent & rerun" : "Restore & rerun",
          () => edit((list) => (list[i].Attending = next ? "no" : "yes")),
          "plain",
        ) +
        para("Recommendations only. Place attendees manually in Teams.");
      return row(
        r.Code,
        r.Code,
        r.Company +
          "  ·  " +
          (r.Current ? "From room " + r.Current : "No current room"),
        next ? "Room " + next.room : "—",
        state,
        tone,
        view,
        {
          Code: r.Code,
          Current: r.Current,
          Suggested: next?.room,
          Status: state,
          Reason: reason,
          Conflicts: next?.conflict.join(", "),
          Repeats: next?.repeat.join(", "),
        },
      );
    })
    .sort(
      (a, b) =>
        ["bad", "warn", "sample", "good", ""].indexOf(a.tone) -
        ["bad", "warn", "sample", "good", ""].indexOf(b.tone),
    );
  return {
    rows,
    intro: config.intro,
    stats: [
      [active.length, "Attending"],
      [count, "Rooms"],
      [
        plan.reduce((s, p) => s + p.conflict.length + p.repeat.length, 0) / 2,
        "Pair flags",
      ],
    ],
    buttons: () =>
      button(
        "Try variation",
        () => edit((l, s) => (s[0].Variation = String((seed % 999999) + 1))),
        "link",
      ) +
      button(
        "Moves CSV",
        () =>
          report(
            rows
              .filter(
                (r) =>
                  r.record.Suggested &&
                  String(r.record.Suggested) !== r.record.Current,
              )
              .map((r) => ({ Code: r.title, Room: r.record.Suggested })),
            "moves",
          ),
        "plain",
        "download",
      ),
  };
}
