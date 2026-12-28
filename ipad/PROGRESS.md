# Where the iPad app stands (28 Dec 2026, evening)
- Nothing is live: the server part (server/ipad.js, server/once.js, server/owner/ and small changes in other server files) waits on this branch for the owner's yes. Nothing goes to Apple, TestFlight included, before the whole app is built and has passed the full test rounds.
- Every part is written and joined (29 parts in src/modules/index.js). Findings of the first check: /mnt/project-files/ipad-app/checks/*.md.

## Fixed since the first check
Double entries after a lost answer (server/once.js), SMS texts lost on saving the website, sharing files, lock cover over sheets, dark version, discount / points / Fonepay money kept per order (billing/store.js "sides", bills/paidIn.js), waiting chat messages can be deleted, long notes, "Needs you" first in one column, profit not called profit before the costs are written, a renamed size keeps its recipe and stock count, letters after "Keep mine", late stock counts, unsaved design when iPadOS closes the studio, picture from the photo maker onto a menu item, weekly ideas off until switched on, pictures of counter-only items, notifications joined to the app, supplier bill pictures in full backups, notes at the top of the page instead of over the buttons.

## Still to do
- Test rounds 1 and 2 are done and fixed (28 Dec 2026; findings and what was fixed: project files, ipad-app/round1 and round2). Round 3 follows, then again until nothing is left.
- Large text at 590 wide: only an iPad can show it. The old staff app's "Mark paid" on an order with a waiting bill leaves that bill waiting.
- iPad simulator (GitHub workflow owner-test-ios, "[sim]" in a commit message) with both 3D cafes. EAS project id, Apple push key.
- Then one single ask: server live, one command on the Mac, TestFlight.
