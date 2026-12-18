# Cooperative Limited — Offline Demonstration

A standalone, browser-only copy of the cooperative management system, prepared for
demonstration and marketing. There is no Django backend and no API configuration.

- **Brand:** Cooperative Limited
- **Data:** an exported snapshot of the current application database (test data)
- **Storage:** browser `localStorage`, so demo changes survive a refresh in the same browser
- **Deployment:** static Vite build, ready for Vercel
- **Backend required:** none

## Run locally

From this folder:

```sh
npm install
npm run dev
```

Then open the URL Vite prints (default `http://localhost:8080`).

To build and preview the production output:

```sh
npm run build
npm run preview
```

## Demo accounts

The login password for every demo account is:

```text
demo
```

| Role | Portal | Staff ID / email | Password |
|---|---|---|---|
| Super Admin | Staff portal (`/staff/login`) | `0000` | `demo` |
| Super Admin (second account) | Staff portal | `0001` | `demo` |
| Administrator | Staff portal | `1221` | `demo` |
| Accountant + member | Staff portal or member portal | `1000` | `demo` |
| Member | Member portal | `1111` | `demo` |
| Member | Member portal | `1112` | `demo` |
| Member | Member portal | `1234` | `demo` |
| Member | Member portal | `2500` | `demo` |
| External Auditor | Staff portal | `adelani@gmail.com` | `demo` |

The main landing page at `/` is the member login. The staff portal is at
`/staff/login`.

### Lifecycle test profiles

| Flow | Staff ID | How to use it |
|---|---|---|
| New member registration | `3102` | Pending application in **Registration Requests**. Approve it as an administrator, then sign in with `3102` / `Member2026`. |
| Fresh public registration | any unused 4-digit ID, e.g. `3103` | Use **Sign Up** → **New member**. The new application appears in the staff registration queue. |
| Migrated member reactivation | `3101` | Use **Verify Your Identity** on the member login. The registered telephone is `08034567892`. Set a new password to complete onboarding. |
| Returning members | `1111`, `1112` | Already active; sign in with password `demo`. |

The public purchase tracking code `DP-2026-000001` is already trackable. New orders
placed from the shop generate their own `DP-YYYY-NNNNNN` code.

## What is live in the offline demo

- Member and staff login.
- All navigation, dashboards, ledgers, reports, requests, payments, stock, accounts,
  journal and administration views backed by the exported dataset.
- Global search and account statement views derived from the exported journal lines.
- General **Feedback**: submit as a member or staff user, then sign in as Super Admin
  and review, reply, and change status.
- **Market Survey**: active members can submit or update their buying and vendor
  response; the Super Admin can see the responses, demand summary, vendor interest,
  location breakdown and CSV export.
- New member registration submission and administrator approval.
- Migrated-member reactivation through Staff ID and telephone verification.
- Public shop orders and per-order tracking codes, plus payment-evidence submission.
- Generic edits that use the shared data tables, such as settings and role changes.
- Local image uploads (stored as data URLs in the browser).

## What is read-only

The Django business services are not running. Financial posting workflows therefore do
not execute; for example, loan approvals, journal posting, dividend reserve/allocation,
disbursement, payment settlement and stock receipt actions will show a message saying
the action is not available. Registration review, reactivation and public shop ordering
are handled by the browser mock API. The data is a snapshot, not a live demonstration of
the accounting workflows.

This is intentional: reproducing every backend financial rule in the browser would make
the demo a second backend and could produce misleading accounting data.

## Where the demo data lives

- `src/demo/snapshot.json` — the exported cooperative data, users, media references and
  fixed read fixtures.
- `src/demo/mockApi.ts` — the small browser-side API and persistence layer.
- `public/media/` — local copies of the member photos and product images.
- `src/shared/assets/images/cmsmcs_logo.png` — neutral Cooperative Limited logo
  placeholder. Replace this file with the final cooperative logo when available.

The snapshot preserves the exported database state plus the lifecycle test profiles
above. In particular, the current exported database has no general feedback records and
one Market Survey response. You can submit new feedback and survey responses live in the
demo.

## Reset the demo

Demo changes are saved in the browser under the key `cooperative-limited.demo.v1`.
To restore the original snapshot, open the browser console and run:

```js
window.cooperativeDemo.reset()
```

That clears locally made demo changes and reloads the application.

## Refresh the snapshot later

The snapshot was exported from the current cooperative backend. When you want to
refresh the demo data from that backend, run the optional utility from this folder:

```sh
python tools/export_demo_snapshot.py
```

It expects the sibling `cmsmcs/backend` checkout; set `CMSMCS_BACKEND` if that
location changes. The script writes `src/demo/snapshot.json`. It is not needed for
the browser demo or for Vercel deployment.

## Deploy to Vercel

The repository includes `vercel.json` with:

- build command: `npm run build`
- output directory: `dist`

Import this folder into Vercel, or run `vercel` from the folder. No environment
variables or backend services are required.

If you prefer to deploy only the built files, run `npm run build` and upload the
`dist` folder as a static deployment. The build also carries a small `vercel.json`
inside `dist` so client-side routes such as `/staff/login` resolve to `index.html`.

## Scope note

This is a single-cooperative demonstration deployment. Each cooperative that receives
the application gets its own isolated snapshot; the demo does not combine data from
multiple cooperatives.
