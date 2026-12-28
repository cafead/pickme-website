# Where the iPad app stands (28 Dec 2026, evening)
- Nothing is live: the server part (server/ipad.js, server/once.js, server/owner/ and small changes in other server files) waits on this branch for the owner's yes. Nothing goes to Apple, TestFlight included, before the whole app is built and has passed the full test rounds.
- Every part is written and joined (29 parts in src/modules/index.js). Findings of the first check: /mnt/project-files/ipad-app/checks/*.md.

## Fixed since the first check
Double entries after a lost answer (server/once.js), SMS texts lost on saving the website, sharing files, lock cover over sheets, dark version, discount / points / Fonepay money kept per order (billing/store.js "sides", bills/paidIn.js), waiting chat messages can be deleted, long notes, "Needs you" first in one column, profit not called profit before the costs are written, a renamed size keeps its recipe and stock count, letters after "Keep mine", late stock counts, unsaved design when iPadOS closes the studio, picture from the photo maker onto a menu item, weekly ideas off until switched on, pictures of counter-only items, notifications joined to the app, supplier bill pictures in full backups, notes at the top of the page instead of over the buttons.

## Still to do
- Large text at 590 wide (base 10); half rupees on Money (money 3); 14 questions on "Paid online" (money 5); delivery charge named in website texts (site 2); bills 3 and 4 (whole list saved, colours by name); adding a review twice (bookings 2; server/once.js should cover it, verify); pale reel previews (studio 2); words refused by the photo maker (photos 4); profit 4 (compare only up to this hour); homepage gap under "Last 14 days" and the 7-day comparison (base 14, 15); profit answers in Ask Claude.
- Full test rounds: every feature, 1180x820, 820x1180 and 590x820, light and dark, against DESIGN.md. List everything, fix together, repeat.
- iPad simulator (branch owner-test-ios) and both 3D cafes there. EAS project id, Apple push key.
- Then one single ask: server live, one command on the Mac, TestFlight.
