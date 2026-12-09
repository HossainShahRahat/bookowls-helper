# 📚 Book Owls BD Helper

A Chrome extension for the **Book Owls BD** office team. It works on top of **Shopify admin** and the **Pathao Merchant panel** to make daily order work faster: order entry into Pathao, a missing-books notepad, and small tweaks that make Shopify's order page easier to read.

- Plain JavaScript, HTML and CSS. No frameworks, no build step, no npm.
- All data stays in your own browser (`chrome.storage.local`). Nothing is sent to any server.
- Every feature lives in its own file, so new features can be added without touching the others.

> **Version:** 1.5.3 · **Manifest:** V3 · **Browser:** Google Chrome (or any Chromium browser, e.g. Edge, Brave)

---

## ✨ Features

### 1. Shopify order page tweaks
Shopify's own page and layout stay the same, with these additions:

| What | How it works |
|---|---|
| **Phone format** | Every phone number on the order page is shown as `01XXXXXXXXX`: no `+880`, spaces or dashes. Longer numbers such as order IDs are never changed. |
| **📍 Map icon** | A pin after the first line of the shipping address. One click opens Google Maps in a new tab. |
| **🗺 Map preview** | A small Google Map under the shipping address. **Address / Area** switch: *Area* searches only the area names, for messy addresses. |
| **☐ Missing checkboxes** | A checkbox beside every product. Tick the missing books and press **📝 Add N to missing**. Books already in the notepad show a green tick. |

**Address cleaning for the map:** customer addresses often include directions. Before searching, the extension removes them:

```
Customer wrote:  House 9,Road 13 ( Road 12 diye dhukte hobe,Building name-BPL Supreme),
                 Block C,Banasree,Rampura,Dhaka-1219 / Banasree 1219
Map searches:    Road 13, Block C, Banasree 1219, Rampura, Dhaka 1219, Bangladesh
Area mode:       Block C, Banasree, Rampura, Dhaka, Bangladesh
```

The grey **Map search:** text under the map shows the shortened search used **only for the map**. Pathao always gets the full address.

The cleaning removes text in brackets, house, flat and floor numbers, `Vill:` / `Post:` / `Thana:` labels, repeated areas, and Shopify's own button labels.

### 2. 🚚 Send to Pathao (Shopify → Pathao)
On a Shopify order page, press **🚚 Send to Pathao**:

- **Normal orders:** sent straight away, with no form. A short message confirms it: *"✓ Sent 32258 · Sabiha Rahman · ৳330 — go to your Pathao tab"*.
- **"Dispatch with previous / next order":** a small form opens to **add the other orders' prices** (same-customer orders are added automatically, see below). **✓ Confirm & send to Pathao** sends it.

What is sent:
- Recipient name, phone and the **full shipping address, exactly as the customer wrote it**, plus `Bangladesh`. Shopify's separate city line is only added when the address doesn't already contain it, e.g. `Nowrotan Colony, Property mansion ,flat no c-1 ,New Bailey Road ,Dhaka, Bangladesh`. Works with both "Shipping address" and "Shipping and billing address". If Shopify shows more than one copy of the address, the fullest one is used.
- **Amount to collect** and **Item Description & Price**, decided by the note rules below.

Your **already-open** Pathao tab receives it. On the **Create Order** page the form is filled automatically:

| Pathao field | Filled with |
|---|---|
| Recipient's Phone | `01XXXXXXXXX` |
| Recipient's Name | shipping name |
| Recipient's Address | shipping address |
| Amount to Collect | see rules |
| Item Description & Price | `PAID` when the note says paid |

Amount to Collect is filled **last**, and for 10 seconds the extension puts values back if Pathao clears them (Pathao redraws Delivery Details after it picks the area). Boxes you type in yourself are never overwritten. Filled boxes get a green outline. **The extension never presses Create Order**: staff check City / Zone / Area and submit themselves.

#### Note rules

The price is read **automatically** for every order. The only time you type it yourself is a **dispatch with previous / next order** note.

| Note says | Amount to collect | Item Description & Price |
|---|---|---|
| `paid` (also `পেইড`) | `0` | `PAID` |
| `dispatch with previous` / `next` | **you enter it** (combine, see below) | `PAID` only if the note also says paid |
| `unpaid`, `not paid`, `advance`, `partial`, `due` | Shopify **Balance**, or **Total** if no Balance line (never counted as paid) | — |
| anything else / no note | Shopify **Balance**, or **Total** if no Balance line | — |

Where the price comes from:
1. Shopify's **Balance** line (also "Amount due" / "Outstanding").
2. **No Balance line** (e.g. the order was marked paid in Shopify by hand) → the order **Total** (books + delivery).

"Paid" is confirmed **only by the note**. Shopify's own Paid status is ignored. If Shopify shows Balance ৳0 but the note doesn't say paid, the panel shows a yellow warning to check the order. The panel always shows where the price came from (Balance or Total).

#### 🔗 Combine orders (same customer)
- A "dispatch with previous/next" note starts a **combine list** for that customer, matched by phone number.
- Every other order of the same customer that you open is **added automatically** with its Balance (৳0 if that order's note says paid).
- The form shows the running total, e.g. `330 + 450 = ৳780`. Prices can be edited, orders removed, and extra prices added (**＋ Add more price**).
- **✓ Confirm & send to Pathao** sets the amount and sends it.
- The list clears after sending, or after 7 days.

### 3. 📝 Missing notepad
- An editable text panel for missing books, in this format:
  ```
  32258
  Ponchashtomo Shohor - Humayun Ahmed - Paperback

  32301
  Atomic Habits (Bangla) - Hardcover
  ```
- Ticked books are added by **📝 Add N to missing**. You can also type, edit or delete anything by hand.
- **Copy all** whenever you need it. Nothing is copied automatically.
- It's the same notepad everywhere: the **📝 Missing** button on Shopify and Pathao, and the toolbar popup.

### 4. Popup (toolbar icon)
- The missing notepad, with **Copy all** and **Clear**.
- **🚚 Send to Pathao**: sends the Shopify order (or opens the price form for dispatch orders), or fills the form on Pathao's Create Order page, even when the page buttons are hidden.
- **⚙ Show on page**: show or hide the 🚚 Send to Pathao button, the 📝 Missing button and the map preview. Hiding a button doesn't turn off its feature.

---

## 📦 Installation

1. Download this repository (**Code → Download ZIP**) and unzip it somewhere permanent, e.g. `Documents/bookowls-helper`.
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and choose the folder that contains `manifest.json`.
5. Pin the extension: puzzle icon → 📌 **Book Owls BD Helper**.
6. Refresh any open Shopify or Pathao tabs.

### Updating
1. Replace the files in the folder with the new version.
2. On `chrome://extensions`, press **↻ (reload)** on the extension.
3. Refresh your Shopify and Pathao tabs.

Tabs left open during an update show *"Book Owls Helper was updated — click here or press F5"*. That's expected.

---

## 🧭 Daily use

**Send to Pathao**
1. Keep Pathao's **Create Order** page open in one tab.
2. Open the order in Shopify → **🚚 Send to Pathao**.
3. Switch to the Pathao tab. The form is filled. Check City / Zone / Area, then **Create Order**.

**Dispatch with previous / next order**
1. Open the order whose note says *dispatch with next/previous*. The price form opens.
2. Open the same customer's other order. Its price is added automatically (or use **＋ Add more price**).
3. **✓ Confirm & send to Pathao**.

**Missing books**
1. On the order, tick the missing books → **📝 Add N to missing**.
2. Open the notepad from the **📝 Missing** button or the toolbar icon → **Copy all**.

---

## 🗂 Project structure

```
bookowls-helper/
├── manifest.json              Chrome reads this: which files load on which site
├── core/
│   ├── storage.js             Saving/loading, missing notepad, display options
│   ├── core.js                Feature registry, toasts, URL watcher, update-safe timers
│   ├── rules.js               Book Owls business rules (note, phone, address, map query)
│   ├── combine.js             Combine list for same-customer orders
│   ├── dom.js                 Helpers to read Shopify's page (incl. shadow DOM)
│   ├── main.js                Starts every feature (loaded last)
│   └── boh.css                Styles for everything the extension adds
├── features/                  One file per feature
│   ├── shopify-order-reader.js  Reads name, phone, address, note, balance, items
│   ├── shopify-tweaks.js        Phone format, map icon & preview, missing checkboxes
│   ├── pathao-panel.js          🚚 Send to Pathao, price form for dispatch orders
│   ├── pathao-autofill.js       Fills Pathao's Create Order form
│   ├── missing-notepad.js       📝 Missing notepad panel
│   └── status-badge.js          📝 Missing button
├── map/
│   ├── map-frame.html         Small page that holds the Google Map preview
│   └── map-frame.js
└── popup/                     Toolbar popup (notepad, Send to Pathao, settings)
    ├── popup.html
    ├── popup.css
    └── popup.js
```

### Adding a new feature
1. Create `features/my-feature.js`:
   ```js
   (function () {
     function start() {
       // your code: runs once when the page loads
     }
     BOH.register({ id: 'my-feature', name: 'My feature', site: 'shopify', start }); // or 'pathao'
   })();
   ```
2. Add `"features/my-feature.js"` to the right `js` list in `manifest.json`, **before** `core/main.js`.
3. Reload the extension and refresh the page.

Useful helpers:

| Helper | Use |
|---|---|
| `BOH.toast(msg, 'ok' \| 'warn' \| 'error')` | Short message on screen |
| `BOH.on('order', (order, group) => …)` | Runs whenever a Shopify order has been read |
| `BOH.shopify.readOrder()` | Read the current order |
| `BOH.store.get(key, fallback)` / `BOH.store.set(key, value)` | Save and load data |
| `BOH.every(ms, fn)` | Repeating timer that stops itself after an extension update |
| `BOH.onUrlChange(fn)` | Runs when Shopify changes page without reloading |

---

## 🔐 Privacy & permissions

- **Permission used:** `storage`, to save the notepad, combine lists and settings in your browser.
- **Runs only on:** `admin.shopify.com` and `merchant.pathao.com`.
- **Map preview:** sends the cleaned shipping address to Google Maps to draw the map, the same as searching it on Google Maps yourself.
- No analytics, no tracking, no outside servers. Customer data never leaves your browser except for the map search above.

---

## ⚠️ Known limits

- Shopify and Pathao change their pages from time to time. If a feature stops finding something, it shows a warning instead of guessing, and the selectors may need an update.
- The map is only as good as the address the customer typed. Use **Area** mode for messy addresses.
- The extension fills the Pathao form but **never submits it**. A person always checks and clicks **Create Order**.
- Built for **one Shopify store** (Book Owls BD) and Bangladesh phone numbers and addresses.

---

## 🛠 Troubleshooting

| Problem | Fix |
|---|---|
| Buttons don't appear | Refresh the tab. Check the extension is enabled at `chrome://extensions`. |
| "Book Owls Helper was updated" message | Press F5. This happens after every update to tabs that were open. |
| Old errors on the extension's Errors page | Click **Clear all**. Old entries stay until cleared. |
| Pathao form not filled | Make sure the Pathao tab is on **Create Order** and was refreshed after the update, then use **📋 Fill from Shopify**. |
| A box on Pathao shows ✗ not found | Pathao changed its form. Use the **Copy** button for that value, then **⬇ Save field report** and update the selectors. |
| Map shows a wrong place | Try **Area** mode. The grey text next to the switch shows exactly what was searched. |

---

## 📝 Changelog (short)

| Version | Changes |
|---|---|
| 1.5.3 | Address exactly as the customer wrote it + Bangladesh; city line not repeated |
| 1.5.2 | Address read part by part, skipping Shopify's address menu (its button names could become the customer name). Map text labelled "Map search" |
| 1.5.1 | Merchant Order ID is no longer filled in Pathao |
| 1.5.0 | Full shipping address (fullest copy, all lines). **Send to Pathao** sends directly; the form only opens for dispatch orders to add prices |
| 1.4.1 | No Balance line → Total (orders marked paid by hand in Shopify still collect the Total unless the note says paid); warning when Balance is ৳0 without a paid note |
| 1.4.0 | Price always automatic; manual entry only for "dispatch with previous/next" notes. Balance fallback: Total − Paid; "Amount due" label |
| 1.3.6 | Pathao: Amount to Collect filled last and kept in place for 10 s (Pathao redraws/clears it after picking the area) |
| 1.3.5 | Map loads faster: never hidden while reading, starts as soon as the address appears |
| 1.3.4 | Keeps re-checking the order after a page refresh; picks the right shipping box |
| 1.3.3 | Ignores Shopify's button labels when reading the address |
| 1.3.2 | Fixes: notepad focus, checkboxes after Shopify redraws, safe extension updates |
| 1.3.0 | Address cleaning for maps, Address / Area switch |
| 1.2.0 | Map preview, show/hide settings, Pathao entry button in popup |
| 1.1.0 | Missing checkboxes + editable missing notepad |
| 1.0.0 | Phone format, map icon on Shopify's own page |
| 0.7.0 | Combine same-customer orders automatically |
| 0.6.0 | Exact Pathao form filling |
| 0.4.0 | Send to Pathao, price calculator |
| 0.3.0 | Pathao entry panel, note rules |
| 0.1.0 | First version: extension skeleton, missing list |

---

## 👤 Made for

**Book Owls BD**: internal office tool. Not affiliated with Shopify or Pathao.
