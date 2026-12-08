# Avenor International Hospital — Security Documentation

## 1. Authentication

### Admin login
- Route: `/admin/login`
- Backend email/password authentication via `POST /api/v1/user/admin-login`
- Short-lived access token persisted in browser under `localStorage` key `avenor-admin-token`
- Refresh token is an HTTP-only cookie and is never exposed to JavaScript
- Protected API requests refresh an expired access token and retry once
- Session restored on mount via `GET /api/v1/user/profile`

### Initial admin registration
- Route: `/admin/6449y47%33t87447885384hhfbvy3rgy5y5y74/register`
- The initial admin is created via `POST /api/v1/user/admin-register`
- Registration requires the backend-only `ADMIN_REGISTRATION_KEY` and is
  unavailable after the first admin account exists
- The endpoint is rate-limited; remove the setup key from the backend
  environment after registration

### Logout
- Calls `POST /api/v1/user/logout` to clear the refresh cookie
- Clears `avenor-admin-token` and `avenor-admin-user` from `localStorage`
- Redirects to `/admin/login`

### Password reset
- Demo mode: not supported (returns error)

### Session restoration
- On mount, `useAuth` calls `GET /api/v1/user/profile` to restore the admin session
- An expired access token is renewed through `POST /api/v1/user/refresh-token`

### Protected routes
- All `/admin/*` routes (except `/admin/login`) are wrapped in `ProtectedRoute`
- `ProtectedRoute` waits for `loading` to complete before redirecting (avoids flashing during session restore)
- Unauthenticated users are redirected to `/admin/login`
- Role-based route gating via `allowedRoles` prop

## 2. Role-Based Access Control (RBAC)

### Roles
| Role | Description |
|------|-------------|
| `super_administrator` | Full access to all admin features |
| `hospital_administrator` | Broad access (all except super-admin-only) |
| `doctor` | Appointments, own patients, own schedule |
| `receptionist` | Appointments management only |
| `accountant` | Invoices, payments, analytics |
| `staff` | Read-only access to most directories |

### Enforcement layers
1. **Route level** — `ProtectedRoute` with `allowedRoles` in `src/App.jsx`
2. **Component level** — `RequireRole` component in `src/admin/components/RequireRole.jsx`
3. **Backend level** — `auth` and `adminMiddleware` protect API routes in `Backend/middlewares`

### Role-based route restrictions (App.jsx)
- `admin/doctors`, `admin/departments`, `admin/staff`, `admin/website` → super_administrator / hospital_administrator only
- `admin/services`, `admin/billing`, `admin/analytics` → super / hospital admin / accountant
- `admin/appointments`, `admin/patients` → all authenticated staff roles
- `admin/notifications`, `admin/settings` → all authenticated

## 3. Database Security

### Backend data layer
- Data is stored in MongoDB via Mongoose (see `Backend/utils/db.js`)
- Admin resources are served from `Backend/controllers/apiController.js` under `/api/v1/admin/resources/:resource`
- Available resource names include `appointments`, `patients`, `doctors`, `departments`, `staff`, `services`, `facilities`, `invoices`, `notifications`, `site_content`, `activity_logs`, and `settings`
- Public appointment and contact forms post to `/api/v1/public/appointments` and `/api/v1/public/contact`
- Newsletter subscriptions post to `/api/v1/public/newsletter`; public directory reads are restricted to allow-listed fields
- Admin profile edits and password changes require an access JWT; password changes additionally verify the current password
- Patient wallet card numbers are account identifiers, not bank-card data. Paystack-hosted checkout processes top-ups; the application does not collect or store payment-card details
- Wallet top-ups are verified server-to-server and webhook signatures are checked against the raw request body; wallet balances, office charges, and refunds are committed with MongoDB transactions

## 4. Secrets Management

### Environment variables
- `Backend/.env` — actual backend values, EXCLUDED from git via `.gitignore`
  - `PORT`, `MONGODB_URL`, `JWT_SECRET`, `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN`, optional `JWT_EMAIL_VERIFICATION_EXPIRES_IN`
  - `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASS`
  - `CLIENT_URL`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
- `Frontend/.env.example` — placeholder frontend values (do not commit real keys)
  - `VITE_API_URL` — backend API base URL ending in `/api/v1`
- **Never** place secret keys in frontend code

### `.gitignore` exclusions
```
.env
.env.local
.env.*.local
```

## 5. What Still Requires Manual Configuration

1. **Configure the backend environment** in `Backend/.env` with `PORT`, `MONGODB_URL`, and `JWT_SECRET`
2. **Start the API** with `cd Backend`, `npm install`, and `npm start`
3. **Start the frontend** with `cd Frontend`, `npm install`, and `npm run dev`
4. **Set `ADMIN_REGISTRATION_KEY`** to a random secret of at least 32 characters for initial admin registration, then remove it after setup

## 6. Production Readiness Checklist

- [ ] Backend `.env` configured with `MONGODB_URL` and `JWT_SECRET`
- [ ] First super admin registered using the backend setup key
- [ ] No secret keys in frontend code or git
- [ ] Access, refresh, and email-verification JWTs are purpose-checked
- [ ] `.env` excluded from version control
- [ ] Build passes (`npm run build`)
- [ ] Lint passes (`npm run lint`)
- [ ] Public website unchanged and functional

## 7. Compliance Notice

Storing data in MongoDB does **not** by itself confer HIPAA, GDPR, or other healthcare regulatory compliance. A formal legal, privacy, and security review is required before storing real patient data.
