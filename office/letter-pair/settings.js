const SPEC={
  "slug": "letter-pair",
  "name": "Letter Pair",
  "rate": "",
  "host": "Word",
  "tag": "Duplex mail merge review",
  "title": "Catch the wrong address before printing.",
  "blurb": "Check merged letters against an independent mailing list and inspect duplex page breaks.",
  "body": "Review text-based letters before the print run. Compare letter IDs and postal codes against an approved register, check page counts and catch a letter starting on the reverse side of the previous one. Every finding points back to the relevant pages. Try the included sample before preparing your own template.",
  "keywords": "mail merge check, duplex printing, address check",
  "accent": "#873354",
  "symbol": "M2 6h20v14H2z M2 6l10 8L22 6 M6 2h12 M3 19l6-6 M21 19l-6-6",
  "action": "Check mailing",
  "limit": "Every nonblank page must carry Letter ID, Postal code and Page N of M as text. Use blank backs for duplex. Images, window position and the physical envelope are outside this check. Use an independently verified register.",
  "inputs": [
    {
      "name": "Approved register",
      "mode": "grid",
      "tip": "Use letter IDs, postal codes and positive whole page counts.",
      "sample": "letter_id,postal_code,pages\nLT-010,10001,2\nLT-011,60614,1\nLT-012,94111,2\nLT-013,98101,1"
    },
    {
      "name": "Merged letters",
      "mode": "pdf",
      "tip": "Choose a text PDF, a page export or the current document. Each page needs all three markers. A blank page has empty fields after the page number.",
      "sample": "page,letter_id,postal_code,part,total\n1,LT-010,10001,1,2\n2,LT-010,10001,2,2\n3,LT-011,60641,1,1\n4,LT-012,94111,1,2\n5,LT-012,94111,2,2\n6,,,,\n7,LT-013,98101,1,1"
    }
  ]
}
