# ParkEase — Detailed Project Report

**Project:** Parking discovery, reservation, and facility management  
**Project type:** College full-stack web application  
**Report date:** 14 November 2026  
**Basis:** Current repository implementation and recorded verification results

## Contents

1. Abstract and implementation status
2. Problem statement, objectives, and scope
3. Technology stack and architecture
4. Roles and application pages
5. Driver workflow and reservation lifecycle
6. Pricing, payments, and memberships
7. Operator facility management
8. Operator Pro
9. Administration
10. Notifications and Find My Car
11. Database design
12. Security and validation
13. Installation and operation
14. Testing and MySQL verification
15. Limitations and future development
16. Demonstration guide
17. Source module reference
18. REST API reference
19. Complete SQL schema
20. Dependency reference

## 1. Abstract and implementation status

ParkEase connects drivers looking for parking with operators managing parking facilities. Drivers search locations, compare prices, reserve a particular bay for a time window, complete simulated or Razorpay Test Mode checkout, and receive a QR pass. Operators manage their own listings, bay capacity, maintenance, rates, reservations, and vehicle arrivals. Administrators control approvals, account access, support, and platform activity.

The frontend uses Next.js and React. An Express REST API implements the business rules. A shared repository interface supports persistent local JSON storage and MySQL. Availability, ownership, membership privileges, prices, and lifecycle transitions are enforced on the server.

### 1.1 Implemented modules

- Authentication, driver/operator registration, profiles, roles, and account suspension.
- Parking discovery, map markers, filters, sorting, and paginated facility cards.
- Minute-based reservations, compatible bay selection, and authoritative quotations.
- Razorpay Test Mode checkout plus an optional offline UPI/card simulator, receipts, QR passes, extensions, and cancellation.
- Driver VIP membership, savings, EV watches, and support requests.
- Operator listing submission, image upload, variable capacity, maintenance, removal, and restoration.
- Operator Pro analytics, overstay alerts, scheduled pricing, and CSV/PDF reports.
- Administrative reservations, facilities, people, support, and account-audit consoles.
- Notification centre with persistent read receipts.
- Find My Car with a bay schematic and private floor/landmark notes.
- Integration verification with both JSON and MySQL storage.

### 1.2 Current storage and deployment status

**The existing running application has not been permanently switched to MySQL.** Its default configuration persists data in `backend/data/demo.json`. MySQL support is implemented and was verified using an isolated MySQL 8.4.13 server. Temporary verification databases were removed and that server was shut down afterward. Existing application data was preserved.

The application runs locally. A successful production build is not evidence of public deployment. The footer's “Live” label reflects a successful API health response; it is not a production uptime monitoring system or an indication of which storage adapter is active.

### 1.3 Simulation boundaries

The default simulator does not contact a bank or gateway. When configured with test keys, Razorpay checkout contacts the Razorpay Test API, verifies signatures and captured status, and records provider order/payment/refund references; no real money is charged. Live keys are deliberately rejected. QR passes encode booking IDs; operators perform gate actions in the application. Physical barriers, camera scanning, fast chargers, measured indoor navigation, and live concierge staffing are not connected. These software demonstrations should not be presented as functioning physical integrations.

## 2. Problem statement, objectives, and scope

### 2.1 Problem statement

Drivers can spend unnecessary time searching for parking, arriving without a confirmed space, and discovering prices only at the destination. Operators need a clear way to manage bays, maintenance, arrivals, reservations, and pricing. Administrators need visibility into the people and facilities using the platform.

ParkEase addresses these needs through one shared reservation system with distinct interfaces and server-enforced permissions.

### 2.2 Objectives

1. Allow advance reservation of a specific compatible bay.
2. Show clear prices, discounts, and fees before checkout.
3. Prevent conflicting bookings and unsafe inventory changes.
4. Give operators an ownership-scoped management workspace.
5. Demonstrate separate driver and operator paid plans.
6. Preserve reservations, receipts, notes, and account activity across restarts.
7. Verify relational storage and concurrency behavior with MySQL.
8. Support desktop and smaller-screen use.

### 2.3 Scope

The project handles cars, bikes, and EV bays. Facility records include names, addresses, coordinates, rates, amenities, approval state, and photos. Reservations associate a driver and vehicle with a bay, window, price, receipt, and lifecycle state.

The geographical catalogue is illustrative Delhi NCR inventory plus operator submissions. It is not a complete municipal parking feed. Ratings, sample photographs, and sample testimonials do not represent verified live facilities or customer reviews.

## 3. Technology stack and architecture

| Layer | Technology | Responsibility |
| --- | --- | --- |
| Interface | Next.js, React | Pages, state, forms, navigation, and dialogs |
| Styling | Tailwind CSS tooling and custom CSS | Responsive layouts, forms, cards, tables, and charts |
| API | Node.js, Express | Business rules, authentication, validation, and transactions |
| Relational storage | MySQL, mysql2 | Tables, constraints, pooled connections, and locking |
| Local storage | Persistent JSON | Default local demonstration adapter |
| Mapping | Leaflet, React Leaflet, OpenStreetMap | Facility markers and map interaction |
| Authentication | bcryptjs, jsonwebtoken | Password hashing and signed bearer tokens |
| Validation | Zod | Request constraints and validation errors |
| QR generation | qrcode | Pass images containing booking IDs |
| Upload processing | Sharp | Image decoding, resizing, metadata removal, and WebP output |
| Reporting | PDFKit | Operator PDF files |
| Icons | Lucide React | Vehicle and interface icons |
| Testing | Node.js test runner | Integration and policy verification |

React runs inside Next.js; it is not a separate second frontend. Next.js serves the interface and forwards API requests to Express.

### 3.1 Request flow

```text
Browser: React interface
        |
        | /api/* requests; bearer token when authenticated
        v
Next.js — 127.0.0.1:3000
        |
        | rewrite to API_URL or the default backend
        v
Express — 127.0.0.1:5001
        |
        | authenticate -> validate -> enforce policy -> transact
        v
Repository interface
        |                         |
        v                         v
JSON adapter                  MySQL adapter
backend/data/demo.json         InnoDB relational tables
```

Uploaded photos are stored separately from database rows. Map tiles and external directions need internet access. Bundled listing photos are served locally.

### 3.2 Architectural tradeoffs

The adapter interface allows a simple local demonstration and verification against a relational database. Pricing and entitlements are calculated on the server, rather than trusted from browser inputs.

Several management queries fetch records and filter or aggregate them in JavaScript, even in MySQL mode. This supports the college dataset and tested pagination cases, but a large deployment should move these operations into indexed SQL queries. Regular polling supplies updates; there is no WebSocket infrastructure.

## 4. Roles and application pages

### 4.1 Permission model

| Capability | Driver | Operator | Administrator |
| --- | --- | --- | --- |
| Browse approved parking | Yes | Yes | Yes |
| Create a driver reservation | Yes | No | No through driver booking endpoint |
| Read reservations | Own | Owned facilities | Platform-wide |
| Cancel | Own, subject to policy | No owner-cancellation privilege | Administrative action |
| Extend | Own | No | Authorized administrative endpoint |
| Check vehicles in/out | No | Owned facilities | Yes |
| Submit listings | No | Yes | Reviews submissions |
| Edit inventory/rates/photos | No | Owned facilities | Authorized management access |
| Approve listings | No | No | Yes |
| Activate Driver VIP | Yes | No | No |
| Activate Operator Pro | No | Yes | No |
| Manage accounts/audit | Own profile only | Own profile only | Yes |
| Change parking notes | Own booking | No | No through driver-only notes update |

Ownership checks supplement role checks. Removing a button from the interface is not the authorization mechanism.

### 4.2 Pages

| Route | Purpose |
| --- | --- |
| `/` | Discovery, map, facility cards, and public sections |
| `/driver/bookings` | Driver history and reservation actions |
| `/driver/find-car/:bookingId` | Bay schematic and parking notes |
| `/membership` | Driver plans, savings, EV watches, and support |
| `/notifications` | Account notification centre |
| `/operator` | Business dashboard |
| `/operator/register`, `/operator/sign-in` | Operator account entry points |
| `/operator/pro` | Operator Pro checkout and tools |
| `/admin` | Platform management |
| `/profile`, `/help` | Profile and guidance |
| `/privacy`, `/terms`, `/sitemap` | Public information |

A Next.js catch-all route delegates views to the main ParkEase component. Larger features have dedicated components.

## 5. Driver workflow and reservation lifecycle

### 5.1 Discovery and availability

Drivers choose a destination, date, arrival time, duration, and vehicle type. Search matches names and addresses. Filters include covered parking, EV charging, and a rate threshold; sorting includes configured recommendation/distance ordering, rate, and rating. Seeded distance values are illustrative rather than continuous GPS calculations.

Four facility cards appear per page. All matching locations remain on the map, and selecting a marker opens the page containing that facility. Changing search, filters, sorting, vehicle, or time resets pagination.

Public availability excludes unapproved/removed facilities and suspended owners. Counts are specific to the selected vehicle and time window. Maintenance and retired bays are not offered as available spaces.

### 5.2 Time controls

- Booking duration is 15 minutes to 24 hours.
- Typed durations and sliders are supported, including `30 min`, `90 min`, `1.5h`, and `1h 30m`.
- Standard drivers book up to 24 hours ahead; active VIP drivers up to seven days.
- The calendar disables out-of-range dates and constrains arrival on the last permitted day.
- Window changes clear bay selection and refresh slots and quotes.

### 5.3 Checkout sequence

1. Read available bays and the authoritative quotation.
2. Select a compatible bay and enter the vehicle registration.
3. Review time, price, discount, fee, and cancellation policy.
4. Enter valid test payment details.
5. The API authenticates and validates the request.
6. The transaction locks the facility and rechecks inventory and conflicts.
7. The server recalculates the amount and rejects stale submitted totals.
8. Payment recording and reservation creation commit together.
9. The browser displays the confirmed booking and QR pass.

Availability previews do not hold a bay. Final transactional checkout decides whether the reservation can be created.

### 5.4 States

```text
Successful checkout -> CONFIRMED -> ACTIVE -> COMPLETED
                           |
                           +----------------> CANCELLED
```

Confirmed means reserved, Active means checked in, Completed means checked out, and Cancelled means the reservation has been cancelled and simulated receipts voided. Invalid repeated transitions are rejected. Extensions preserve the booking ID and bay.

### 5.5 Conflicts and concurrency

Intervals conflict when an existing confirmed/active booking starts before the requested end and ends after the requested start. Adjacent windows can meet at a boundary without overlap.

MySQL booking, extension, gate, capacity, maintenance, and removal mutations use parent-facility transaction locks. The JSON adapter serializes transactions through a queue. Failed operations roll back rather than partially storing a receipt or reservation.

### 5.6 Extensions and cancellations

Extensions add 15 minutes to 12 hours while keeping the complete booking at or below 24 hours. An expected previous end time detects stale requests. Existing effective prices are retained, and only additional parking is charged. The original convenience fee is charged once.

Standard free cancellation closes two hours before arrival; VIP closes 30 minutes before arrival. The stored booking policy remains applicable after membership expiry. Active/completed visits cannot follow the ordinary cancellation transition. Cancellation releases the reservation and voids simulated receipts. Razorpay Test Mode receipts instead initiate a provider test refund, recorded as pending/requested until processed.

## 6. Pricing, payments, and memberships

### 6.1 Formula

```text
Segment charge = hourly rate × segment hours
Base parking total = rounded sum of segment charges
Parking payable = rounded(base total × (1 - discount percentage / 100))
Discount = base total - parking payable
Final total = parking payable + convenience fee
```

Car/EV use the applicable configured rate. Bike rates are half that rate rounded to a whole rupee before proration. Amounts are rounded to two decimal places. A reservation retains its pricing snapshot.

| Example | Standard | Premium VIP |
| --- | --- | --- |
| ₹40/hour for two hours | ₹80 + ₹10 fee = ₹90 | ₹80 - ₹16 discount = ₹64 |
| ₹40/hour for 30 minutes | ₹20 + ₹10 fee = ₹30 | ₹20 - ₹4 discount = ₹16 |
| One extra hour on the ₹64 VIP booking | — | ₹32 due now; cumulative total ₹96 |

The extension interface distinguishes the additional amount due from the cumulative booking value.

### 6.2 Driver plans

| Benefit | Standard | Premium VIP |
| --- | --- | --- |
| Membership | Included with account | ₹999 per calendar month |
| Advance booking | 24 hours | Seven days |
| Bay discount | 0% | 20% |
| Convenience fee | ₹10 per reservation | Waived |
| EV allocation | General availability | Marked VIP bays and in-app watches |
| Pass | Standard QR | Express-marked pass |
| Cancellation cutoff | Two hours before arrival | 30 minutes before arrival |
| Support | Standard queue | Priority queue |
| Savings | Booking history | VIP savings across bookings/extensions |

Expiry uses calendar months and clamps the day for shorter months. There is no automatic renewal. Expiry affects new actions while preserving agreed booking prices and cancellation policies. EV availability watches do not hold spaces or displace other bookings.

### 6.3 Payment validation

Razorpay checkout is selected with `PAYMENT_PROVIDER=razorpay`. The server runs normal business validation to calculate the order amount, stores an order bound to the user and exact operation, verifies HMAC-SHA256 and provider-captured status, and atomically commits fulfillment with a unique payment receipt. Duplicate callbacks return the existing result. Captured payments that cannot be fulfilled enter a durable refund workflow. Signed raw-body capture/refund webhooks and owner/admin refund reconciliation are included. Missing keys never cause a silent simulator fallback. See [RAZORPAY_SETUP.md](RAZORPAY_SETUP.md) for configuration, API contracts and recovery limits.

The following format validation applies only to the optional offline simulator; real instrument details are collected inside Razorpay:

UPI requires a handle format. Cards require a cardholder name, valid Luhn checksum, expiry, and CVV format. Both client and server validate; valid format does not establish bank authorization.

Instrument details are discarded. Receipts retain method, purpose, amount, user, booking association where applicable, status, and time. Invalid/failed payments or stale amounts prevent the associated mutation from committing. A failed-payment demonstration is available.

## 7. Operator facility management

Operators submit names, addresses, coordinates, rates, amenities, capacity, and optional photos. Listings start Pending and require administrator approval. Owners cannot self-approve or edit another operator's inventory.

### 7.1 Capacity and maintenance

Car, bike, and EV counts are independently editable, with a live total. Each is an integer; combined capacity must be 1–500. Counts create actual bay records.

Growth reuses retired bays before adding records. Reductions retire unreserved bays without deleting IDs or history. Confirmed and checked-in bookings protect their bays. Maintenance reduces availability rather than physical capacity.

Demo facilities have varied capacities, including CP Central 58, Palika 78, Janpath 34, and Aerocity 122. A one-time migration preserves rates, photos, names, listing states, and bookings. Protected reservations may leave a migrated facility above its target. Later operator edits are not overwritten at restart.

### 7.2 Photos

JPG, PNG, and WebP uploads are optional. Limits are 2 MB, at least 320 × 200 pixels, and at most 20 megapixels. The form provides a preview; Sharp validates decoded content, rejects unsupported/animated inputs, strips metadata, and produces WebP up to 1200 × 900.

Random filenames are stored under `backend/data/uploads/facilities/`; rows store the URL. Photos are public listing images. Replaced files remain on disk, so a production retention/cleanup process is future work.

Bundled Pexels photos are labelled samples rather than actual images of named facilities. Credits and license links are in `frontend/public/images/parking/CREDITS.md`.

### 7.3 Workspace and gate operations

Facility and reservation tabs have search, status/sort controls, filters, and server pagination with 5/10/25/50 rows. Details show bays, price components, receipts, driver/vehicle details, and lifecycle timestamps. Booking-ID lookup is independent of the current table page. Views refresh every 15 seconds.

Maintenance controls distinguish vehicle types and protect checked-in vehicles and future reservations. Entry/exit is recorded through operator actions, not a physical scanner integration.

### 7.4 Removal and restoration

Removal requires typing the exact facility name and is blocked while confirmed/checked-in reservations remain. It hides the listing from public search, slots, quotes, and checkout while retaining records through `removedAt`.

The Removed filter exposes recoverable listings. Restoration sets Pending and requires approval again. Removal is not a cascading deletion of bookings and bays.

## 8. Operator Pro

Operator Pro costs ₹1,499 per calendar month through configured checkout (Razorpay Test Mode or the offline simulator), without automatic renewal. It is separate from Driver VIP. Expiry locks advanced tools and stops scheduled prices applying to new quotes, while preserving configurations and existing booking prices. Standard tools remain available.

### 8.1 Analytics

Owned-facility filters and inclusive 1–90 day ranges use IST. Charts include labelled axes, units, gridlines, and exact-value inspection. Views show daily parking value, reserved utilisation, busiest arrival hours, vehicle mix, and cancellations.

| Metric | Interpretation |
| --- | --- |
| Parking booking value | Non-cancelled totals after discount, excluding convenience fees |
| Booking value including fees | Non-cancelled full totals |
| Collections | Successful booking-linked receipts grouped by receipt date |
| Reservations/cancellations | Grouped by reserved arrival date |
| Utilisation | Booked time divided by current serviceable capacity, capped at 100% |

Utilisation excludes current maintenance/retired inventory and is not a sensor measurement or historical capacity reconstruction. Cancellations are not grouped by their cancellation-action date. Collections and bookings can differ because their dates and accounting bases differ.

### 8.2 Overstay alerts

Active vehicles past reserved departure appear in a paginated ownership-scoped view, ordered by overdue time. Checkout clears an alert. The application does not automatically impose fines, extend, or check out vehicles.

### 8.3 Scheduled prices

Operators configure weekday/weekend/custom-day bands in IST. Enabled bands at a facility cannot overlap, must last at least 15 minutes, and can be edited or paused. Overnight schedules are split; 24:00 is available as an end boundary.

Cross-band bookings are split and prorated before discounts/fees. One hour at ₹40 plus one at ₹80 yields a ₹120 base: Standard pays ₹130; VIP pays ₹96. Existing extensions retain their agreed effective rate rather than applying newly edited rules.

### 8.4 Exports

Actual CSV/PDF files cover owned records over up to 90 days and 10,000 reservations. They include IDs, facility, driver, vehicle/type, bay, windows, state, charges, discounts, fees, totals, and check-in/out times. PDFs include a summary. CSV text is escaped to reduce spreadsheet formula injection risk.

## 9. Administration

The console separates Reservations, Facilities, People, Support, and Account audit. Bounded tables and detail panels replace long unpaginated lists.

Administrators review listings, change status/rates, inspect reservations, perform authorized gate/cancellation actions, manage profiles/access, and resolve support requests. Operators owning facilities cannot simply change to drivers; drivers with relevant live reservations cannot change role. Administrator access is protected.

Account changes require a reason and record actor, target, changed values, and timestamp. This is an account-management audit, not a complete audit of every application action.

Suspension blocks sign-in and current sessions. Restoration requires a fresh login because session versions revoke old tokens. Suspended operators disappear from discovery while their history remains.

## 10. Notifications and Find My Car

### 10.1 Notifications

The bell shows an unread badge and opens `/notifications`. All/Unread filters, pagination, individual read actions, Mark all as read, and booking/detail links are implemented.

Updates are derived from account and booking records. Stable hashed event IDs avoid refresh duplication; `notificationReads` stores user-specific receipts. Drivers receive their own activity, operators receive owned-facility activity, and administrators receive open support-request updates.

| Trigger | Timing/source |
| --- | --- |
| Confirmation | Successful booking record |
| Extension | Successful extension receipt |
| Cancellation | Cancelled record and cancellation timestamp when available |
| Entry/exit | Gate timestamps |
| Arrival reminder | Within one hour before confirmed arrival |
| Departure reminder | Within 30 minutes before an active booking ends |
| Overdue | Active departure time has passed |
| Membership reminder | Within three days before expiry |
| Expired membership | Current expiry has passed |

The feed refreshes every 15 seconds while the app is open and retains up to 200 events from 90 days. It is not an immutable event archive or an email/SMS/background push service. Current reminders change when reservations are extended, completed, or cancelled.

### 10.2 Find My Car

Non-cancelled driver cards and QR passes provide Find my car. It shows the actual booked vehicle, facility, bay, and zone, highlighting the bay in a schematic generated from zone labels.

Drivers save a real floor/level and landmark, reopen their QR pass, locate the highlighted bay, or open external directions. Notes persist in `parkingNotes` and survive reloads. Completed visits show the last reserved location. Cancelled reservations do not expose an active location workflow.

The endpoint does not expose other drivers' occupancy/locations. Only the booking's driver can edit notes. No real floor is automatically inferred, and the drawing is explicitly illustrative rather than measured indoor navigation.

## 11. Database design

| Table | Responsibility |
| --- | --- |
| `users` | Identity, hash, role, vehicle, account/session state, VIP/Pro expiry |
| `facilities` | Ownership, location, rate, amenities, approval, photo, capacity marker, removal time |
| `slots` | Bay labels, vehicle type, maintenance, and retirement |
| `bookings` | Driver/facility/bay, window, lifecycle, monetary snapshot, and timestamps |
| `payments` | Simulator/Razorpay receipts and booking associations |
| `paymentOrders` | Razorpay order binding, paise amount, fulfillment state, payment and refund references |
| `pricingRules` | Facility day/time rate bands |
| `evAlerts` | Driver's watched EV facility/window |
| `supportTickets` | Requests, priority, state, and timestamp |
| `auditLogs` | Account changes and reasons |
| `notificationReads` | Per-user notification read receipts |
| `parkingNotes` | Optional floor/landmark record per booking |

### 11.1 Relationships

```text
users -> facilities -> slots
  |          |           |
  +----------+-----------+--> bookings -> parkingNotes
  |                           |
  +-------------------------> payments (application association)
  +--> supportTickets
  +--> evAlerts <-- facilities
  +--> notificationReads
  +--> auditLogs (actor and target)
facilities -> pricingRules
```

The SQL appendix is authoritative for exact foreign keys. In particular, `payments.bookingId` is indexed and used by application logic but is not declared as a foreign key. Read receipts do not store full notification bodies.

### 11.2 Constraints and representation

InnoDB tables enforce unique emails, unique facility/bay labels, declared relationships, and enum-based roles/states. Booking and receipt money uses decimal rupee columns; the Razorpay order ledger stores integer paise. ISO timestamps use string columns; pricing snapshots and rule-day arrays are serialized text.

This shares data shapes with the JSON adapter. Native temporal/JSON columns and additional indexes are possible future improvements.

### 11.3 Persistence and migration

JSON transactions use a queue, rollback snapshots, and temporary-file/rename persistence. This is appropriate for a local demonstration, not multi-instance database deployment.

MySQL uses pooled connections, parameterized values, allowlisted tables, transactions, and row locks. Startup fails on a connection error rather than silently changing adapters. Additive setup creates missing schema elements without resetting existing records. Switching adapters does **not** automatically import existing JSON bookings into SQL.

## 12. Security and validation

Implemented checks include password hashing, signed expiring JWTs, role/ownership boundaries, account revocation, Zod validation, payment-format validation, transactional availability, report escaping, and decoded image validation.

Tokens currently use browser local storage. Production authentication should evaluate HttpOnly cookies, HTTPS, CSP, and token lifecycle protections. Public registration cannot create administrators, and one-click demo login rejects the admin role.

Standard JSON bodies are limited to 20 KB. Authenticated listing create/update allows 3 MB for base64 transport, while the decoded photo is limited to 2 MB. Uploaded images are public content and should not contain private documents.

These functional protections do not constitute a production security audit. Rate limiting, password recovery/email verification, broader operational auditing, and deployment hardening remain future work.

## 13. Installation and operation

### 13.1 Local mode

Use Node.js 20.9 or newer, subject to the installed dependency versions' requirements.

```powershell
npm install
npm run dev
```

Open `http://127.0.0.1:3000/`; Express defaults to port 5001. Default mode needs no MySQL. Data and the generated local signing key remain in ignored `backend/data/`.

### 13.2 MySQL mode

Start MySQL, copy `backend/.env.example` to `backend/.env`, configure the connection and a long random JWT secret, run `npm run db:setup`, and restart the app.

```dotenv
DB_DRIVER=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=your_database_user
DB_PASSWORD=your_private_password
DB_NAME=parkease
JWT_SECRET=replace_with_a_long_random_secret
DEMO_MODE=true
```

Use `/api/health` to confirm `storage: "mysql"`. The Live footer alone does not identify storage. The setup user requires schema-creation permissions. Never commit credentials or local data.

### 13.3 Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Frontend and watched API |
| `npm run build` | Production frontend build |
| `npm start` | Production frontend server and API |
| `npm test` | Local-adapter integration/policy suite |
| `npm run test:mysql` | MySQL integration matrix and migration check |
| `npm run db:setup` | Initialize/additively update configured database |

If Windows/OneDrive locks a Next.js cache, use the same fresh `PARKEASE_BUILD_DIR` for build and start.

`PORT` controls the API port; `API_URL` controls the rewrite destination; `FRONTEND_ORIGIN` configures allowed API origins. `DEMO_MODE=false` disables demo login, restricts check-in timing, and disables simulated membership activation until a provider is configured. It does not enable real payments or hardware.

### 13.4 Backups

Back up the database and uploaded photos together. JSON mode also needs its data file and signing key if current sessions should remain valid. MySQL mode requires database backup tooling and secure storage of the configured secret. Automated backup scheduling is not implemented.

## 14. Testing and MySQL verification

### 14.1 Recorded results

| Verification | Recorded result on 17 November 2026 |
| --- | --- |
| Default adapter suite | 83 passed, zero failed, one MySQL-only check skipped |
| MySQL verification suite | 84 passed, zero failed |
| Production frontend build | Passed |
| Browser checks | Notifications, read count, pagination, location navigation, reload persistence, and responsive layouts checked |

The 17 November update passed the production frontend build and all 84 MySQL-backed checks, including Razorpay verification, idempotency and refunds against mocked provider responses. Original browser checks concern the pre-Razorpay interface. Hosted Razorpay checkout/webhook delivery still needs the account owner's Test Mode keys.

Coverage includes concurrent checkout, failed-payment rollback, lifecycle transitions, stale extensions, fees, memberships/expiry, scheduled/bike pricing, alerts, reports, image validation, capacity/removal, pagination, account revocation, notification isolation, and parking-note privacy.

### 14.2 MySQL work performed

On 14 November, official MySQL Community Server 8.4.13 was downloaded and checksum-checked. It ran on local-only `127.0.0.1:33079` with temporary data, a random password, and no Windows service installation.

Tests created uniquely named `parkease_verify_*` databases and removed them after closing their API servers/pools. File/session tests retained temporary-file behavior. The migration check ran setup twice and checked existing rate/inventory preservation.

Testing found and fixed an empty SQL update during capacity-only saves. The adapter now reads the existing row when there are no patch fields. Fixtures were corrected to insert stored records rather than API-hydrated display objects.

All checks passed, no verification databases remained, and the temporary server was shut down. The existing website's JSON data and storage configuration were preserved.

The Razorpay update was verified on 17 November using another isolated MySQL 8.4.13 instance on port 33080. All 84 checks passed, zero isolated databases remained, and the temporary instance was shut down. Provider HTTP calls were mocked; no Razorpay account keys were used.

### 14.3 Repeating verification

Start MySQL and supply `DB_HOST`, `DB_PORT`, `DB_USER`, and `DB_PASSWORD`, or set `PARKEASE_MYSQL_TEST_CONFIG` to a private JSON connection file. The test account needs permission to create/drop its temporary databases. Run `npm run test:mysql`.

Downloaded binaries and local test credentials under `backend/data/` are ignored artifacts, not a permanent database deployment. Passing integration tests is not a production load test, penetration test, bank authorization test, or hardware trial.

## 15. Limitations and future development

| Current boundary | Possible development |
| --- | --- |
| Razorpay Test Mode only | Account-key hosted checkout verification, unattended recovery for lost callbacks, operational payment UI and live-mode deployment hardening |
| Operator-entered gate actions | Authenticated scanner/barrier integration |
| Illustrative schematic | Operator-authored measured floor plans and validated navigation |
| In-app polling | Opt-in push/email/SMS and delivery workers |
| Support request queues | Operational channels and staffing |
| Seeded ratings/sample reviews | Verified post-visit feedback and moderation |
| JavaScript filtering over fetched records | Indexed SQL pagination/aggregation |
| Basic token storage | Production authentication hardening and recovery |
| Retained orphan uploads/manual backups | Retention jobs, object storage, tested restoration |
| Whole-facility mutation locks | Measured analysis before finer lock granularity |

Additional product options include limited-permission staff accounts, waitlists, verified proximity search, password recovery, and physical occupancy feeds. These are proposals, not completed features.

## 16. Demonstration guide

1. Show discovery, filters, map markers, and four-card pages.
2. Reserve a bay for 30 minutes using test payment details.
3. Explain parking charges, fees, and transactional conflict checks.
4. Open the QR pass and Find My Car; save and reload a parking note.
5. Mark a notification read and show the badge change.
6. Demonstrate VIP benefits and explain expiry rules.
7. Show operator inventory, capacity, images, and maintenance.
8. Look up a booking and demonstrate check-in/out.
9. Remove/restore a listing without live reservations.
10. Show Pro charts, scheduled prices, and CSV/PDF downloads.
11. Show admin approval, people, support, and audit views.
12. Explain MySQL verification versus the currently selected adapter.

Seeded emails are `driver@parkease.com`, `operator@parkease.com`, and `admin@parkease.com`. Demo credentials are documented in the README and must not be used for production.

ParkEase demonstrates a complete multi-role workflow with server-enforced prices and reservations, safe inventory changes, persistent account tools, and verification against two adapters. Production readiness still requires operational integrations, deployment hardening, and performance/security work.

## 17. Source module reference

| Module | Responsibility |
| --- | --- |
| `frontend/components/ParkEase.jsx` | Sessions, page selection, discovery, dialogs, and integration |
| `PaymentCheckout.jsx`, `RazorpayCheckout.jsx`, `ExtensionSummary.jsx` | Checkout and additional-time charge presentation |
| `Membership.jsx`, `OperatorPro.jsx` | Driver and operator paid plans/tools |
| `OperatorConsole.jsx`, `ManagementConsole.jsx` | Ownership-scoped and platform management |
| `OperatorOnboarding.jsx`, `CapacityFields.jsx` | Submission and space counts |
| `FacilityPhoto.jsx`, `FacilityPhotoPicker.jsx` | Images, credits, selection, and preview |
| `NotificationCentre.jsx`, `FindMyCar.jsx` | Notifications and parking-location workflow |
| `ParkingMap.jsx`, `VehicleIcon.jsx` | Map and vehicle-specific rendering |
| `BookingDatePicker.jsx`, `booking-window.mjs`, `DurationControl.jsx` | Booking-window and duration controls |
| `HomeSections.jsx`, `SiteFooter.jsx` | Public information and footer |
| `backend/src/app.js`, `server.js` | API composition and startup |
| `store.js`, `schema.sql`, `setup-db.js` | Persistence and additive setup |
| `pricing.js`, `payment.js`, `razorpay.js`, `membership.js`, `operator-policy.js` | Prices and entitlements |
| `capacity.js`, `catalog.js`, `seed.js` | Inventory changes and demonstration data |
| `management.js`, `operator-pro.js`, `operator-analytics.js` | Management and Pro API logic |
| `driver-tools.js` | Notification feed/read receipts and location APIs |
| `facility-photos.js`, `session-secret.js` | Image processing and local signing key |
| `shared/payment-validation.mjs` | Shared payment constraints/test examples |
| `backend/test/` | Integration suites, adapter factory, and MySQL runner |

Unqualified component filenames above are under `frontend/components/`; backend modules are under `backend/src/`. Custom styles are under `frontend/app/`.

## 18. REST API reference

Protected requests use `Authorization: Bearer <token>`. Declared role middleware is shown below; ownership and additional policies apply inside the handlers. This inventory is extracted from current route declarations.

| Method | Endpoint | Declared access | Source |
| --- | --- | --- | --- |
| GET | `/api/health` | Public | `app.js` |
| GET | `/api/payments/config` | Public | `app.js` |
| GET | `/api/payments/orders` | Own orders; ADMIN all | `app.js` |
| POST | `/api/payments/orders/:id/reconcile` | Owner or ADMIN | `app.js` |
| POST | `/api/payments/razorpay/webhook` | Valid provider raw-body signature | `app.js` |
| POST | `/api/auth/demo` | Public | `app.js` |
| POST | `/api/auth/register` | Public | `app.js` |
| POST | `/api/auth/login` | Public | `app.js` |
| GET | `/api/auth/me` | Signed-in account | `app.js` |
| POST | `/api/membership/activate` | DRIVER | `app.js` |
| GET | `/api/membership` | DRIVER | `app.js` |
| POST | `/api/membership/ev-alerts` | DRIVER | `app.js` |
| POST | `/api/support` | DRIVER | `app.js` |
| GET | `/api/admin/support` | ADMIN | `app.js` |
| PATCH | `/api/admin/support/:id` | ADMIN | `app.js` |
| PUT | `/api/auth/profile` | Signed-in account | `app.js` |
| GET | `/api/facilities` | Public | `app.js` |
| GET | `/api/facilities/:id/quote` | Public | `app.js` |
| GET | `/api/facilities/:id/slots` | Public | `app.js` |
| POST | `/api/bookings` | DRIVER | `app.js` |
| GET | `/api/bookings` | Signed-in account | `app.js` |
| POST | `/api/bookings/:id/extend` | DRIVER / ADMIN | `app.js` |
| POST | `/api/bookings/:id/:action` | Signed-in account | `app.js` |
| GET | `/api/manage/facilities` | OPERATOR / ADMIN | `app.js` |
| POST | `/api/manage/facilities` | OPERATOR | `app.js` |
| PATCH | `/api/manage/facilities/:id` | OPERATOR / ADMIN | `app.js` |
| GET | `/api/manage/facilities/:id/slots` | OPERATOR / ADMIN | `app.js` |
| POST | `/api/manage/facilities/:id/remove` | OPERATOR / ADMIN | `app.js` |
| POST | `/api/manage/facilities/:id/restore` | OPERATOR / ADMIN | `app.js` |
| PATCH | `/api/manage/slots/:id` | OPERATOR / ADMIN | `app.js` |
| GET | `/api/admin/users` | ADMIN | `app.js` |
| GET | `/api/admin/overview` | ADMIN | `management.js` |
| GET | `/api/operator/overview` | OPERATOR | `management.js` |
| GET | `/api/operator/facility-options` | OPERATOR | `management.js` |
| GET | `/api/operator/reservations/:id` | OPERATOR | `management.js` |
| GET | `/api/admin/manage/:resource` | ADMIN | `management.js` |
| GET | `/api/operator/manage/:resource` | OPERATOR | `management.js` |
| PATCH | `/api/admin/users/:id` | ADMIN | `management.js` |
| GET | `/api/operator/pro` | OPERATOR | `operator-pro.js` |
| POST | `/api/operator/pro/activate` | OPERATOR | `operator-pro.js` |
| GET | `/api/operator/pro/analytics` | OPERATOR | `operator-pro.js` |
| GET | `/api/operator/pro/alerts` | OPERATOR | `operator-pro.js` |
| GET | `/api/operator/pro/rules` | OPERATOR | `operator-pro.js` |
| POST | `/api/operator/pro/rules` | OPERATOR | `operator-pro.js` |
| PATCH | `/api/operator/pro/rules/:id` | OPERATOR | `operator-pro.js` |
| GET | `/api/operator/pro/reports/:format` | OPERATOR | `operator-pro.js` |
| GET | `/api/notifications` | Signed-in account | `driver-tools.js` |
| POST | `/api/notifications/read-all` | Signed-in account | `driver-tools.js` |
| POST | `/api/notifications/:id/read` | Signed-in account | `driver-tools.js` |
| GET | `/api/bookings/:id` | Signed-in account | `driver-tools.js` |
| GET | `/api/bookings/:id/location` | Signed-in account | `driver-tools.js` |
| PUT | `/api/bookings/:id/location` | DRIVER | `driver-tools.js` |

### API interpretation

- `/api/bookings/:id/:action` accepts implemented cancel/check-in/check-out actions, not arbitrary commands.
- Admin management resources include reservations, facilities, people, support, and audit. Operator resources are limited to facilities/reservations.
- Pro reports accept CSV/PDF and require active Pro plus ownership scope.
- Notification pagination accepts 5-25 rows; management pagination normally accepts 5-50.
- Queries include supported combinations of `startAt`, `endAt`, `vehicleType`, `search`, `page`, `pageSize`, `q`, `status`, `sort`, `from`, and `to`.
- Typical errors: 400 validation, 401 invalid session, 403 disallowed access, 404 unavailable record, 409 conflict, and 402 simulated payment failure.

## 19. Complete SQL schema

Copied from `backend/src/schema.sql` at report generation. Older-installation column migration logic is separately implemented in `setup-db.js`.

```sql
CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(64) PRIMARY KEY, name VARCHAR(100) NOT NULL,
  email VARCHAR(190) NOT NULL UNIQUE, passwordHash VARCHAR(255) NOT NULL,
  role ENUM('DRIVER','OPERATOR','ADMIN') NOT NULL DEFAULT 'DRIVER', vehicle VARCHAR(30) NOT NULL DEFAULT '',
  membershipTier VARCHAR(16) NOT NULL DEFAULT 'STANDARD', membershipExpiresAt VARCHAR(30) NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE', sessionVersion INT NOT NULL DEFAULT 0, createdAt VARCHAR(30) NULL,
  operatorTier VARCHAR(16) NOT NULL DEFAULT 'STANDARD', operatorExpiresAt VARCHAR(30) NULL
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS facilities (
  id VARCHAR(64) PRIMARY KEY, name VARCHAR(150) NOT NULL, address VARCHAR(255) NOT NULL,
  lat DOUBLE NOT NULL, lng DOUBLE NOT NULL, rate DECIMAL(10,2) NOT NULL,
  rating DECIMAL(2,1) NOT NULL, covered BOOLEAN NOT NULL, ev BOOLEAN NOT NULL,
  status ENUM('APPROVED','PENDING','SUSPENDED','REJECTED') NOT NULL,
  operatorId VARCHAR(64) NOT NULL, tag VARCHAR(50) NOT NULL,
  distance VARCHAR(10) NOT NULL, image VARCHAR(30) NOT NULL, photoUrl VARCHAR(255) NULL,
  capacityConfigured BOOLEAN NOT NULL DEFAULT FALSE, removedAt VARCHAR(30) NULL,
  FOREIGN KEY (operatorId) REFERENCES users(id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS slots (
  id VARCHAR(64) PRIMARY KEY, facilityId VARCHAR(64) NOT NULL,
  label VARCHAR(10) NOT NULL, vehicleType ENUM('CAR','BIKE','EV') NOT NULL,
  blocked BOOLEAN NOT NULL DEFAULT FALSE, retired BOOLEAN NOT NULL DEFAULT FALSE,
  FOREIGN KEY (facilityId) REFERENCES facilities(id), UNIQUE(facilityId,label)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS bookings (
  id VARCHAR(64) PRIMARY KEY, userId VARCHAR(64) NOT NULL,
  facilityId VARCHAR(64) NOT NULL, slotId VARCHAR(64) NOT NULL,
  vehicle VARCHAR(30) NOT NULL, startAt VARCHAR(30) NOT NULL, endAt VARCHAR(30) NOT NULL,
  total DECIMAL(10,2) NOT NULL, status ENUM('CONFIRMED','ACTIVE','COMPLETED','CANCELLED') NOT NULL,
  paymentStatus VARCHAR(30) NOT NULL, createdAt VARCHAR(30) NOT NULL,
  checkedInAt VARCHAR(30) NULL, checkedOutAt VARCHAR(30) NULL, cancelledAt VARCHAR(30) NULL,
  membershipTier VARCHAR(16) NOT NULL DEFAULT 'STANDARD', baseTotal DECIMAL(10,2) NULL,
  discountAmount DECIMAL(10,2) NOT NULL DEFAULT 0, convenienceFee DECIMAL(10,2) NOT NULL DEFAULT 0, pricingSnapshot TEXT NULL,
  FOREIGN KEY (userId) REFERENCES users(id), FOREIGN KEY (facilityId) REFERENCES facilities(id),
  FOREIGN KEY (slotId) REFERENCES slots(id), INDEX booking_availability(slotId,status,startAt,endAt)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS auditLogs (
  id VARCHAR(64) PRIMARY KEY, actorId VARCHAR(64) NOT NULL, targetId VARCHAR(64) NOT NULL,
  action VARCHAR(40) NOT NULL, changes TEXT NOT NULL, reason VARCHAR(300) NOT NULL, createdAt VARCHAR(30) NOT NULL,
  FOREIGN KEY (actorId) REFERENCES users(id), FOREIGN KEY (targetId) REFERENCES users(id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS evAlerts (
  id VARCHAR(64) PRIMARY KEY, userId VARCHAR(64) NOT NULL, facilityId VARCHAR(64) NOT NULL,
  startAt VARCHAR(30) NOT NULL, endAt VARCHAR(30) NOT NULL, createdAt VARCHAR(30) NOT NULL,
  FOREIGN KEY (userId) REFERENCES users(id), FOREIGN KEY (facilityId) REFERENCES facilities(id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS supportTickets (
  id VARCHAR(64) PRIMARY KEY, userId VARCHAR(64) NOT NULL, subject VARCHAR(120) NOT NULL,
  message VARCHAR(2000) NOT NULL, priority VARCHAR(16) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'OPEN', createdAt VARCHAR(30) NOT NULL,
  FOREIGN KEY (userId) REFERENCES users(id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS payments (
  id VARCHAR(64) PRIMARY KEY, userId VARCHAR(64) NOT NULL,
  purpose VARCHAR(20) NOT NULL, amount DECIMAL(10,2) NOT NULL,
  method VARCHAR(10) NOT NULL, status VARCHAR(30) NOT NULL,
  bookingId VARCHAR(64) NULL, createdAt VARCHAR(30) NOT NULL,
  FOREIGN KEY (userId) REFERENCES users(id), INDEX payment_booking(bookingId)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS pricingRules (
  id VARCHAR(64) PRIMARY KEY, facilityId VARCHAR(64) NOT NULL,
  name VARCHAR(80) NOT NULL, days VARCHAR(30) NOT NULL,
  startMinute INT NOT NULL, endMinute INT NOT NULL, rate DECIMAL(10,2) NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE, createdAt VARCHAR(30) NOT NULL,
  FOREIGN KEY (facilityId) REFERENCES facilities(id), INDEX pricing_facility(facilityId,enabled)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS notificationReads (
  id VARCHAR(64) PRIMARY KEY, userId VARCHAR(64) NOT NULL, readAt VARCHAR(30) NOT NULL,
  FOREIGN KEY (userId) REFERENCES users(id), INDEX notification_user(userId)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS parkingNotes (
  id VARCHAR(64) PRIMARY KEY, userId VARCHAR(64) NOT NULL,
  floor VARCHAR(60) NOT NULL DEFAULT '', landmark VARCHAR(200) NOT NULL DEFAULT '', updatedAt VARCHAR(30) NOT NULL,
  FOREIGN KEY (id) REFERENCES bookings(id), FOREIGN KEY (userId) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS paymentOrders (
  id VARCHAR(64) PRIMARY KEY, userId VARCHAR(64) NOT NULL,
  purpose VARCHAR(20) NOT NULL, amount INT NOT NULL, currency VARCHAR(3) NOT NULL,
  contextHash VARCHAR(64) NOT NULL, status VARCHAR(30) NOT NULL,
  paymentId VARCHAR(64) NULL UNIQUE, bookingId VARCHAR(64) NULL,
  refundId VARCHAR(64) NULL, createdAt VARCHAR(30) NOT NULL,
  FOREIGN KEY (userId) REFERENCES users(id), INDEX orders_user(userId)
) ENGINE=InnoDB;
```

## 20. Dependency reference

These are declared version ranges. `package-lock.json` records resolved dependencies; a range is not a claim that the installed version equals its minimum.

| Workspace | Package | Declared range |
| --- | --- | --- |
| Root | `concurrently` | `^9.2.1` |
| Frontend | `next` | `^16.0.0` |
| Frontend | `react` | `^19.2.0` |
| Frontend | `react-dom` | `^19.2.0` |
| Frontend | `lucide-react` | `^0.468.0` |
| Frontend | `leaflet` | `^1.9.4` |
| Frontend | `react-leaflet` | `^5.0.0` |
| Frontend | `qrcode` | `^1.5.4` |
| Frontend | `tailwindcss` | `^4.1.0` |
| Frontend | `@tailwindcss/postcss` | `^4.1.0` |
| Backend | `bcryptjs` | `^3.0.2` |
| Backend | `cors` | `^2.8.5` |
| Backend | `dotenv` | `^16.6.1` |
| Backend | `express` | `^5.1.0` |
| Backend | `jsonwebtoken` | `^9.0.2` |
| Backend | `mysql2` | `^3.15.0` |
| Backend | `pdfkit` | `^0.20.2` |
| Backend | `sharp` | `^0.35.5` |
| Backend | `zod` | `^4.1.0` |

### Appendix: demo capacity targets

These are migration targets, not guaranteed live counts. Operators can edit capacity, and protected reservations may prevent reduction to a target. Retired historical records are not included in active capacity.

| Facility | Car | Bike | EV | Total |
| --- | --- | --- | --- | --- |
| CP Central Parking | 40 | 12 | 6 | 58 |
| Palika Underground | 60 | 18 | 0 | 78 |
| Janpath Avenue Parking | 18 | 12 | 4 | 34 |
| Shivaji Stadium Parking | 32 | 14 | 0 | 46 |
| Saket District Parking | 48 | 16 | 8 | 72 |
| India Gate Visitor Parking | 45 | 20 | 6 | 71 |
| Khan Market District Parking | 20 | 10 | 4 | 34 |
| Karol Bagh Metro Parking | 36 | 24 | 0 | 60 |
| Nehru Place Business Parking | 55 | 20 | 8 | 83 |
| Aerocity Central Parking | 90 | 20 | 12 | 122 |
| Cyber Hub Business Parking | 75 | 18 | 10 | 103 |
| Sector 18 Market Parking | 65 | 24 | 8 | 97 |
| Rajouri Garden Market Parking | 28 | 18 | 0 | 46 |

### Source basis and accuracy notes

Prepared from repository source, SQL, package manifests, test suites, README, and recorded verification. Some older README paragraphs still describe uniform 36-bay submissions, 468 seeded bays, or bay-only locks. This report follows the current variable-capacity and parent-facility-lock implementation. It does not infer real hardware, bank authorization, public deployment, or measured performance. Image sources are documented in `frontend/public/images/parking/CREDITS.md`; MySQL distribution information is available at https://dev.mysql.com/downloads/mysql/8.4.html.
