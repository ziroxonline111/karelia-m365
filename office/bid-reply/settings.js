const SPEC={
  "slug": "bid-reply",
  "name": "Bid Reply",
  "rate": "",
  "host": "Outlook",
  "tag": "Tender addenda tracker",
  "title": "Find prices based on an older scope.",
  "blurb": "Identify quotes that need reconfirmation when a tender addendum changes the scope.",
  "body": "See which trade prices cover the latest required addenda. Match explicit replies by vendor and addendum, separate pending answers from requested repricing, and prepare a focused follow-up for each supplier. The original quotation stays untouched.",
  "keywords": "construction bidding, subcontractor quotes, tender addendum",
  "accent": "#136154",
  "symbol": "M5 4h14v18H5z M9 2h6v4H9z M8 11l2 2 4-4 M8 17h8",
  "action": "Check coverage",
  "limit": "Use one quotation per vendor and trade. Log explicit acknowledgements only. Replies with ambiguous terms need human review. Drafts are for copying or opening in Outlook, never automatically sent.",
  "inputs": [
    {
      "name": "Quoted trades",
      "mode": "grid",
      "tip": "Use the same vendor and trade labels on each sheet.",
      "sample": "vendor,trade,quote\nNorth Beam,Steel,Q-448\nRiver Electric,Electrical,Q-871\nUnion Light,Electrical,Q-885\nPioneer,Flooring,Q-153"
    },
    {
      "name": "Scope changes",
      "mode": "grid",
      "tip": "Enter each affected trade for each addendum.",
      "sample": "addendum,trade\nAD-02,Steel\nAD-03,Electrical\nAD-03,Steel"
    },
    {
      "name": "Vendor replies",
      "mode": "bid",
      "tip": "Record confirmed, pending or reprice for the matching quote. You can start with just the header.",
      "sample": "vendor,quote,addendum,status\nNorth Beam,Q-448,AD-02,confirmed\nRiver Electric,Q-871,AD-03,reprice\nUnion Light,Q-885,AD-03,confirmed"
    }
  ]
}
