# LawGuard — Digital FIR Registry

A web platform for filing, tracking, and cryptographically verifying police
First Information Reports (FIRs). Built with vanilla JavaScript (ES modules)
and Firebase, with optional MetaMask wallet login.

Every FIR filing and edit is appended to a hash-chained "immutable log," so
anyone — a citizen, an officer, or the public — can check whether a case
record still matches what was originally filed.

---

## Features

- **Role-based dashboards** — separate views and permissions for citizens
  (`user`), investigating **officers**, and **admins**.
- **Two login methods** — email/password, or MetaMask wallet (with
  signature verification against the connected address).
- **FIR lifecycle** — citizens file an FIR → an admin assigns it to an
  officer → the officer investigates, updates status/remarks, and can edit
  the record → status moves through `Filed → Under Investigation → Closed`.
- **Tamper-evident record-keeping** — every FIR creation and edit is
  hashed and chained (SHA-256) into an `immutableLogs` collection. The same
  hashing logic is used to write a block and to later verify it, so
  verification is meaningful rather than decorative.
- **Public case lookup** (`verify.html`) — anyone can check a case's status
  and integrity by FIR ID, without logging in. No personal/complainant
  details are shown on this page.
- **Audit log** — key admin/officer actions (status changes, assignments,
  promotions) are written to an `audit_logs` collection.

---

## Tech stack

- **Frontend:** Plain HTML + vanilla JavaScript (ES modules), no framework.
- **Backend:** Firebase Authentication + Firestore (no custom server).
- **Wallet login:** [ethers.js](https://docs.ethers.org/) v5 + MetaMask.
- **Hashing:** [crypto-js](https://github.com/brix/crypto-js) (SHA-256).
- **Styling:** Plain CSS, no framework — see [Design system](#design-system) below.
- **Bundling:** the `<script type="module" src="....bundle.js">` tags
  assume a bundler (e.g. esbuild/webpack/vite) turns each entry `.js` file
  into the matching `*.bundle.js`. No bundler config is included here —
  wire up your own, mapping each page's script (see table below).

---

## Project structure

```
firebase.js          Firebase app init (Auth, Firestore, Storage)
guard.js             requireAuth(): auth + optional role gate, shared by every page
immut.js             Hash-chain logic: addImmutableRecord() / verifyChain()
utils.js             escapeHtml() — used anywhere user text is rendered as HTML
accountLink.js        linkEmailToAccount() — add email/password to a wallet-only account

index.html / .css              Public landing page
index1.html / .css   + index1.js   Login / signup / MetaMask login  (bundle: auth.bundle.js)
metamaskAuth.js                    MetaMask connect + signature verification

fir_form.html / .css + fir.js      File a new FIR                  (bundle: fir.bundle.js)
edit_fir.html / .css + edit_fir.js Edit an FIR (officer/admin only) (bundle: edit_fir.bundle.js)

admin_dash.html / .css + admin_dash.js     Admin console            (bundle: admin_dash.bundle.js)
officer_dash.html / .css + officer_dash.js Officer dashboard        (bundle: officer_dash.bundle.js)
user_dash.html / .css + user_dash.js       Citizen dashboard        (bundle: user_dash.bundle.js)
verify.html / .css + verify.js             Public case lookup       (bundle: verify.bundle.js)

theme.css             Shared design system (colors, type, components) — loaded by every page
test_index.js         Empty placeholder — not wired into any page
```

---

## Setup

1. **Create a Firebase project** with Authentication (Email/Password and
   Anonymous providers enabled) and Firestore.
2. **Update `firebase.js`** with your project's config object (the values
   currently in there are placeholders/example values — replace them).
3. **Firestore collections** (created automatically on first write, no
   manual setup needed):
   - `User` — one doc per account, keyed by Firebase Auth UID. Fields:
     `name`, `email`, `role` (`"user" | "officer" | "admin"`), `wallet`,
     `displayName`, `createdAt`, etc.
   - `FIRs` — one doc per case, keyed by the generated FIR ID
     (`FIR-YYYYMMDD-XXXXXX`).
   - `immutableLogs` — append-only hash-chain entries, one per FIR
     creation/edit.
   - `audit_logs` — append-only admin/officer action log.
4. **Bundle and serve.** Point your bundler at each page's entry script
   (table above) and serve the `.html` files + `theme.css` + per-page
   `.css` files as static assets alongside the generated bundles.
5. **Create your first admin.** Sign up normally (accounts default to
   `role: "user"`), then manually set that user's `role` field to
   `"admin"` in the Firestore console — there's no self-service way to
   become an admin, by design.

### ⚠️ Firestore Security Rules (required, not included)

This app's role checks (`guard.js`) are a **UX convenience, not a
security boundary** — anyone can call the Firestore SDK directly from a
browser console and bypass the JS entirely. You must write Firestore
Security Rules that independently enforce, at minimum:

- Only a document's own user (or an admin) can read/write their `User`
  doc; only an admin can change `role`.
- Only `user`/`officer` accounts can create `FIRs` docs; only the
  assigned officer or an admin can update one.
- `immutableLogs` should be **create-only** for authenticated
  users/officers/admins and **never updatable or deletable** by anyone —
  this is what actually makes the hash chain tamper-evident. Without this
  rule, someone could edit a log entry directly and the "immutable" log
  isn't.
- Decide how public `FIRs` reads should be for `verify.html` (e.g. allow
  reading only `status` and `firId`, not complainant details) — right now
  the page itself doesn't render personal details, but that's a UI
  choice, not a data-access guarantee.

---

## Roles

| Role | Can do |
|---|---|
| **user** (citizen) | File an FIR, view their own FIRs' status, verify any FIR's integrity |
| **officer** | View/update status & remarks on FIRs assigned to them, edit those FIRs, verify integrity |
| **admin** | View/assign all FIRs, promote users to officer/admin, verify all FIR chains |

Signup always creates a `user`-role account — promotion to officer/admin
happens only through the admin console.

---

## How verification works

1. **On creation** (`fir.js`) and **on edit** (`edit_fir.js`), the FIR's
   content (a fixed set of fields — see `extractFirContent()` in
   `immut.js`) is hashed and chained to the previous block's hash, then
   appended to `immutableLogs`.
2. **On verify** (`verifyChain()` in `immut.js`, used by every
   dashboard and by `verify.html`), the chain is recomputed block by
   block and the FIR's *current* content is re-hashed and compared
   against the last logged block. A mismatch anywhere returns a specific
   failure reason (`CHAIN_TAMPERED`, `FIR_TAMPERED`, `FIR_MISSING`).

Fields like `status`, `officerRemarks`, `assignedOfficerId`, and
timestamps are intentionally excluded from the hash — those are expected
to change during an investigation and shouldn't trigger a false
"tampered" result.

---

## Design system

All pages share `theme.css` (colors, typography, buttons, cards, forms,
tables, and the "stamp" component used for status/verification results),
plus one page-specific `.css` file each for layout details unique to
that page. See `theme.css`'s header comment for the design rationale.

---

## Known limitations

- No Firestore Security Rules are included (see above) — this is the
  single most important thing to add before any real deployment.
- Wallet "authentication" verifies the signature client-side only; real
  assurance that a `User` doc's `wallet` field is genuinely owned by that
  account requires server-side verification (e.g. a Cloud Function)
  before trusting it.
- Anonymous auth is per-device/per-browser, so the same wallet connecting
  from a new browser creates a separate account rather than restoring the
  original one.
- No pagination — admin views (`loadAllFIRs`, `loadUsersForPromotion`)
  fetch entire collections client-side; fine for small datasets, not for
  production scale.
- No automated tests included.