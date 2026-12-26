# 🚌 AP Bus Pass Renewal System

A **complete full-stack web application** for Online Bus Pass Renewal — Government of Andhra Pradesh, powered by **Supabase (PostgreSQL + Storage)** and ready for **Local**, **Render**, or **Vercel** deployment.

---

## 📋 Features

### User Features
- ✅ Register / Login with JWT authentication & Forgot Password reset
- ✅ Multi-step (7-step) renewal form with draft save & auto-resume
- ✅ Supports **Student**, **Employee**, and **General** pass categories (`Monthly`, `Quarterly`, `Annual`)
- ✅ Upload documents (photo, ID proof, old pass) to **Supabase Storage** (with local fallback)
- ✅ Dynamic fee calculation & payment simulation (UPI / Card / Net Banking)
- ✅ Real-time application tracking timeline
- ✅ Notifications for submission, review, approval, and rejection
- ✅ Digital bus pass with QR code download (PDF/Print)
- ✅ Public QR / Pass Number verification portal (`verify.html`)
- ✅ Payment history & Profile management

### Admin Features
- ✅ Secure admin panel with separate login
- ✅ Dashboard with statistics (users, applications, approvals, total revenue)
- ✅ Filter by status & category, search across all fields, and paginated table
- ✅ View uploaded documents & applicant photos
- ✅ Approve / Reject / Mark Under Review with remarks
- ✅ Auto-generate digital bus pass with QR code on approval
- ✅ Manage users (enable/disable/delete) & add users manually
- ✅ Export all applications to CSV

---

## 🛠 Technology Stack

| Layer | Technology |
|-------|-----------|
| Frontend | HTML5, CSS3, JavaScript (Vanilla) |
| Backend | Node.js + Express |
| Database | Supabase PostgreSQL (`pg`, with `pg-mem` local dev fallback) |
| File Storage | Supabase Storage (`@supabase/supabase-js`) |
| Auth | JWT + bcryptjs |
| File Upload | Multer (memory storage) |
| QR Code | `qrcode` npm package |

---

## 🚀 Local Setup Instructions

### Prerequisites
- Node.js v18+
- Supabase account (optional for local quick-start — if `DATABASE_URL` is omitted in dev, an in-memory PostgreSQL instance starts automatically)

### Step 1 — Install Dependencies
```bash
cd bus-pass-renewal/server
npm install
```

### Step 2 — Configure Supabase & Environment
1. In your Supabase Dashboard, open **SQL Editor** and run `server/supabase-schema.sql`.
2. In **Storage**, create a public bucket named `bus-pass-docs`.
3. Copy `server/.env.example` values into `server/.env`:
```env
PORT=5000
NODE_ENV=development
DATABASE_URL=postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:6543/postgres
SUPABASE_URL=https://<ref>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
SUPABASE_BUCKET=bus-pass-docs
JWT_SECRET=your_super_secret_key_here
JWT_EXPIRE=7d
ADMIN_EMAIL=admin@buspass.gov.in
ADMIN_PASSWORD=Admin@123456
```

### Step 3 — Start Server
```bash
npm start
# or for development:
npm run dev
```

### Step 4 — Access the Application
| Page | URL |
|------|-----|
| Home | http://localhost:5000 |
| Verify Pass (QR) | http://localhost:5000/verify.html |
| Register | http://localhost:5000/register.html |
| Login | http://localhost:5000/login.html |
| User Dashboard | http://localhost:5000/dashboard.html |
| Apply Form | http://localhost:5000/apply.html |
| Admin Login | http://localhost:5000/admin-login.html |
| Admin Dashboard | http://localhost:5000/admin-dashboard.html |

---

## ☁️ Deployment (Render & Vercel)

### Option A — Deploy on Render
1. Push `bus-pass-renewal` to GitHub.
2. Create a **Web Service** on Render (leave **Root Directory** blank).
3. **Build Command:** `npm install --prefix server`
4. **Start Command:** `npm start --prefix server`
5. Add environment variables (`DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_BUCKET`, `JWT_SECRET`, `JWT_EXPIRE`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `NODE_ENV=production`).

### Option B — Deploy on Vercel
1. Push `bus-pass-renewal` to GitHub.
2. Import the project in Vercel (`vercel.json` and `api/index.js` are preconfigured).
3. Add the same environment variables and click **Deploy**.

---

## 🔐 Default Admin Credentials
- **Email:** `admin@buspass.gov.in`
- **Password:** `Admin@123456`

*(Auto-created on first server startup if no admin account exists.)*
