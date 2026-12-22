const SPEC={
  "slug": "drawing-gate",
  "name": "Drawing Gate",
  "rate": "",
  "host": "Outlook",
  "tag": "Drawing revision review",
  "title": "Check the revision before you send.",
  "blurb": "Match drawing filenames in a message against the approved revision register.",
  "body": "Review the actual drawing list in a draft before it leaves your outbox. Catch a superseded PDF, missing sheet or extra file even if the revision looks newer. See the approved revision beside the attachment and save the findings for the project file.",
  "keywords": "drawing revision, document control, transmittal",
  "accent": "#1c537c",
  "symbol": "M3 3h12l6 6v12H3z M15 3v6h6 M6 16l3 2 6-6 M6 7h5",
  "action": "Check revisions",
  "limit": "Match filenames only. Use DRAWING-ID_REVISION.pdf, .dwg or .dxf. Unknown names, embedded items and archives need manual review. A matching name cannot verify a file's contents. This check never intercepts Send.",
  "inputs": [
    {
      "name": "Approved issue",
      "mode": "grid",
      "tip": "List exactly the drawings that should be in this message.",
      "sample": "drawing,revision\nA-101,C03\nA-205,C01\nS-408,B07\nME-13,P02"
    },
    {
      "name": "Message files",
      "mode": "files",
      "tip": "Import attachment names or list the files to review.",
      "sample": "filename\nA-101_C03.pdf\nA-205_B12.pdf\nS-408_B07.dwg\nA-310_C01.pdf\nSite photos.zip"
    }
  ]
}
