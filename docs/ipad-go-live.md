# Putting the iPad app's server part live

Best moment: after the evening cash count, or before the morning one.

## Going back to the old version
1. Railway > pickme-cafe > pickmeclaude > Deployments: open the deployment before this one and press Redeploy.
2. Nothing has to be repaired: the old version reads everything the new one wrote. The cash drawer and the day's summary go back to the old way of counting.
3. If an iPad was signed out in Admin because it was lost: press "Sign out everywhere" or change the password. The old version does not know about single iPads, so that iPad would work again.

## What answers differently for the website, the staff app and the counter
- An order whose bill is paid cannot be marked "not paid": the owner cancels the bill first.
- Pressing "cash received", "QR seen" or "refunded" a second time says who did it already. The bill of a cancelled order cannot be paid.
- A discount on the bill changes the order's total, so the rider collects the discounted sum.
- An order ticked "paid" without saying how gets a bill that says Cash (it said Online).
- A new booking, message or review also rings the owner's phone, once each.
- "Cancelled" in Sales also counts cancelled bills whose order was not cancelled.
- An order that is still marked paid although its bill was cancelled (from before the update) can get a new bill and counts as sold again. Its cash is not added to the open drawer until that new bill is made.
- `ANTHROPIC_API_KEY` is shared with the design studio. If it is on Railway already, the iPad's AI parts are on from the first start (limit `OWNER_CLAUDE_MONTHLY_USD`, 60 USD a month).
