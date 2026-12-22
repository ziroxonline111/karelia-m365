const config = {
  name: "Kit Return",
  slug: "kits",
  rate: "",
  symbol: "briefcase-business",
  accent: "#8D4D24",
  category: "Equipment desk  /  Camera kits",
  heading: "Check every part back in",
  list: "Loan desk",
  detail: "Packing list",
  intro: "Track substitutions and send every returned item to the right case.",
  about:
    "Equipment desks can check film kits against their actual checkout contents. Record a substitute at issue, mark each part received and export the outstanding items with their home cases. Availability is local to this list and does not update a booking system.",
  guide:
    "Use one row per physical item with a unique tag and one case per loan. For identical small items use separate labels. A blank substitute uses the usual item and case. Enter both substitute and source case before return begins. When a substitute is returned, the original slot still needs restocking. Verify that manually before marking it ready.",
  optional: ["Substitute", "Source", "Returned", "Restocked"],
  inputs: {
    Items:
      "Case,Loan,Part,Tag,Substitute,Source,Returned,Restocked\nCinema 04,FL-208,Camera body,C04-01,,,yes,\nCinema 04,FL-208,Charger,C04-02,C12-02,Cinema 12,,\nCinema 04,FL-208,Battery,C04-03,,,yes,\nCinema 04,FL-208,Lens cap,C04-04,,,,\nField 11,FL-209,Recorder,F11-01,,,yes,\nField 11,FL-209,Windshield,F11-02,,,yes,\nStudio 02,FL-211,Light,S02-01,,,,\nStudio 02,FL-211,Stand,S02-02,,,,\nCinema 19,FL-212,Body,C19-01,,,yes,\nCinema 19,FL-212,Charger,C19-02,C22-02,Cinema 22,yes,\nAudio 08,FL-213,Lavalier,A08-01,,,,\nAudio 08,FL-213,Clip,A08-02,,,yes,",
  },
};
function build(l) {
  req(l, "Case|Loan|Part|Tag");
  unique(l, (r) => r.Tag);
  unique(l, (r) => r.Substitute || r.Tag);
  let groups = by(l, (r) => r.Case);
  const homes = new Map(l.map((r) => [r.Tag, r.Case]));
  for (let x of l) {
    ok(
      !x.Substitute ||
        !homes.has(x.Substitute) ||
        homes.get(x.Substitute) === x.Source,
      "A substitute belongs to a different case in this register.",
    );
    ok(
      !x.Substitute ||
        !l.some(
          (y) =>
            y.Tag === x.Substitute &&
            y.Restocked === "yes" &&
            x.Returned !== "yes",
        ),
      "This substitute is still out. Check its original case before confirming restock.",
    );
    ok(
      !!x.Substitute === !!x.Source &&
        (!x.Substitute || x.Substitute !== x.Tag),
      "Enter a different substitute tag and its home case together.",
    );
    ok(
      ["", "yes", "no"].includes(x.Returned) &&
        ["", "yes", "no"].includes(x.Restocked) &&
        (!(x.Restocked === "yes") || (x.Substitute && x.Returned === "yes")),
      "Use yes or no for returns. Restock only returned substitutes.",
    );
  }
  let rows = [...groups].map(([name, items]) => {
    ok(
      new Set(items.map((x) => x.Loan)).size === 1,
      "Only one active loan per case.",
    );
    let missing = items.filter((x) => x.Returned !== "yes"),
      restock = items.filter(
        (x) => x.Substitute && x.Returned === "yes" && x.Restocked !== "yes",
      );
    let [state, tone] = missing.length
      ? missing.length === items.length
        ? ["On loan", "sample"]
        : ["Partial", "warn"]
      : restock.length
        ? ["Restock", "bad"]
        : ["Checked in", "good"];
    const view = () =>
      line("Loan", items[0].Loan) +
      join(items, (x) => {
        const i = l.indexOf(x),
          done = x.Returned === "yes";
        return (
          head(x.Part + " · " + (x.Substitute || x.Tag)) +
          para(
            x.Substitute
              ? "Return to " +
                  x.Source +
                  " instead of " +
                  name +
                  ". Original slot " +
                  x.Tag +
                  "."
              : "Home case · " + name,
          ) +
          button(
            done ? "Undo receipt" : "Receive item",
            () =>
              edit((list) => {
                list[i].Returned = done ? "" : "yes";
                list[i].Restocked = "";
              }),
            done ? "link" : "plain",
            done ? "check" : "plus",
          ) +
          (!done
            ? button(
                "Substitute",
                () =>
                  popup(
                    "Issued instead of " + x.Tag,
                    field("Substitute tag", "sub", x.Substitute) +
                      field("Home case", "src", x.Source) +
                      button("Save substitution", () =>
                        edit((list) =>
                          Object.assign(list[i], {
                            Substitute: val("sub"),
                            Source: val("src"),
                          }),
                        ),
                      ),
                  ),
                "link",
              )
            : x.Substitute
              ? button(
                  x.Restocked === "yes"
                    ? "Undo restock"
                    : "Confirm original restocked",
                  () =>
                    edit(
                      (list) =>
                        (list[i].Restocked =
                          x.Restocked === "yes" ? "" : "yes"),
                    ),
                  "plain",
                )
              : "")
        );
      });
    return row(
      name,
      name,
      items[0].Loan +
        "  ·  " +
        items.filter((r) => r.Substitute).length +
        (items.filter((r) => r.Substitute).length === 1 ? " substitution" : " substitutions"),
      items.length - missing.length + " / " + items.length + " in",
      state,
      tone,
      view,
      {
        Case: name,
        Loan: items[0].Loan,
        Status: state,
        Outstanding: missing
          .map(
            (x) =>
              (x.Substitute || x.Tag) +
              " " +
              x.Part +
              " → " +
              (x.Source || name),
          )
          .join("\n"),
        Restock: restock.map((x) => x.Tag).join("\n"),
      },
    );
  });
  return {
    rows,
    intro: config.intro,
    stats: [
      [groups.size, "Cases"],
      [l.filter((x) => x.Returned !== "yes").length, "Items out"],
      [l.filter((x) => x.Substitute).length, "Substitutes"],
    ],
    buttons: () =>
      button(
        "Return routing CSV",
        () =>
          report(
            l.map((x) => ({ ...x, ReturnTo: x.Source || x.Case })),
            "return-routing",
          ),
        "plain",
        "download",
      ),
  };
}
