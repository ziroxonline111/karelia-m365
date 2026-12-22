const SPEC={
  "slug": "venue-queue",
  "name": "Venue Queue",
  "rate": "",
  "host": "Outlook",
  "tag": "Venue booking holds",
  "title": "Know who gets the next call.",
  "blurb": "Sort provisional date holds and see whose confirmation deadline is approaching.",
  "body": "Manage competing booking requests without changing calendars. Group holds by room and show date. Spot conflicting priorities, overdue replies and confirmed bookings, then prepare a personalized response. Save a follow-up list and always decide manually before releasing a date.",
  "keywords": "venue booking, date holds, event calendar",
  "accent": "#984522",
  "symbol": "M3 6h18v15H3z M7 3v6 M17 3v6 M3 11h18 M8 16h3 M15 16h2",
  "action": "Review holds",
  "limit": "Use the venue's local time for every timestamp. Enter hold, released or confirmed explicitly. No calendar changes, timed notifications or automatic releases. Recheck the list when you receive a new request.",
  "inputs": [
    {
      "name": "Hold register",
      "mode": "holds",
      "tip": "Use YYYY-MM-DD for show dates and YYYY-MM-DD HH:MM for reply deadlines. Lower numbers take priority.",
      "sample": "date,room,promoter,priority,reply_by,status\n2027-10-14,Main hall,Wren Events,1,2027-06-08 10:00,hold\n2027-10-14,Main hall,Indigo Music,2,2027-06-09 16:00,hold\n2027-10-16,Studio,Opal Shows,1,2027-06-08 16:00,hold\n2027-10-19,Main hall,Atlas Touring,1,2027-06-07 17:00,confirmed\n2027-10-19,Main hall,Fern Live,2,2027-06-11 12:00,hold"
    }
  ]
}
