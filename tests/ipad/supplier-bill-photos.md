# Testing the reading of real supplier bills

The reading of supplier bills (`server/owner/supplier-read.js`) has only been tried with made-up bills and a stand-in for Claude.
Whether it can read real handwritten Nepali bills is **not known yet**. This is how to find out once the owner gives photos.
Until then the app says "Handwritten Nepali bills are still being tried out, so check every line", and nothing counts before Arpana saves it.

## What is needed from the owner

- 20 to 30 photos of real bills, taken the way Arpana will take them (iPad or phone, on a table, normal light, not chosen for being neat):

  | Kind | At least |
  | --- | --- |
  | Handwritten in Nepali (dairy, vegetables, small shops) | 10 |
  | Handwritten in English, or both mixed | 5 |
  | Printed bills with VAT or PAN | 4 |
  | Carbon copies, faint, folded or stained | 3 |
  | Two pages, or an old balance (पुरानो बाँकी) added | 2 |

- For each bill, someone who can read it says what is on it (see the truth sheet).
- A yes to the cost. Every reading uses the paid Claude credit. My estimate, from the size of the request and not measured: about
  $0.03 to $0.05 for a normal reading (Sonnet) and $0.10 to $0.20 for "Read again more carefully" (Opus), so $4 to $8 for 30 bills read both ways.
  Read three bills first and take the real price from the app ("Claude credit used this month"). Nobody runs this without the owner's yes.

**The photos and the truth sheet never go into this repository: it is public**, and bills hold names, phone numbers and PANs. Keep them in a
folder outside it (for example `~/supplier-bill-photos`), and delete them when the test is over.

## The truth sheet

One JSON file beside each photo with the same name (`bill-01.jpg`, `bill-01.json`), written by a person **before** seeing what Claude read:

```json
{ "kind": "nepali-hand", "supplier": "…", "date": "2083-09-12", "bill_number": "482", "discount": null, "vat": null, "total": 8710,
  "lines": [{ "written": "दूध", "english": "Milk", "quantity": 20, "unit": "litre", "price": 120, "total": 2400 }] }
```

A figure that the person cannot read either is `"unreadable"`. Claude is right when it marks that one as not sure.

## Running it

1. Start a test cafe on a computer (`sh tests/ipad/start.sh 3210`) with the real key in `ANTHROPIC_API_KEY`, without `OWNER_CLAUDE_URL`, and
   with `OWNER_CLAUDE_MONTHLY_USD=10` as a stop. Never on the live website: its stock, expenses and month limit would change.
2. For each photo, over the same addresses the app uses: `POST /api/admin/supplier-bills` { id }, `POST …/<id>/file?fid=…` (the photo),
   `POST …/<id>/read` { careful: false }, then `GET …/<id>` until `reading` is gone. Keep the answer in a file. Do not save the bill.
3. Again on new bills with `careful: true`.
4. Compare with the truth sheet by a small script (written then, with the real files at hand), and look at every difference by eye.

## What is counted

| What | Why | Good enough |
| --- | --- | --- |
| **Wrong but called "sure"**: a quantity, price or line total that is wrong and not marked in any way | The worst fault: it slips past her | at most 1 of 100 figures |
| A line that is missing or made up, and the bill's sum does not show it | Also slips past | none |
| Lines with quantity, price and total all right | How much typing it saves | 90 of 100 printed, 75 of 100 handwritten |
| Total of the bill | Goes into the expenses | 98 of 100, or marked |
| Day (and the right calendar) | Decides month and price history | 95 of 100, or marked |
| Supplier known again on the second bill | Otherwise the shop is in the list twice | 95 of 100 |
| Lines matched to the wrong thing of the stock | Would add stock to the wrong thing | at most 1 of 100 |
| Right things marked as unsure | Too many, and she stops looking at the marks | at most 15 of 100 |
| Seconds and dollars for a bill | Is it worth it | under 40 s, under $0.06 (normal) |

Counted apart for each kind in the table above: a good average can hide that handwritten Nepali does not work.

## What follows from it

- **All good:** take the "still being tried out" sentence off (`Reading` in `ipad/src/modules/supplierbills/Main.js`).
- **Handwritten Nepali is weak, "carefully" is good:** use Opus from the start (`careful` in `server/owner/supplier-read.js`) and tell the owner what it costs.
- **Figures are mixed up (१ and 9, ५ and 4):** add the seen mix-ups to the instructions in `supplier-read.js`, then read **other** bills, not the same ones.
- **More than 1 of 100 wrong but "sure":** mark every handwritten line for checking, whatever Claude says, until it is better.
- **Handwritten Nepali does not work at all:** say so to the owner. The photo beside the form, the price history and writing by hand go on working.

After that the app measures itself: "How well bills are read" on the Bills page counts, for the bills she saves, how many lines needed no correction.
