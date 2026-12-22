const SPEC={
  "slug": "parcel-ledger",
  "name": "Parcel Ledger",
  "rate": "",
  "licence": {"product": "_WRHWsDfaaOUzEjO0tlawQ==", "buy": "https://gumroad.com/l/parcel-ledger"},
  "host": "Excel",
  "tag": "Parcel invoice review",
  "title": "See which box costs more to ship.",
  "blurb": "Trace shipping adjustments and credits back to the carton used for each parcel.",
  "body": "A surcharge may return as a partial credit weeks later. Match each adjustment to its original shipment. Group the net cost by carton type and see which packages to measure first. Export a review file with the exact tracking references behind each amount.",
  "keywords": "freight audit, carrier invoice, shipping surcharges",
  "accent": "#1257a6",
  "symbol": "M2 5h13v13H2z M15 9h4l3 4v5h-7 M4 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0 M16 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0 M5 10h6 M5 13h3",
  "action": "Reconcile fees",
  "limit": "Use one currency per run. Enter only adjustments with positive amounts for fees and negative amounts for credits. This is a reconciliation, not a carrier contract ruling.",
  "inputs": [
    {
      "name": "Shipment register",
      "mode": "grid",
      "tip": "One row per tracking ID. Use a consistent unit for dimensions.",
      "sample": "tracking,carton,dimensions\nTR-701,Mailer S,25x20x3\nTR-702,Box L,50x36x29\nTR-703,Box L,50x36x29\nTR-704,Tube,70x9x9\nTR-705,Mailer S,25x20x3"
    },
    {
      "name": "Adjustment ledger",
      "mode": "grid",
      "tip": "Use a unique line ID and signed amount for each fee or credit.",
      "sample": "line,tracking,currency,amount,reason\nF12,TR-702,USD,24.80,Size correction\nF13,TR-703,USD,18.75,Additional handling\nC04,TR-702,USD,-4.00,Partial credit\nF14,TR-704,USD,5.50,Length\nF15,TR-999,USD,9.20,Address correction"
    }
  ]
}
