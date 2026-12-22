const SPEC={
  "slug": "carton-match",
  "name": "Carton Match",
  "rate": "",
  "host": "Excel",
  "tag": "SSCC shipment reconciliation",
  "title": "Find the carton that never made it.",
  "blurb": "Reconcile scanned carton IDs against an advance ship notice before a truck leaves the dock.",
  "body": "A full scan count can hide a missing carton. Match SSCCs by shipment, catch repeated scans and flag unexpected labels. Start with two CSV exports or text-formatted ranges. Check digits and separate scan counts help the dispatch team identify what to rescan. Save the review list for the shift lead.",
  "keywords": "ASN check, SSCC label, packing list",
  "accent": "#006951",
  "symbol": "M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5 M12 12v10 M7.5 4.5l9 5",
  "action": "Compare cartons",
  "limit": "One scan per physical carton. Multiple item lines per expected carton are combined. Duplicate scans require a physical check. Import 18-digit IDs as text from the original CSV. Altered digits cannot be restored.",
  "inputs": [
    {
      "name": "Advance ship notice",
      "mode": "grid",
      "tip": "Use one shipment and SSCC pair per row. Repeated item lines are grouped.",
      "sample": "shipment,sscc\nDC-042,000123456789000104\nDC-042,000123456789000111\nDC-042,000123456789000128\nDC-042,000123456789000135\nDC-042,000123456789000142\nDC-042,000123456789000159\nDC-042,000123456789000166\nDC-042,000123456789000173"
    },
    {
      "name": "Dock scans",
      "mode": "grid",
      "tip": "Use the independent scan log for the same shipment.",
      "sample": "shipment,sscc\nDC-042,000123456789000104\nDC-042,000123456789000111\nDC-042,000123456789000111\nDC-042,000123456789000135\nDC-042,000123456789000142\nDC-042,000123456789000159\nDC-042,000123456789000166\nDC-042,000123456789000180"
    }
  ]
}
