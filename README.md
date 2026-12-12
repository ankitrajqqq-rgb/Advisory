# Advisory

An expert consultation and booking platform built with the MERN stack. Clients can discover verified experts across domains, book free or paid 1-on-1 consultations, pay securely with Razorpay, message experts, and manage appointments — with dedicated dashboards for **Clients**, **Experts**, and **Administrators**.

## Live Link

- **Frontend:** [https://advisory-frontend-eyrc.onrender.com](https://advisory-frontend-eyrc.onrender.com)
- **Repository:** [https://github.com/ankitrajqqq-rgb/Advisory](https://github.com/ankitrajqqq-rgb/Advisory)

## Screenshot

> Add a screenshot at `docs/screenshot.png` (or replace this line with your hosted image URL) to preview the app here.

## Features

- **Role-Based Dashboards:** Separate portals for `USER`, `EXPERT`, and `ADMIN` with server-side route protection.
- **Authentication:** Email/password signup with OTP verification, brute-force lockout & rate limiting, JWT sessions, and Google OAuth 2.0 with CSRF state validation and single-use authorization code exchange.
- **Expert Discovery & Booking:** Browse and filter experts by category, view profiles/pricing/availability, prevent past-date and duplicate-slot bookings.
- **Free & Paid Consultations:** Experts can offer paid services or free (`₹0`) consultations. Backend validates pricing so client-supplied amounts are never trusted.
- **Razorpay Payments:** Order creation, timing-safe HMAC-SHA256 signature verification, ownership/IDOR checks, replay protection, and rollback on order failure.
- **Messaging & Notifications:** REST-based conversations with participant authorization checks and booking/payment notifications.
- **Admin Management:** User suspension/role management, expert verification/revocation, categories, disputes, and transaction overview.

## Tech Stack

- **Frontend:** React 19, Vite 8, React Router 7, Tailwind CSS 3, `react-icons`, `oxlint`
- **Backend:** Node.js (ES Modules), Express 4, MongoDB & Mongoose 7, JWT, `bcryptjs`, Zod, Helmet, CORS, `cookie-parser`, Axios
- **Integrations:** Razorpay (payments), Nodemailer (SMTP email/OTP), Google OAuth 2.0
- **Testing:** Mocha 11, Supertest 7

## Project Structure

```text
Advisory/
├── backend/
│   ├── app.js               # Express middleware, CORS, routes, error handlers
│   ├── index.js             # Server entrypoint & MongoDB connection
│   ├── config/db.js         # Mongoose connection helper
│   ├── controllers/         # Auth, bookings, payments, admin, chat, dashboards
│   ├── middlewares/         # Auth, admin, expert, rate limiter
│   ├── models/              # Mongoose schemas
│   ├── routes/              # REST API routes
│   ├── tests/               # Mocha + Supertest integration tests
│   ├── utils/               # Admin provisioning, demo seeding, email helper
│   └── .env.example         # Backend environment template
├── frontend/
│   ├── src/pages/           # Public pages + user/expert/admin dashboards
│   ├── src/components/      # Shared UI components
│   ├── src/layouts/         # Layout shells
│   ├── src/lib/api.js       # Fetch wrapper using VITE_API_BASE
│   └── .env.example         # Frontend environment template
└── .gitignore
```

## How to Run Locally

### Prerequisites

- Node.js 18+ and npm
- MongoDB Atlas cluster (or local MongoDB)
- Razorpay test keys (optional, for paid bookings)
- Google OAuth credentials (optional, for Google sign-in)
- SMTP credentials (optional, for OTP emails)

### 1. Clone the repository

```bash
git clone https://github.com/ankitrajqqq-rgb/Advisory.git
cd Advisory
```

### 2. Configure environment variables

Copy the example files and fill in your own values:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

Key backend variables:
- `PORT`, `NODE_ENV`
- `MONGO_URI`, `MONGO_DATABASE`
- `JWT_SECRET`
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`
- `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASS`
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`
- `FRONTEND_URL`, `ALLOWED_ORIGINS`, `TRUST_PROXY`

For local development with the Vite proxy, `VITE_API_BASE` in `frontend/.env` can remain empty. In production, set `VITE_API_BASE` to your deployed backend URL.

### 3. Start the backend

```bash
cd backend
npm install
npm run dev
```

The API runs on `http://localhost:8082` (or `PORT` from `backend/.env`; defaults to `8081` if unset).

### 4. Start the frontend

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

The app runs on `http://localhost:5173`.

### 5. Useful commands

```bash
# Backend tests
cd backend && npm test

# Create an admin user
cd backend && npm run create-admin -- <email> <password> "<name>"

# Frontend production build & lint
cd frontend && npm run build
cd frontend && npm run lint
```

## Deployment Notes

- **Backend:** Deploy on a persistent Node.js host (e.g., Render, Railway, or Fly.io) using `npm start` (`node index.js`).
- **Frontend:** Deploy `frontend/` (`npm run build` → `dist/`) with `VITE_API_BASE` set to the backend URL and SPA fallback rewrites enabled for client-side routes such as `/experts`.
