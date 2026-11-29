# MediQueue — Smart Clinic Appointment & Queue Management System

A full-stack web application built with the MERN stack (MongoDB, Express.js, React.js, Node.js) that streamlines clinic operations including doctor scheduling, appointment booking, patient check-in, token generation, and real-time queue tracking.

## Features

- **Multi-role access** — Admin, Doctor, Receptionist, and Patient dashboards
- **Doctor management** — Add/edit doctors, specializations, consultation fees, and profiles
- **Schedule management** — Configure weekly availability, breaks, holidays, and exceptions
- **Online appointment booking** — Browse doctors, pick available slots, and book appointments
- **Walk-in support** — Receptionists can register walk-in patients and book on the spot
- **Smart queue system** — Atomic token generation, check-in flow, call-next-patient workflow
- **Real-time updates** — Socket.IO powered live queue tracking and notifications
- **Dashboard analytics** — Charts, reports, and statistics with Recharts
- **Payment integration** — Razorpay integration for online appointment payments (optional)
- **Email notifications** — Appointment confirmations and queue alerts via Nodemailer

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | React 18, React Router v6, Tailwind CSS, Recharts |
| Backend | Node.js, Express.js, Socket.IO |
| Database | MongoDB with Mongoose ODM |
| Auth | JWT + bcrypt.js |
| File Upload | Cloudinary + Multer |
| Email | Nodemailer |
| Payments | Razorpay (optional) |

## Project Structure

```
MediQueue/
├── backend/
│   ├── config/          # DB, Cloudinary, upload configs
│   ├── controllers/     # Route handlers (auth, doctors, appointments, queue, etc.)
│   ├── middleware/       # Auth, error handling, validation
│   ├── models/          # Mongoose schemas (User, Doctor, Appointment, Queue, etc.)
│   ├── routes/          # Express route definitions
│   ├── sockets/         # Socket.IO event handlers
│   ├── utils/           # Helper functions, email sender
│   ├── server.js        # App entry point
│   └── .env.example     # Environment variable template
├── frontend/
│   ├── src/
│   │   ├── components/  # Reusable UI components
│   │   ├── context/     # Auth and Socket contexts
│   │   ├── hooks/       # Custom React hooks
│   │   ├── pages/       # Page components organized by role
│   │   ├── routes/      # Protected route wrappers
│   │   ├── services/    # API service functions
│   │   └── App.jsx      # Main app with routing
│   ├── index.html
│   └── vite.config.js
└── README.md
```

## Getting Started

### Prerequisites

- Node.js >= 18
- MongoDB Atlas account (or local MongoDB)
- Cloudinary account (for image uploads)

### 1. Clone the repository

```bash
git clone https://github.com/your-username/MediQueue.git
cd MediQueue
```

### 2. Backend setup

```bash
cd backend
npm install
```

Create a `.env` file based on `.env.example`:

```bash
cp .env.example .env
```

Update `.env` with your credentials:
- MongoDB Atlas connection string
- JWT secret key
- Cloudinary credentials
- SMTP email credentials (Gmail app password recommended)

### 3. Frontend setup

```bash
cd frontend
npm install
```

### 4. Seed demo data (optional)

```bash
cd backend
node seed.js
```

This creates demo accounts:
- **Admin**: admin@mediqueue.com / Admin@123
- **Doctor**: dr.sharma@mediqueue.com / Doctor@123
- **Receptionist**: reception@mediqueue.com / Reception@123
- **Patient**: patient@mediqueue.com / Patient@123

### 5. Run the application

Start both servers (from project root):

```bash
# Terminal 1 — Backend
cd backend
npm run dev

# Terminal 2 — Frontend
cd frontend
npm run dev
```

- Backend runs on: `http://localhost:5000`
- Frontend runs on: `http://localhost:5173`

## API Endpoints

| Module | Method | Endpoint | Access |
|--------|--------|----------|--------|
| Auth | POST | /api/auth/register | Public |
| Auth | POST | /api/auth/login | Public |
| Auth | GET | /api/auth/profile | Protected |
| Doctors | GET | /api/doctors | Public |
| Doctors | POST | /api/doctors | Admin |
| Schedule | GET | /api/schedules/:doctorId/slots | Public |
| Appointments | POST | /api/appointments | Patient/Receptionist |
| Queue | POST | /api/queue/check-in/:appointmentId | Receptionist |
| Queue | POST | /api/queue/doctor/:doctorId/next | Doctor |
| Dashboard | GET | /api/dashboard/admin | Admin |

See full API documentation in `backend/routes/` files.

## Deployment

| Service | Purpose |
|---------|---------|
| Vercel | Frontend hosting |
| Render | Backend + Socket.IO hosting |
| MongoDB Atlas | Database |
| Cloudinary | Image storage |

## License

ISC
