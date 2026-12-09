# Avenor

## Run locally

1. Configure the backend environment in `Backend/.env` with `PORT`, `CLIENT_URL`,
   `MONGODB_URL`, `JWT_SECRET`, and a random `ADMIN_REGISTRATION_KEY` (at least
   32 characters). Set `FRONTEND_ORIGINS` to a comma-separated
   list when the API should allow more than the `CLIENT_URL` origin. The
   database name in `MONGODB_URL` must match the existing MongoDB database name,
   including capitalization. For wallet payments, also configure
   `PAYSTACK_ENVIRONMENT=test` and a Paystack test `PAYSTACK_SECRET_KEY`.
   For appointment approval and rejection emails, configure SMTP using
   `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, and `EMAIL_PASS`; optionally set
   `EMAIL_FROM`.
2. Start the API with `cd Backend`, `npm install`, and `npm start`.
3. Start the frontend with `cd Frontend`, `npm install`, and `npm run dev`.

The Vite development server proxies `/api` requests to `http://localhost:5000`.
For a deployed frontend, set `VITE_API_URL` to the backend API base URL ending in
`/api/v1`.

## Admin access and API

Admin sign-in uses a MongoDB user whose `role` is `admin`. Public registration
always creates a regular `user`. The first administrator can be created at
`/admin/6449y47%33t87447885384hhfbvy3rgy5y5y74/register` using the setup key from
the backend environment; this endpoint is rate-limited and closes after an
administrator exists. Remove `ADMIN_REGISTRATION_KEY` from the backend
environment after initial setup. Admin dashboard requests require a valid
backend JWT.

Public directories read live records from
`/api/v1/public/resources/:resource`. Appointment and contact forms post to
`/api/v1/public/appointments` and `/api/v1/public/contact`; newsletter
subscriptions post to `/api/v1/public/newsletter`.

Admin resources use authenticated CRUD endpoints under
`/api/v1/admin/resources/:resource`; available resources include `appointments`,
`patients`, `doctors`, `departments`, `staff`, `services`, `facilities`,
`invoices`, `notifications`, `site_content`, `activity_logs`, and `settings`.
Website Management edits `site_content` records, and dashboard settings are
stored as per-admin `settings` records. Analytics reads `/api/v1/admin/stats`;
the optional `rangeDays` parameter accepts `7`, `30`, `90`, or `365`.
Administrators can update their profile with `PATCH /api/v1/user/:email` and
change their password with `PATCH /api/v1/user/password` using their current
password.

### Clinical and operational workflows

The admin workspace also provides configurable records for encounters and
prescriptions, laboratory and radiology orders, wards, beds and admissions,
inventory and stock movements, payroll, insurance claims, telemedicine sessions,
staff shifts and leave, surgery cases, blood-bank units, and medical equipment.
Admission, transfer, discharge, stock movement, and prescription dispensing
update related records together in MongoDB transactions. These workflows require
a replica-set MongoDB deployment.

The patient portal only exposes records to a verified user account after it is
linked to a hospital patient record. Existing records are linked using the
hospital MRN and date of birth; the first-appointment payment flow creates or
links a record and assigns an MRN after payment verification. These modules
provide operational workflows; they do not themselves configure FHIR exchange,
PACS/DICOM, a video provider, insurer connectivity, or payroll disbursement.
Those integrations, clinical role provisioning, and regulatory review are still
required before using the system as a production international hospital platform.
At present, these admin workflows use the shared administrator role; department-
specific clinical permissions and staff account provisioning are not configured.
Appointment requests specify In-person or Virtual. Patients with a linked
medical record and active wallet card pay the configured appointment fee from
their wallet when submitting a request; the fee is returned to that wallet if
the hospital rejects or cancels the appointment. A verified portal user who
does not yet have a linked medical record can instead pay for their first
appointment through Paystack. After the payment is verified, the system creates
or links the patient record and assigns an MRN. If the hospital rejects or
cancels this first appointment, the refund is requested from Paystack to the
original payment method. Later transactions use the issued wallet card.
Admins can approve or reject requests, set the confirmed date and time, and
trigger patient email updates.
Approving a virtual request creates an internal telemedicine session record, but
a video provider must still be configured to generate a meeting link.
To enable Daily video calls, set `DAILY_API_KEY` and `DAILY_DOMAIN` in
`Backend/.env`. The API key is used only by the backend with Daily's REST API;
never expose it in frontend configuration. Without these values, the backend
still starts, while telemedicine endpoints report that video calling is
unavailable.

### Wallet cards and payments

The admin **Patient Wallet Cards** page configures the appointment and one-time
patient-card fees. Patients request a card from their portal after linking or
creating their hospital patient record; the card is issued only after its fee
is verified through Paystack. The resulting `AVH-…` number identifies a
hospital wallet; it is not a bank-card number. Patients can top up the wallet
at `/wallet/top-up` using that number. Bank-card details are entered only on
Paystack's hosted checkout and are never sent to or stored by this application.

The patient portal provides dedicated pages under `/portal` for appointments,
medical records, payment cards, wallet transactions, visit summaries,
prescriptions, laboratory results, imaging reports, invoices, and telemedicine.

Appointment fees and staff point-of-sale charges are debited from the patient's
wallet balance using the hospital card number, create paid invoices and
immutable ledger entries, and can be printed as POS receipts. Top-ups,
card-purchase payments, appointment payments, office charges, and refunds are
available in wallet transaction history with a receipt-print action.

Configure `PAYSTACK_ENVIRONMENT=test` and `PAYSTACK_SECRET_KEY` with a Paystack
test secret key (`sk_test_…`) before trying online payments. Configure the
Paystack webhook to call `/api/v1/payments/paystack/webhook`. The callback page
does not trust browser redirects: it verifies payments with Paystack before
crediting a wallet or issuing a card. Live keys are rejected unless
`PAYSTACK_ENVIRONMENT=live` is explicitly configured. The default top-up and
office-charge ceiling is ₦10,000,000; override the respective limits with
`PAYSTACK_MAX_TOPUP_KOBO` and `MAX_OFFICE_CHARGE_KOBO` (values are integer kobo).
The card fee must not exceed the configured Paystack transaction limit. Booking
and card requests remain unavailable until an administrator configures non-zero
fees.

Wallet balances, charges, and refunds use MongoDB multi-document transactions.
Use MongoDB Atlas or another replica-set deployment; a standalone MongoDB server
cannot safely process wallet operations. Never change wallet balances or mark an
invoice paid manually—use the wallet payment workflow so the ledger and invoice
remain consistent.
