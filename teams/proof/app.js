const config = {
  name: "Proof Relay",
  slug: "proof",
  rate: "",
  symbol: "file-check-2",
  accent: "#3D50BB",
  category: "Prepress  /  File integrity",
  heading: "Check the release file",
  list: "Decision register",
  detail: "SHA-256 comparison",
  intro: "Compare a delivery file with a recorded decision, byte for byte.",
  about:
    "Production teams can record a file fingerprint alongside a version and review decision, then check the exact file going to print. File names never determine a match. Keep the decision register in a trusted location. This comparison cannot authenticate a reviewer or replace a signature.",
  guide:
    "Choose Record decision to fingerprint a local file up to 100 MB. Select a record, choose the delivery file and compare. Any change, including metadata, changes the digest. The example rows are fictional and have no files to choose, so record a decision with a file of your own. Example checks never authorize release. A saved workspace contains fingerprints and notes, never the files.",
  inputs: {
    Decisions:
      "Job,Version,Reviewer,Decision,File,SHA256,Recorded,CheckedFile,CheckedHash,CheckedAt\nCitrus carton,V07,Morgan,Approved,citrus-carton-V07.pdf,4cfc7cc2dc2d7e584719a4e6fff2e1ce83505b341a9cf602c5a20d8bc4c2fc1f,2025-11-18T10:00Z,citrus-carton-V08.pdf,5660c9128a221bef8ff551fd36551396b6fa4caceacca808813b3488b0a79670,2025-11-19T10:00Z\nCoffee pouch,V04,Cameron,Approved,coffee-pouch-V04.pdf,f0eea54dd368d7983425d1cd6a820c8f93abc2464fcf1c8f924464735fc54156,2025-11-18T10:00Z,coffee-pouch-V04.pdf,f0eea54dd368d7983425d1cd6a820c8f93abc2464fcf1c8f924464735fc54156,2025-11-19T10:00Z\nNotebook sleeve,V12,Riley,Hold,notebook-sleeve-V12.pdf,0cd5408aa82b294e3e8eb1be3449cf205bcbef63a5b6f5f5b60176130efb5a40,2025-11-18T10:00Z,,,\nFragrance wrap,V02,Casey,Approved,fragrance-wrap-V02.pdf,a9fa826b3546bc51331e106271bb0f094e37dab16b049ca232adb703e7c700af,2025-11-18T10:00Z,fragrance-wrap-V02.pdf,a9fa826b3546bc51331e106271bb0f094e37dab16b049ca232adb703e7c700af,2025-11-19T10:00Z\nRetail label,V06,Reese,Approved,retail-label-V06.pdf,2a37dd1a7997eb370a45d60c15edef86778559990a83e49a3c02c8c58ba4f77e,2025-11-18T10:00Z,,,\nProduct insert,V10,Alex,Approved,product-insert-V10.pdf,17a74a80f772661a8133369a73589ae3d7cb293aaabd56868e0a110f9dec0676,2025-11-18T10:00Z,product-insert-V10.pdf,17a74a80f772661a8133369a73589ae3d7cb293aaabd56868e0a110f9dec0676,2025-11-19T10:00Z\nCitrus carton,V08,Morgan,Hold,citrus-carton-V08.pdf,5660c9128a221bef8ff551fd36551396b6fa4caceacca808813b3488b0a79670,2025-11-18T10:00Z,,,",
  },
  optional: ["CheckedFile", "CheckedHash", "CheckedAt"],
};
function dropFile(title, id) {
  return (
    '<label class="picker">' +
    esc(title) +
    "<span>" +
    icon("upload") +
    '<b>Choose a file or drop it here</b><input type="file" id="' +
    id +
    '" aria-label="' +
    esc(title) +
    '" title="Choose a local file"></span></label>'
  );
}
document.addEventListener("change", (e) => {
  if (["candidate", "original"].includes(e.target.id)) {
    const current = e.target.files[0];
    e.target.parentElement.querySelector("b").textContent =
      current?.name || "Choose a file or drop it here";
  }
});
async function digest(id) {
  const f = ok(get(id).files[0], "Choose a file first.");
  ok(f.size && f.size <= 100000000, "Choose a nonempty file under 100 MB.");
  ok(
    crypto.subtle,
    "Open the hosted HTTPS tab or local Edge preview to calculate SHA-256.",
  );
  let hash = await crypto.subtle.digest("SHA-256", await f.arrayBuffer());
  return [
    f.name,
    Array.from(new Uint8Array(hash), (v) =>
      v.toString(16).padStart(2, "0"),
    ).join(""),
  ];
}
function add() {
  popup(
    "Record decision",
    para(
      "Choose the exact file the reviewer saw. Start a new register to remove all example rows.",
    ) +
      field("Job", "job") +
      field("Version", "ver") +
      field("Reviewed by", "who") +
      select("Decision", "decision", ["Hold", "Approved", "Rejected"]) +
      dropFile("Reviewed file", "original") +
      check("clean", "Start a new register and replace this session", demo) +
      button("Record fingerprint", async () => {
        let [File, SHA256] = await digest("original");
        let r = {
          Job: val("job"),
          Version: val("ver"),
          Reviewer: val("who"),
          Decision: val("decision"),
          File,
          SHA256,
          Recorded: new Date().toISOString(),
          CheckedFile: "",
          CheckedHash: "",
          CheckedAt: "",
        };
        let clean = get("clean").checked;
        edit((l) => {
          if (clean) l.length = 0;
          l.unshift(r);
        }, 0);
        if (clean) {
          demo = false;
          render();
        }
      }),
  );
}
function build(l) {
  req(l, "Job|Version|Reviewer|Decision|File|SHA256|Recorded");
  unique(l, (r) => JSON.stringify([r.Job, r.Version]));
  let rows = l.map((r, i) => {
    const valid = (h) => /^[a-f0-9]{64}$/i.test(h);
    ok(
      valid(r.SHA256) && ["Approved", "Rejected", "Hold"].includes(r.Decision),
      "Check the fingerprint and decision for " + r.Job + ".",
    );
    ok(
      (!r.CheckedHash && !r.CheckedFile && !r.CheckedAt) ||
        (valid(r.CheckedHash) && r.CheckedFile && r.CheckedAt),
      "Incomplete comparison record.",
    );
    let same = r.CheckedHash.toLowerCase() === r.SHA256.toLowerCase();
    let [state, tone] =
      r.Decision !== "Approved"
        ? [r.Decision, "bad"]
        : !r.CheckedHash
          ? ["Unchecked", "warn"]
          : same
            ? ["Byte match", "good"]
            : ["Different", "bad"];
    const view = () =>
      line("Decision", r.Decision) +
      line("Reviewer", r.Reviewer) +
      line("Version", r.Version) +
      head(r.File) +
      "<code>" +
      esc(r.SHA256) +
      "</code>" +
      (r.CheckedHash
        ? head(r.CheckedFile) +
          para(
            (same ? "Identical bytes. " : "Different bytes. ") + r.CheckedAt,
          ) +
          "<code>" +
          esc(r.CheckedHash) +
          "</code>"
        : "") +
      dropFile("Delivery file", "candidate") +
      button("Compare file", async () => {
        let before = tables;
        const [CheckedFile, CheckedHash] = await digest("candidate");
        ok(
          before === tables && selected === i,
          "The selection changed. Compare again.",
        );
        edit((list) =>
          Object.assign(list[i], {
            CheckedFile,
            CheckedHash,
            CheckedAt: new Date().toISOString(),
          }),
        );
        tell(
          CheckedHash === r.SHA256.toLowerCase()
            ? "Same bytes. Confirm the recorded decision."
            : "Different bytes. Request another review.",
        );
      }) +
      para("A matching hash does not establish who approved a file.");
    return row(
      i,
      r.Job,
      r.File + "  ·  " + r.Reviewer,
      r.Version,
      state,
      tone,
      view,
      { ...r, Status: state },
    );
  });
  return {
    rows,
    intro: config.intro,
    stats: [
      [rows.length, "Decisions"],
      [rows.filter((r) => r.tone === "good").length, "Byte matches"],
      [rows.filter((r) => r.tone === "bad").length, "Blocked"],
    ],
    buttons: () => button("Record decision", add, "plain", "plus"),
  };
}
