# Where the iPad app stands (28 Dec 2026, evening)
- Nothing is live: the server part (server/ipad.js, server/once.js, server/owner/ and small changes in other server files) waits on this branch for the owner's yes. Nothing goes to Apple, TestFlight included, before the whole app is built and has passed the full test rounds.
- Every part is written and joined (29 parts in src/modules/index.js). Findings of the first check: /mnt/project-files/ipad-app/checks/*.md.

- 29 Dec 2026: the server part is live, version 1 is on TestFlight. From the next version on, small fixes arrive by themselves (src/core/renew.js): a commit whose first line starts with [ipad-live] sends one (.github/workflows/owner-ipad-update.yml), only after the owner's yes for that fix. New packages or changes of app.config.js: node scripts/native-hash.js --bump, then a new version ([ipa] in the commit message, tools/send-owner-ipad.command).

## Fixed since the first check
Double entries after a lost answer (server/once.js), SMS texts lost on saving the website, sharing files, lock cover over sheets, dark version, discount / points / Fonepay money kept per order (billing/store.js "sides", bills/paidIn.js), waiting chat messages can be deleted, long notes, "Needs you" first in one column, profit not called profit before the costs are written, a renamed size keeps its recipe and stock count, letters after "Keep mine", late stock counts, unsaved design when iPadOS closes the studio, picture from the photo maker onto a menu item, weekly ideas off until switched on, pictures of counter-only items, notifications joined to the app, supplier bill pictures in full backups, notes at the top of the page instead of over the buttons.

## Still to do
- Test rounds 1 to 5 are done and fixed (project files, ipad-app/round1 to round5). An order whose money was given back stays cancelled (server.js; money-agrees.js tests it). Left: Sales holds the server about 0.6 s with a year of data (as the old summary does). Next: read simulator run 52396036366, fix what it shows, then the single ask. docs/ipad-go-live.md lists what changes for the staff when the server goes live.
- Large text at 590 wide: only an iPad can show it. The old staff app's "Mark paid" on an order with a waiting bill leaves that bill waiting.
- iPad simulator (GitHub workflow owner-test-ios, "[sim]" in a commit message) with both 3D cafes. EAS project id, Apple push key.
- For Apple: a review cafe (tools/review-cafe.sh, PM_REVIEW_SERVER, sign-in ID "review") so that the reviewer never sees the real cafe.
- Then one single ask: server live, one command on the Mac, TestFlight.
