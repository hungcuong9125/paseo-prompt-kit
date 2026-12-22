// Invented text the prototype shows: actions, rough prompts, their rewrites, failures.
window.PK = window.PK || {};

PK.ACTIONS = [
  { id: "general", icon: "pen", title: "General", about: "Clear and ready to act on, in your voice" },
  { id: "debug", icon: "bug", title: "Find the cause", about: "Evidence first, then any fix" },
  { id: "plan", icon: "clipboard", title: "Plan first", about: "A plan to approve before changes" },
  { id: "review", icon: "search", title: "Review", about: "Findings backed by evidence" },
  { id: "tests", icon: "checks", title: "Testable requirements", about: "Behaviour you can check" },
  { id: "handoff", icon: "swap", title: "Session handoff", about: "Facts, unknowns and next steps" },
];

PK.SAMPLES = {
  short: {
    rough: "search is slow when i type fast in the notes list, i think it runs every key. can you make it wait a bit, dont change how results look",
    rewrite:
      "Typing quickly in the notes list search feels slow. I think it runs a search on every key press.\n\nPlease check whether that is the cause. If it is, make the search wait until I pause typing. Keep the results looking exactly as they do now.",
  },
  long: {
    rough:
      "ok so the export thing. people export a notebook and if its big it just hangs, no progress nothing, and if you close the tab its gone. i want it to run in the background and tell you when done. also the file names are bad, all called export.zip. keep the old button where it is. and dont touch import, that is somebody elses. maybe also a cancel. tests please, the last time we changed export it broke attachments and nobody noticed for a week",
    rewrite: [
      "Please rework notebook export so that a large notebook no longer hangs the page.",
      "## What happens today",
      "When someone exports a big notebook, the page hangs. There is no progress and no message. If they close the tab, the export is lost and they have to start again.",
      "Every exported file is also called `export.zip`, so people who export several notebooks cannot tell the files apart.",
      "## What I want instead",
      "- The export runs in the background. The person can keep working, move to another notebook, or close the tab.\n- They are told when the file is ready, and can download it from that message.\n- If the export fails, they are told that too, with a reason they can understand and a way to try again.\n- While it runs, they can see that it is running. Real progress is better than a spinner, but only if the number is true.\n- The file name says which notebook it came from and the day it was exported.",
      "## Cancel",
      "I would like a way to cancel a running export. I am less sure about this one. If it adds a lot of work, tell me what it would cost and leave it out of the first version.",
      "## What must stay the same",
      "- The Export button stays where it is now, with the same label.\n- Do not touch import. Somebody else is working on it, and I do not want the two changes to collide.\n- What is inside the exported file does not change: same folders, same note format, same attachments.",
      "## Please be careful with attachments",
      "The last time we changed export, attachments broke and nobody noticed for a week. I want that to be impossible this time, so please write tests before you change the behaviour:",
      "- A notebook with images and files exports with every attachment present, and each one opens.\n- Two attachments with the same name in different notes both survive.\n- A note that points to a missing attachment does not stop the export. The person is told which one is missing.\n- An empty notebook still gives a valid file.\n- A large notebook finishes with the tab closed.",
      "## How I would like you to work",
      "Start by reading how export works today and tell me what you find, including anything that makes the background approach harder than it sounds. Point to the files you mean.",
      "Then write the tests and show me that they pass on the current code, except the ones that describe the new behaviour. After that, make the change in small steps, so that I can look at each one on its own.",
      "When you are done, tell me what you checked, what you did not check, and anything you noticed nearby but left alone. If you have to choose between finishing sooner and keeping attachments safe, keep attachments safe.",
    ].join("\n\n"),
  },
  first: {
    rough: "make a small page for the reading club, next meeting date, the book, who brings snacks. one page no login, i edit the text myself",
    rewrite:
      "Please build a one-page site for our reading club. It should show:\n\n- the date of the next meeting\n- the book we are reading\n- who is bringing snacks\n\nThere is no login. I want to change the text myself, so keep it in one simple file and tell me which file that is.",
  },
};

PK.MORE_TYPING = ". also it should work on the archive list";

/** What the pretend model answers. Text nobody prepared gets a plain tidy-up. */
PK.answerFor = (source) => {
  const known = Object.values(PK.SAMPLES).find((s) => source.startsWith(s.rough) || source === s.rewrite);
  if (known) {
    const extra = source.endsWith(PK.MORE_TYPING) ? "\n\nThe same change should apply to the archive list." : "";
    return known.rewrite + extra;
  }
  const t = source.trim();
  return `${t[0].toUpperCase()}${t.slice(1)}${/[.!?]$/.test(t) ? "" : "."}\n\nTell me what you changed and what you checked.`;
};

PK.FAILURES = {
  error: {
    pill: "Couldn't rewrite",
    title: "The rewrite didn't work",
    body: "The model returned an error: too many requests right now. Your prompt is unchanged.",
    hint: "This usually clears in a minute.",
  },
  timeout: {
    pill: "Took too long",
    title: "No answer after 25 seconds",
    body: "PromptKit stopped waiting. Your prompt is unchanged.",
    hint: "If this keeps happening, pick a faster model in Settings, under PromptKit.",
  },
};
