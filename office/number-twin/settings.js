const SPEC={
  "slug": "number-twin",
  "name": "Number Twin",
  "rate": "",
  "host": "Word",
  "tag": "Bilingual number check",
  "title": "Catch a missing zero in translation.",
  "blurb": "Find changed amounts, quantities, units and percentages in paired table cells.",
  "body": "Compare bilingual text after the final edit. Choose the number format on each side, align numeric values by position and inspect the original lines behind each mismatch. Review a selected two-column table or import a CSV. Flag unclear separators instead of silently rounding a value.",
  "keywords": "translation QA, bilingual report, proofreading numbers",
  "accent": "#71368a",
  "symbol": "M3 5h7v14H3 M21 5h-7v14h7 M6 9v6 M17 10h3l-3 4h3",
  "action": "Compare numbers",
  "limit": "Checks numeric tokens in order. Choose a decimal convention on both sides. Supported units include %, kg, g, mm, cm, km, m, lb, L, ml and major currency codes. Words, converted currencies, dates and number meanings require human review.",
  "inputs": [
    {
      "name": "Parallel text",
      "mode": "pair",
      "tip": "Use source and target headers or select two Word table columns. Keep one translation pair per row.",
      "sample": "source,target\n\"Budget USD 125,000\",\"Total USD 12.500\"\n\"Margin 14.5%\",\"Margin 14,5%\"\nWeight 12 kg,Weight 12 g\nTerm 48 months,Period 48 months\nBatch of 120,Lot of 120\nVolume 400 ml,Volume 40 ml"
    }
  ]
}
