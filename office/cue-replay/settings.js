const SPEC={
  "slug": "cue-replay",
  "name": "Cue Replay",
  "rate": "",
  "host": "PowerPoint",
  "tag": "Show cue comparison",
  "title": "Rehearse just the cues that changed.",
  "blurb": "Spot moved slides and replaced media between a rehearsed presentation and the latest deck.",
  "body": "A presenter can change a film without changing the slide title. Link the running order to rehearsed slide numbers and compare two PPTX files. See where each cue moved, whether linked media needs checking and which embedded audio or video bytes changed. Export a replay list for the crew.",
  "keywords": "show caller, cue sheet, event production",
  "accent": "#a63c26",
  "symbol": "M3 5h18v14H3z M9 9l6 3-6 3z M7 2v3 M17 2v3 M7 19v3 M17 19v3",
  "action": "Compare cues",
  "limit": "Use two versions of the same PPTX. A copied slide may receive a new ID. Only direct audio, video, linked media relationships and slide text are checked. Review animation, timing, linked content and playback in the show environment.",
  "inputs": [
    {
      "name": "Running order",
      "mode": "grid",
      "tip": "Reference slide numbers in the rehearsed version.",
      "sample": "cue,slide,action\nQ-01,1,House lights down\nQ-02,2,Roll opener\nQ-03,3,Switch camera\nQ-04,4,Play closing theme"
    },
    {
      "name": "Rehearsed deck",
      "mode": "base",
      "tip": "Choose a PPTX or paste its slide export.",
      "sample": "slide,id,text,media,external\n1,256,Welcome,,no\n2,257,Launch,opening-a,no\n3,258,Presenter,,no\n4,259,Finale,audio-a,no"
    },
    {
      "name": "Current deck",
      "mode": "deck",
      "tip": "Choose the latest PPTX or read the active deck.",
      "sample": "slide,id,text,media,external\n1,256,Welcome,,no\n2,260,Agenda,,no\n3,257,Launch,opening-b,no\n4,258,Presenter,,no\n5,259,Finale,audio-a,yes"
    }
  ]
}
