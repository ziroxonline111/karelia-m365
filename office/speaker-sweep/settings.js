const SPEC={
  "slug": "speaker-sweep",
  "name": "Speaker Sweep",
  "rate": "",
  "host": "PowerPoint",
  "tag": "Presenter change review",
  "title": "Find the old speaker in the final deck.",
  "blurb": "Check slide text and presenter notes against the approved speaker list after a late change.",
  "body": "Catch a cancelled speaker still listed in a closing slide or moderator note. Check required names and titles on assigned slides, then review every occurrence of an old name across the deck. Export an edit list with slide numbers and text excerpts.",
  "keywords": "conference program, presenter notes, speaker list",
  "accent": "#1d597a",
  "symbol": "M3 3h18v13H3z M12 16v5 M7 21h10 M12 5a2 2 0 1 0 0 4a2 2 0 0 0 0-4 M8 13q4-6 8 0",
  "action": "Check speakers",
  "limit": "Searches literal text and notes in a PPTX. Names inside images, video, embedded files and master layouts need visual review. Confirm shared names and intentional historical mentions manually.",
  "inputs": [
    {
      "name": "Approved speakers",
      "mode": "grid",
      "tip": "One row per introduction. An empty former name skips the old-name search.",
      "sample": "slide,speaker,title,former\n1,Casey Reed,Design Director,Robin Gray\n3,Drew Wilson,Operations Lead,Sam Bell\n4,Taylor Lane,Chief Editor,"
    },
    {
      "name": "Presentation",
      "mode": "slides",
      "tip": "Select a PPTX, read the active deck or import a slide text export.",
      "sample": "slide,text,notes\n1,Casey Reed - Design Director,Welcome Robin Gray to the stage\n2,Our agenda,Introduce the panel\n3,Drew Wilson - Operations Manager,Check the microphone\n4,Taylor Lane - Chief Editor,Thank the host\n5,Thanks to Sam Bell,Closing credits"
    }
  ]
}
