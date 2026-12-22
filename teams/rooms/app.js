let roomStart = Date.now();
const future = (n) =>
  new Date(roomStart + n * 60000).toISOString().slice(0, 16) + "Z";
const config = {
  name: "Room Round",
  slug: "rooms",
  rate: "",
  symbol: "monitor-check",
  accent: "#006997",
  category: "Conference center  /  AV operations",
  heading: "Before the next booking",
  list: "Technician route",
  detail: "Function checks",
  intro: "Check open faults first, then work through the next room starts.",
  about:
    "Run a manual AV round from room names and upcoming bookings. Prioritize rooms with reported faults and record an individual retest for every failed function. A hosted room QR opens a simple report composer. The host forwards that text to a technician, who pastes it here. No calendar, messaging or hardware access is required.",
  guide:
    "Use one row per booking with UTC start time and a separate fault table. Keep the fault header when empty. Use Record fault to add one. QR codes require the published HTTPS page and contain only its address and room name. Reports and retests are manual. Refresh the route when bookings change or time passes.",
  launch: () => {
    let room = new URLSearchParams(location.hash.slice(1)).get("room");
    if (room) composer(room);
  },
  inputs: {
    Bookings:
      "Room,Start\nJuniper," +
      future(18) +
      "\nJuniper," +
      future(120) +
      "\nHorizon," +
      future(42) +
      "\nStudio B," +
      future(60) +
      "\nCascade," +
      future(85) +
      "\nArcade," +
      future(90) +
      "\nSummit," +
      future(12) +
      "\nAtrium," +
      future(180),
    Faults:
      "Room,Function,Note,TestedBy,TestedAt\nJuniper,HDMI,Guest laptop shows a black screen.,,\nJuniper,Audio,Table microphone cuts out.,,\nHorizon,Camera,Remote audience cannot see the front row.,,\nCascade,Display,Washed-out colors.,Casey," +
      future(-15) +
      "\nStudio B,Wireless,No cast destination visible.,,",
  },
  optional: ["TestedBy", "TestedAt"],
};
function composer(room) {
  popup(
    "Report a fault in " + room,
    field("Function", "fn") +
      field("What happened?", "issue", "", "area") +
      button("Create handoff", () => {
        ok(val("fn") && val("issue"), "Enter a function and description.");
        popup(
          "Send to your AV technician",
          para(
            "Copy this text into your approved message channel. The technician can paste it into Record fault. Nothing has been sent yet.",
          ) +
            "<textarea readonly>" +
            esc(JSON.stringify([room, val("fn"), val("issue")])) +
            "</textarea>",
        );
      }),
  );
}
function newFault() {
  popup(
    "Record fault",
    field("Paste a handoff code or fill the fields below", "handoff") +
      field("Room", "room") +
      field("Function", "fn") +
      field("Issue", "issue") +
      button("Add fault", () => {
        let t = val("handoff")
          ? JSON.parse(val("handoff"))
          : [val("room"), val("fn"), val("issue")];
        ok(
          Array.isArray(t) &&
            t.length === 3 &&
            t.every((s) => typeof s === "string" && s.trim()),
          "Supply a room, function and issue.",
        );
        t = t.map((x) => x.trim());
        edit(
          (b, f) =>
            f.push({
              Room: t[0],
              Function: t[1],
              Note: t[2],
              TestedBy: "",
              TestedAt: "",
            }),
          t[0],
        );
      }),
  );
}
function qrPanel(name) {
  let src =
    location.href.split(/[?#]/)[0] + "#room=" + encodeURIComponent(name);
  if (location.protocol !== "https:")
    return popup(
      "Room handoff",
      para(
        "A scannable link needs the hosted HTTPS page. You can try the same report form here.",
      ) + button("Open report form", () => composer(name)),
    );
  const code = qrcode(0, "M");
  code.addData(src);
  code.make();
  popup(
    "Report a fault · " + name,
    code.createImgTag(5) +
      para(
        "Save the image for this room. It opens the reporting form. The host must send the completed handoff manually.",
      ) +
      para(src) +
      button("Open report form", () => composer(name)),
  );
}
function build(b, f) {
  req(b, "Room|Start");
  req(f, "Room|Function|Note");
  let now = Date.now(),
    rooms = new Map();
  for (let r of [...b, ...f])
    rooms.set(r.Room, { name: r.Room, start: Infinity, faults: [] });
  for (let r of b) {
    let room = rooms.get(r.Room),
      t = when(r.Start);
    if (t >= now) room.start = Math.min(room.start, t);
  }
  f.forEach((r, i) => {
    ok(
      (!r.TestedBy && !r.TestedAt) ||
        (r.TestedBy && r.TestedAt && when(r.TestedAt) <= now),
      "Check retest name and time.",
    );
    rooms.get(r.Room).faults.push({ ...r, i });
  });
  let all = [...rooms.values()]
    .map((r) => ({ ...r, open: r.faults.filter((x) => !x.TestedBy) }))
    .sort(
      (a, b) =>
        Number(!!b.open.length) - Number(!!a.open.length) || a.start - b.start,
    );
  const rows = all.map(({ name, start, open, faults }) => {
    let [state, tone] = open.length
      ? ["Fault open", "bad"]
      : faults.length
        ? ["Retested", "good"]
        : ["No report", ""];
    let next = isFinite(start) ? utc(start) : "No future start";
    const view = () =>
      line("Next start", next) +
      join(
        faults,
        (x) =>
          head(x.Function) +
          para(x.Note) +
          (x.TestedBy
            ? para("Passed by " + x.TestedBy + " · " + x.TestedAt)
            : button(
                "Log successful retest",
                () =>
                  popup(
                    "Retest " + x.Function,
                    para(x.Note) +
                      field("Technician", "tech") +
                      button("Confirm this function passed", () =>
                        edit((b, f) =>
                          Object.assign(f[x.i], {
                            TestedBy: ok(val("tech"), "Enter the technician."),
                            TestedAt:
                              new Date().toISOString().slice(0, 19) + "Z",
                          }),
                        ),
                      ),
                  ),
                "plain",
                "check",
              )),
      ) +
      button("Room QR & form", () => qrPanel(name), "link", "qr") +
      para("No report does not imply a tested room.");
    return row(
      name,
      name,
      open.map((x) => x.Function).join(" · ") || next,
      isFinite(start)
        ? "In " + Math.ceil((start - now) / 60000) + " min"
        : "No booking",
      state,
      tone,
      view,
      {
        Room: name,
        Next: next,
        Status: state,
        Outstanding: open.map((x) => x.Function + " | " + x.Note).join("\n"),
        Passed: faults
          .filter((x) => x.TestedBy)
          .map((x) => x.Function + " | " + x.TestedBy + " | " + x.TestedAt)
          .join("\n"),
      },
    );
  });
  return {
    rows,
    intro: config.intro,
    stats: [
      [rows.length, "Rooms"],
      [f.filter((r) => !r.TestedBy).length, "Open faults"],
      [all.filter((r) => r.start <= now + 3600000).length, "Within 1 hour"],
    ],
    buttons: () =>
      button("Refresh route", () => renderRoute(), "link") +
      button("Record fault", newFault, "plain", "plus"),
  };
}
function renderRoute() {
  data = build(...tables);
  render();
}
