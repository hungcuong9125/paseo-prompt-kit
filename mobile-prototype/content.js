// Invented sample text for the prototype: no real prompts, names or keys.
window.PK_CONTENT = {
  agentTitle: "fix-login-speed",
  agentRepo: "acme/storefront",
  otherTitle: "docs-refresh",
  model: "Sonnet 4.5",
  transcript: [
    "I checked the build: the bundle for the login route is 1.8 MB and most of it is images.",
    "Tell me what you want to do next.",
  ],
  otherTranscript: ["The README now lists the three install paths. Want me to add screenshots?"],

  shortOriginal:
    "hey can u look at the login page its slow on mobile, maybe the images? dont touch the api. also add a test if it makes sense",
  shortRewrite:
    "Find why the login page loads slowly on mobile and fix it.\n\n" +
    "- Measure first: load the page at a phone-sized viewport and confirm whether the images are the cause before changing anything.\n" +
    "- Do not change the API.\n" +
    "- Follow how the codebase already loads images.\n" +
    "- If the cause can be tested, add a test that fails without the fix.\n\n" +
    "Done when the login page loads noticeably faster on mobile and the new test passes.",
  typedMore: " also the signup page",

  longOriginal:
    "ok so the export thing for invoices, people keep asking for csv and the pdf one is broken when there are more than like 200 lines, it cuts off. " +
    "i want csv and pdf both, same columns, and the date format should follow the account setting not always US. big accounts time out so maybe do it in the background and email a link? " +
    "dont break the existing pdf link that support sends around. check how reports export does it, i think thats similar. tests pls, and dont add a new library for csv if we have one already",
  longRewrite: [
    "Rework invoice export so it offers both CSV and PDF, handles large invoices, and keeps the existing PDF link working.",
    "## What is wrong today",
    "- A PDF export of an invoice with more than about 200 lines is cut off.",
    "- There is no CSV export, and people keep asking for one.",
    "- Large accounts hit a timeout while the export runs.",
    "## What to build",
    "1. **Both formats, same columns.** CSV and PDF list the same columns in the same order. Reuse the column list the PDF uses today rather than defining a second one.",
    "2. **Dates follow the account.** Format every date with the account's date setting instead of always using the US format.",
    "3. **No truncation.** A PDF of any length includes every line. Paginate rather than cut.",
    "4. **Large exports in the background.** When an export would run too long, run it in the background and email the user a link to the file when it is ready. Decide the threshold from how the request actually behaves, and say what you chose.",
    "5. **Keep the existing PDF link.** The PDF link support already sends to customers must keep working with the same URL and the same result for small invoices.",
    "## How to work",
    "- Find the cause of the truncation before changing the PDF code, and tell me what it was.",
    "- Look at how the reports export is built and follow the same approach where it fits; I expect it to be similar.",
    "- Do not add a new library for CSV if the project already has one. Check first.",
    "- Keep the change scoped to invoice export.",
    "## Tests",
    "- A PDF test with more than 200 lines that fails on the current code.",
    "- A CSV test that checks the columns and a non-US date format.",
    "- A test that the existing PDF link still returns the same file for a small invoice.",
    "- A test for the background path: the email with the link is sent once the file is ready.",
    "## Done when",
    "Both formats export every line with the account's date format, large accounts no longer time out, the old PDF link behaves as before, and the tests above pass.",
    "If anything here conflicts with how the reports export works, stop and ask me before choosing.",
  ].join("\n"),

  draftOriginal: "set up the project, check node version and run the tests first, tell me whats failing",
  draftRewrite:
    "Set up this project and run its tests before changing anything.\n\n" +
    "- Check which Node version the project expects and whether it matches the one installed.\n" +
    "- Install the dependencies the way the project's own docs describe.\n" +
    "- Run the full test suite.\n\n" +
    "Then tell me which tests fail and the error for each. Do not fix anything yet.",

  actions: [
    { id: "general", title: "General", desc: "A clear instruction the agent can act on", icon: "sparkles" },
    { id: "bug", title: "Bug report", desc: "Steps, expected and actual", icon: "bug" },
    { id: "plan", title: "Plan first", desc: "Ask for a plan before any change", icon: "list" },
    { id: "review", title: "Review request", desc: "What to check, and how", icon: "eye" },
    { id: "shorter", title: "Shorter", desc: "The same ask in fewer words", icon: "scissors" },
    { id: "question", title: "Question", desc: "Keep it a question, make it clear", icon: "help" },
  ],

  errorReason: "The rewrite left out a protected path, so PromptKit refused it.",
  errorPath: "src/login/page.tsx",
  errorCode: "OUTPUT_LITERAL_MISSING",
  models: ["Sonnet 4.5", "Opus 4.5", "Haiku 4.5"],
};
