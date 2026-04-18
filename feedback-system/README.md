# 🎓 Student Feedback Management System (SFMS) v2.0

A **production-ready**, full-stack Student Feedback Management System with AI sentiment analysis, role-based access control, gamification, and advanced analytics.

---

## ✨ Features

### Core
- 🔐 **JWT Authentication** with bcrypt password hashing
- 👥 **3 Roles**: Admin, Faculty, Student
- 📊 **Real-time Analytics** dashboards
- 💬 **Feedback System** with 5-category ratings
- 📥 **PDF Report Export**

### Novel / Unique
| Feature | Description |
|---|---|
| 🤖 AI Sentiment Analysis | Classifies comments as Positive / Neutral / Negative |
| 💡 Smart Suggestions | Auto-generates improvement recommendations for low ratings |
| 📈 Trend Tracking | Faculty performance: Improving / Stable / Declining |
| 🔒 Anonymous Honesty Meter | Percentage of anonymous submissions shown |
| ⏰ Feedback Deadline Lock | Students can only edit within 48-hour window |
| 🏅 Gamification | Badges: Active Reviewer, Top Contributor, Feedback Champion |
| 🌡️ Heatmap Dashboard | Visual map of problematic subjects |
| 🚨 Early Warning System | Admin alerted when faculty rating drops below threshold |
| 🎙 Voice Feedback | Students can record audio feedback in browser |
| 🌐 Multi-language | English + Tamil (தமிழ்) toggle |
| 🔍 Spam Detection | Automatic detection of spam/duplicate feedback |
| ⚖️ Faculty Comparison | Side-by-side performance comparison of 2 faculty |
| 😊 Emotion Indicator | Dynamic emoji based on current rating selection |

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| Backend | Node.js, Express.js |
| Database | MongoDB (Mongoose ODM) |
| Auth | JWT + bcryptjs |
| Frontend | EJS, Vanilla JS, CSS3 (Glassmorphism) |
| Charts | Chart.js 4 |
| File Upload | Multer |
| PDF Export | PDFKit |
| Security | Helmet, CORS, Rate Limiting |

---

## 📁 Project Structure

```
feedback-system/
├── config/
│   └── db.js                  # MongoDB connection
├── controllers/
│   ├── authController.js      # Login, Register, Logout
│   ├── adminController.js     # Dashboard, Users, Analytics, PDF
│   ├── facultyController.js   # Faculty dashboard
│   ├── feedbackController.js  # Submit, Edit, Approve, Analytics
│   └── studentController.js   # Student dashboard, profile
├── middleware/
│   ├── auth.js                # JWT protect, authorize, generateToken
│   ├── upload.js              # Multer file upload
│   └── errorHandler.js        # Central error handler
├── models/
│   ├── User.js                # Student / Faculty / Admin
│   ├── Feedback.js            # Feedback with ratings, sentiment
│   ├── Subject.js             # Subject/Course model
│   ├── Department.js          # Department model
│   └── Alert.js               # Early warning alerts
├── routes/
│   ├── auth.js                # /auth/*
│   ├── admin.js               # /admin/*
│   ├── faculty.js             # /faculty/*
│   └── student.js             # /student/*
├── services/
│   └── sentimentService.js    # AI sentiment, spam detection, trend
├── utils/
│   └── seeder.js              # Database seeder with demo data
├── public/
│   ├── css/main.css           # Glassmorphism design system
│   ├── js/main.js             # API service, toasts, utilities
│   └── uploads/               # Uploaded files
├── views/
│   ├── auth/                  # login.ejs, register.ejs
│   ├── admin/                 # dashboard, users, feedbacks, analytics, subjects
│   ├── faculty/               # dashboard, feedback
│   ├── student/               # dashboard, feedback-form, edit-feedback, profile
│   ├── partials/              # head, sidebar, scripts
│   └── error.ejs
├── .env.example
├── .env
├── package.json
├── server.js
└── README.md
```

---

## 🚀 Installation & Setup

### Prerequisites
- Node.js >= 16
- MongoDB (local or MongoDB Atlas)

### Steps

```bash
# 1. Clone or extract the project
cd feedback-system

# 2. Install dependencies
npm install

# 3. Configure environment
cp .env.example .env
# Edit .env with your MongoDB URI and secrets

# 4. Seed database with demo data (optional but recommended)
npm run seed

# 5. Start the server
npm start

# Development mode (auto-restart)
npm run dev
```

The server will start at **http://localhost:3000**

---

## 🔑 Environment Variables

```env
PORT=3000
NODE_ENV=development
MONGO_URI=mongodb://localhost:27017/student_feedback_db
JWT_SECRET=your_secret_key_min_32_chars
JWT_EXPIRE=7d
ADMIN_EMAIL=admin@sfms.edu
ADMIN_PASSWORD=Admin@123
MAX_FILE_SIZE=5242880          # 5MB in bytes
FEEDBACK_EDIT_DEADLINE_HOURS=48
LOW_RATING_THRESHOLD=3
ALERT_RATING_THRESHOLD=2.5
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX=100
```

---

## 🌐 API Routes

### Auth
| Method | Route | Description |
|---|---|---|
| GET | /auth/login | Login page |
| GET | /auth/register | Register page |
| POST | /auth/login | Submit login |
| POST | /auth/register | Submit registration |
| GET | /auth/logout | Logout |

### Admin (requires admin role)
| Method | Route | Description |
|---|---|---|
| GET | /admin/dashboard | Admin dashboard |
| GET/POST | /admin/users | List / Create users |
| POST | /admin/users/:id | Update user |
| DELETE | /admin/users/:id | Deactivate user |
| GET/POST | /admin/subjects | List / Create subjects |
| DELETE | /admin/subjects/:id | Delete subject |
| GET | /admin/feedbacks | All feedbacks |
| POST | /admin/feedbacks/:id/approve | Approve feedback |
| GET | /admin/analytics | Analytics dashboard |
| GET | /admin/reports/download | Download PDF report |
| GET | /admin/compare-faculty | Compare 2 faculty (API) |
| GET | /admin/alerts | Get alerts (API) |
| POST | /admin/alerts/:id/read | Mark alert as read |

### Student (requires student role)
| Method | Route | Description |
|---|---|---|
| GET | /student/dashboard | Student dashboard |
| GET | /student/feedback | Feedback form |
| POST | /student/feedback | Submit feedback |
| GET | /student/feedback/:id/edit | Edit feedback |
| POST | /student/feedback/:id/edit | Update feedback |
| GET/POST | /student/profile | View / Update profile |

### Faculty (requires faculty role)
| Method | Route | Description |
|---|---|---|
| GET | /faculty/dashboard | Faculty dashboard |
| GET | /faculty/feedback | View received feedback |

---

## 👤 Demo Credentials

| Role | Email | Password |
|---|---|---|
| Admin | admin@sfms.edu | Admin@123 |
| Faculty | priya@sfms.edu | Faculty@123 |
| Student | arun@student.edu | Student@123 |

---

## 📊 Database Schema Overview

### User
- name, email, password (hashed), role (admin/faculty/student)
- department, rollNumber, year, subjects (faculty), designation
- badges (gamification), feedbackCount, isActive

### Feedback
- student, faculty, subject references
- ratings: { subjectKnowledge, teachingQuality, communication, labSupport, overallRating }
- averageRating (auto-calculated), emotion (emoji)
- comment, files (attachments), voiceNote
- sentiment: { label, score, keywords } (AI-analyzed)
- suggestions (smart recommendations)
- isAnonymous, isApproved, isSpam, spamScore
- editDeadline, isEditable

### Subject
- name, code, department, faculty, year, semester

### Alert
- type, faculty, message, threshold, currentValue, isRead

---

## 🔒 Security Features

- JWT tokens stored in HttpOnly cookies
- bcrypt password hashing (12 salt rounds)
- Helmet.js security headers
- CORS protection
- Rate limiting on auth routes
- Input validation
- Role-based route protection
- Spam detection for feedback

---

## 🤖 AI Sentiment Analysis

The sentiment analysis uses a **rule-based NLP approach** (no external API required):

1. Tokenizes comment text
2. Scores against positive/negative word dictionaries
3. Handles intensifiers ("very", "extremely") and negations ("not", "never")
4. Detects multi-word phrases
5. Returns: `{ label: 'positive'|'neutral'|'negative', score: 0-1, keywords: [] }`

---

## 📄 License

MIT License — Free for educational and commercial use.

---

Built with ❤️ for placement-ready project portfolios.
