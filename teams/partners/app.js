const config = {
  name: "Partner Review",
  slug: "partners",
  rate: "",
  symbol: "contact-round",
  accent: "#3D5988",
  category: "Project office  /  External partners",
  heading: "Review access by project stage",
  list: "Channel review",
  detail: "Owner decisions",
  intro:
    "Map membership changes to the right channel, project owner and end date.",
  about:
    "Project leads can compare two authorized channel membership snapshots with approved assignments. Review expired stages and new members channel by channel, including indirect access. Annotate exceptions for an internal IT review. No access is granted, removed or verified against a live directory.",
  guide:
    "Use stable, case-sensitive channel and user IDs across all tables. Supply one row per effective channel member and one approved stage per member per channel. Attest coverage only after checking direct and inherited membership in both snapshots. Incomplete coverage stays unknown. End dates run through the named UTC day. A missing row is only evidence about the supplied list.",
  optional: ["Decision", "Reason"],
  inputs: {
    "Channel coverage":
      "Channel,Owner,PreviousComplete,CurrentComplete\nCabin,Delivery lead,yes,yes\nEngine,Design lead,yes,yes\nStudio,Build lead,yes,no",
    "Approved stages":
      "Channel,User,Stage,End\nCabin,Ext-71,Briefing,2025-03-01\nEngine,Ext-71,Design,2030-06-30\nEngine,Ext-42,Design,2030-06-30\nStudio,Ext-33,Build,2030-08-15\nCabin,Ext-22,Review,2030-09-10\nCabin,Ext-20,Review,2030-09-10",
    "Earlier members":
      "Channel,User,Path\nCabin,Ext-71,direct\nEngine,Ext-71,indirect\nStudio,Ext-33,direct\nCabin,Ext-20,direct\nCabin,Ext-22,direct",
    "Current members":
      "Channel,User,Path,Decision,Reason\nCabin,Ext-71,direct,,\nCabin,Ext-22,indirect,,\nEngine,Ext-71,indirect,,\nEngine,Ext-42,direct,,\nEngine,Ext-82,direct,,\nStudio,Ext-33,direct,,",
  },
};
function build(channels, stages, old, current) {
  req(channels, "Channel|Owner|PreviousComplete|CurrentComplete");
  req(stages, "Channel|User|Stage|End");
  req([...old, ...current], "Channel|User|Path");
  let key = (r) => JSON.stringify([r.Channel, r.User]),
    coverage = unique(channels, (r) => r.Channel),
    approved = unique(stages, key),
    before = unique(old, key),
    after = unique(current, key);
  for (let r of channels)
    ok(
      [r.PreviousComplete, r.CurrentComplete].every((v) =>
        ["yes", "no"].includes(v),
      ),
      "Set coverage to yes or no for every channel.",
    );
  for (let r of [...stages, ...old, ...current])
    ok(
      coverage.has(r.Channel),
      "No coverage declaration for " + r.Channel + ".",
    );
  for (let r of stages) when(r.End + "T00:00Z");
  let rows = [
    ...new Set([...after.keys(), ...before.keys(), ...approved.keys()]),
  ].map((k) => {
    let [channel, id] = JSON.parse(k),
      c = coverage.get(channel)[0],
      r = after.get(k)?.[0],
      x = before.get(k)?.[0],
      s = approved.get(k)?.[0],
      complete = c.PreviousComplete === "yes" && c.CurrentComplete === "yes";
    let [state, tone] = !complete
      ? ["Unknown", "warn"]
      : !r
        ? ["Not listed", ""]
        : !s
          ? ["No stage", "bad"]
          : when(s.End + "T00:00Z") + 86400000 <= Date.now()
            ? ["Expired", "bad"]
            : !x
              ? ["New member", "sample"]
              : x.Path !== r.Path
                ? ["Path change", "warn"]
                : ["In scope", "good"];
    let choices = [
      "Unreviewed",
      "Ask project lead",
      "Review with IT",
      "Owner exception",
    ];
    ok(
      !r?.Decision || (choices.includes(r.Decision) && r.Reason),
      "Provide a rationale for each recorded decision.",
    );
    let view = () =>
      line("Channel", channel) +
      line("Owner", c.Owner) +
      line("Stage", s?.Stage || "None") +
      line("End", s?.End || "Unknown") +
      line("Previous path", x?.Path || "Not listed") +
      line("Current path", r?.Path || "Not listed") +
      (!complete
        ? para(
            "Obtain both complete membership lists before making a decision.",
          )
        : "") +
      (r
        ? select("Proposed follow-up", "choice", choices, r.Decision) +
          field("Reason", "why", r.Reason, "area") +
          button("Save note", () =>
            edit((c, s, b, l) =>
              Object.assign(l[current.indexOf(r)], {
                Decision: val("choice"),
                Reason: val("why"),
              }),
            ),
          )
        : "") +
      para("For internal review only. No permissions change.");
    return row(
      k,
      id + "  /  " + channel,
      (s?.Stage || "Unassigned") + "  ·  " + (r?.Decision || c.Owner),
      s?.End || "No end",
      state,
      tone,
      view,
      {
        Channel: channel,
        User: id,
        Owner: c.Owner,
        Stage: s?.Stage,
        End: s?.End,
        Previous: x?.Path,
        Current: r?.Path,
        Status: state,
        Decision: r?.Decision,
        Reason: r?.Reason,
      },
    );
  });
  for (let c of channels)
    if (
      ![...old, ...current, ...stages].some((r) => r.Channel === c.Channel) &&
      [c.PreviousComplete, c.CurrentComplete].includes("no")
    )
      rows.push(
        row(
          "unconfirmed:" + c.Channel,
          c.Channel,
          c.Owner,
          "No data",
          "Unknown",
          "warn",
          () => para("Obtain complete lists."),
          { Channel: c.Channel, Owner: c.Owner, Status: "Unknown" },
        ),
      );
  rows.sort(
    (a, b) =>
      ["bad", "warn", "sample", "", "good"].indexOf(a.tone) -
      ["bad", "warn", "sample", "", "good"].indexOf(b.tone),
  );
  return {
    rows,
    intro: config.intro,
    stats: [
      [channels.length, "Channels"],
      [rows.filter((r) => r.tone === "bad").length, "Exceptions"],
      [rows.filter((r) => r.state === "Unknown").length, "Unknown"],
    ],
  };
}
