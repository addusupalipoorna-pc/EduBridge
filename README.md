# EduBridge AI — Intelligent Computer Science Learning Platform

[![Node.js](https://img.shields.io/badge/Node.js-18%2B-green.svg)](https://nodejs.org)
[![React](https://img.shields.io/badge/React-18-blue.svg)](https://react.dev)
[![Vite](https://img.shields.io/badge/Vite-5-purple.svg)](https://vitejs.dev)
[![SQLite](https://img.shields.io/badge/Database-SQLite-blue.svg)](https://sqlite.org)

EduBridge AI is an enterprise-grade, AI-powered diagnostic and adaptive learning system for computer science students and educators.

---

## 📁 Clean Repository Structure

```
e:/ossc hask 2/
└── edubridge-ai/
    ├── backend/
    │   ├── src/
    │   │   ├── db.js                 # SQLite database initialization & migrations
    │   │   ├── seed.js               # Master syllabus, student mastery, quiz seed data
    │   │   ├── server.js             # Express application & route mounting
    │   │   ├── middleware/
    │   │   │   └── auth.js           # JWT authentication middleware
    │   │   ├── routes/
    │   │   │   ├── auth.js           # Google Social Auth, Email OTP, Login/Signup
    │   │   │   ├── badges.js         # Master badges catalog & XP reward system
    │   │   │   ├── dashboard.js      # Diagnostic summaries, progress metrics
    │   │   │   ├── execute.js        # Multi-case code compiler & test grader
    │   │   │   ├── gaps.js           # Conceptual gap detection & risk classification
    │   │   │   ├── practice.js       # Diagnostic quiz submission & scoring
    │   │   │   ├── topics.js         # Syllabus catalog & topic completion triggers
    │   │   │   └── tutor.js          # ChatGPT-grade tutor & Teacher conversation monitor
    │   │   └── services/
    │   │       ├── ai.js             # Anthropic / Claude AI API service
    │   │       └── tutor.js          # Grounded multi-course AI tutoring knowledge engine
    │   ├── package.json
    │   └── .env
    └── frontend/
        ├── src/
        │   ├── api/
        │   │   └── client.js         # Universal REST API client
        │   ├── auth/
        │   │   ├── AuthContext.jsx   # Role-aware authentication context & auto-session
        │   │   └── ThemeContext.jsx  # Dark/Light theme state provider
        │   ├── components/
        │   │   ├── AITutorPanel.jsx          # Embedded AI Tutor sidebar
        │   │   ├── BadgesShowcase.jsx        # Holographic animated rewards showcase
        │   │   ├── BranchingRoadmap.jsx      # Visual interactive DAG learning graph
        │   │   ├── CodeLab.jsx               # Multi-language IDE & automated test-case runner
        │   │   ├── IdeSandboxMini.jsx        # Embedded Python sandbox
        │   │   ├── LearningActivityChart.jsx # Weekly accuracy sparkline area chart
        │   │   ├── PracticeQuiz.jsx          # Diagnostic quiz modal & check questions
        │   │   ├── ProfileModal.jsx          # User profile & badge showcase modal
        │   │   ├── ProgressRing.jsx          # Circular SVG mastery gauge
        │   │   ├── Sidebar.jsx               # Navigation bar
        │   │   └── TopBar.jsx                # Top bar with streak, XP, & theme toggle
        │   ├── data/
        │   │   └── codingQuestions.js        # Practice challenges & unit test bank
        │   ├── pages/
        │   │   ├── AiTutorPage.jsx           # Dedicated full-screen ChatGPT-grade AI Tutor
        │   │   ├── CodeLabPage.jsx           # Dedicated full-screen Code Lab
        │   │   ├── Courses.jsx               # Complete Computer Science catalog
        │   │   ├── Dashboard.jsx             # Clean full-width Student Dashboard
        │   │   ├── Landing.jsx               # Landing page with interactive demo
        │   │   ├── LearningWorkspace.jsx     # Lecture viewer & post-video progression
        │   │   ├── Login.jsx                 # Professional Google Sign-In & Auth
        │   │   ├── Onboarding.jsx            # Learner goal & language onboarding
        │   │   ├── Practice.jsx              # Problem bank & challenge filters
        │   │   ├── Projects.jsx              # Capstone projects & submission
        │   │   ├── Roadmaps.jsx              # 4 domain roadmaps with video links
        │   │   └── TeacherDashboard.jsx      # Cohort diagnostics & live tutor monitor
        │   ├── App.jsx                       # Application router
        │   ├── index.css                     # Design tokens & glassmorphism styling
        │   └── main.jsx                      # React entry point
        ├── package.json
        └── vite.config.js
```

---

## 🚀 Quick Start Guide

### 1. Backend Server Setup
```bash
cd edubridge-ai/backend
npm install
npm run seed     # Seed database with courses and quizzes
node src/server.js
# Backend runs on http://localhost:4000
```

### 2. Frontend Application Setup
```bash
cd edubridge-ai/frontend
npm install
npm run dev
# Frontend runs on http://localhost:5173
```

---

## 👥 Demo User Accounts

| Role | Email | Password | Landing Route |
| :--- | :--- | :--- | :--- |
| **Student** | `student@edubridge.ai` | `password123` | `/dashboard` |
| **Teacher** | `teacher@edubridge.ai` | `password123` | `/teacher` |
| **Custom Google** | *(Any email via Google Sign-In)* | *(One-Click Google Auth)* | Selected Role (`/dashboard` or `/teacher`) |

---

## 🏆 Key Capabilities
* **Interactive Code Lab & Auto-Grader**: Real compiler executing code against test cases with clues & hints.
* **Grounded ChatGPT-Grade AI Tutor**: Multilingual tutoring (*English, Telugu, Hindi, Tamil*) across Python, C, C++, Java, JS, DSA, SQL, OS, and ML.
* **Live Teacher Oversight**: Real-time student AI conversation monitor and diagnostic risk indicators.
* **Holographic Achievement Badges**: SQLite-persisted animated reward cards and XP bonuses upon course milestone completions.
* **Clean Full-Width Dashboard**: Visual branching roadmap, IDE mini-sandbox, progress gauge, and weekly accuracy area chart.