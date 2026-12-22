const config = {
  name: "Question Quay",
  slug: "questions",
  rate: "",
  symbol: "messages-square",
  accent: "#00746F",
  category: "Webinar follow-up  /  Q&A",
  heading: "Find questions still waiting",
  list: "Conversation queue",
  detail: "Review thread",
  intro: "Check who replied, assign the next step and prepare an FAQ draft.",
  about:
    "Review webinar or town hall questions in Microsoft Teams. Follow reply chains, distinguish organizer responses from peer replies and prioritize highly reacted questions. Assign an owner and review wording before exporting an FAQ draft. Private replies and personal details may be present in source text. Nothing is published.",
  guide:
    "Open an English Q&A CSV with Conversation ID, Reply to ID, Source, Type, Content and Reactions. Extra columns including Identity are discarded when applying the table. Use unique IDs for posts. Exported reports may cover only the past 28 days. Review names and confidential details in every draft. The Reviewed column stores a change marker. New replies, changed wording and older review flags require a fresh review.",
  optional: ["Owner", "Prompt", "Answer", "Reviewed", "Reactions"],
  inputs: {
    "Q&A report":
      "Conversation ID,Reply to ID,Source,Type,Content,Reactions,Owner,Prompt,Answer,Reviewed\n180,,Attendee,Question,Can we keep our current support address?,24,Customer success,,,\n181,180,Attendee,Reply,We use a forwarding rule but I am unsure about aliases.,1,,,,\n182,,Attendee,Question,How do we move an existing workspace?,18,Migration,,,\n183,182,Organizer,Reply,Start from the transfer panel in your workspace.,0,,,,\n184,,Attendee,Question,Will the recording include live captions?,12,,,,\n185,,Attendee,Question,Is there a separate price for contractors?,9,,,,\n186,,Attendee,Question,Where can I find the practice data?,7,Training,Where is the practice data?,Open the course kit and select Examples.,review-v1-b7a15fc408658762\n187,,Attendee,Question,Can a trial be extended?,5,,,,\n188,,Attendee,Question,How can I change my billing contact?,3,,,,",
  },
};
// Detect changes to reviewed wording and reply chains. This is a local change
// detector only. A workspace and its stamp can both be edited by the holder.
function reviewStamp(root, replies) {
  const values = [
    root.Prompt,
    root.Answer,
    ...[root, ...replies].map((post) => [
      post["Conversation ID"],
      post["Reply to ID"],
      post.Source,
      post.Type,
      post.Content,
    ]),
  ];
  let hash = 14695981039346656037n;
  for (const byte of new TextEncoder().encode(JSON.stringify(values))) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 1099511628211n);
  }
  return "review-v1-" + hash.toString(16).padStart(16, "0");
}

function build(l) {
  req(l, "Conversation ID|Type|Source|Content");
  let id = (r) => r["Conversation ID"],
    parent = (r) => r["Reply to ID"],
    map = unique(l, id),
    links = new Map(),
    roots = new Map();
  function root(r) {
    let seen = new Set();
    while (parent(r)) {
      if (roots.has(id(r))) return roots.get(id(r));
      ok(!seen.has(id(r)), "Circular reply chain.");
      seen.add(id(r));
      r = ok(map.get(parent(r)), "Missing parent " + parent(r) + ".")[0];
    }
    for (let k of seen) roots.set(k, id(r));
    return id(r);
  }
  for (let r of l) {
    ok(
      /^(question|discussion|reply)$/i.test(r.Type) &&
        /^reply$/i.test(r.Type) === !!parent(r),
      "Check post type and reply ID on " + id(r) + ".",
    );
    let key = root(r);
    if (!links.has(key)) links.set(key, []);
    if (parent(r)) links.get(key).push(r);
  }
  let rows = l
    .map((r, i) => ({ r, i }))
    .filter(({ r }) => !parent(r))
    .sort((a, b) => Number(b.r.Reactions) - Number(a.r.Reactions))
    .map(({ r, i }) => {
      let replies = links.get(id(r)),
        official = replies.filter((x) => /^organizer$/i.test(x.Source)),
        review = r.Reviewed === reviewStamp(r, replies),
        stale = !review && !!r.Reviewed && r.Reviewed !== "no";
      ok(
        !review || (r.Prompt && r.Answer),
        "A reviewed entry needs both FAQ fields.",
      );
      let [state, tone] = review
        ? ["Reviewed", "good"]
        : stale
          ? ["Review again", "warn"]
          : official.length
            ? ["Organizer", "sample"]
            : replies.length
              ? ["No organizer", "warn"]
              : ["No replies", "bad"];
      let view = () =>
        (stale
          ? para(
              "The saved review no longer matches this thread. Check the replies and FAQ wording before sharing.",
            )
          : "") +
        para(
          replies.length
            ? replies.length +
                (replies.length === 1 ? " reply" : " replies") +
                " in file order. Verify private content before reuse."
            : "No written replies. Check for an answer given aloud.",
        ) +
        join(replies, (x) => head(x.Source) + para(x.Content)) +
        field("Follow-up owner", "owner", r.Owner) +
        field("FAQ question", "prompt", r.Prompt || r.Content, "area") +
        field("Edited answer", "answer", r.Answer, "area") +
        check("done", "I reviewed this wording for sharing", review) +
        button("Save review", () =>
          edit((list) =>
            Object.assign(list[i], {
              Owner: val("owner"),
              Prompt: val("prompt"),
              Answer: val("answer"),
              Reviewed: get("done").checked
                ? reviewStamp(
                    {
                      ...list[i],
                      Prompt: val("prompt"),
                      Answer: val("answer"),
                    },
                    replies,
                  )
                : "no",
            }),
          ),
        );
      return row(
        i,
        r.Content,
        (r.Owner || "Unassigned") + "  ·  Thread " + id(r),
        num(r.Reactions || "0") + (num(r.Reactions || "0") === 1 ? " reaction" : " reactions"),
        state,
        tone,
        view,
        {
          Thread: id(r),
          Question: r.Content,
          Owner: r.Owner,
          OrganizerReplies: official.length,
          Replies: replies.length,
          Status: state,
        },
      );
    });
  let done = rows.filter((x) => x.state === "Reviewed").map((x) => l[x.id]);
  return {
    rows,
    intro: config.intro,
    stats: [
      [rows.length, "Threads"],
      [rows.filter((x) => x.tone !== "good").length, "To review"],
      [done.length, "FAQ drafts"],
    ],
    buttons: () =>
      button(
        "FAQ draft CSV",
        () =>
          report(
            done.map((x) => ({ Question: x.Prompt, Answer: x.Answer })),
            "faq-draft",
          ),
        "plain",
        "download",
      ),
  };
}
