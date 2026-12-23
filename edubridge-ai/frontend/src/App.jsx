import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { useAuth } from "./auth/AuthContext.jsx";
import Landing from "./pages/Landing.jsx";
import Login from "./pages/Login.jsx";
import Signup from "./pages/Signup.jsx";
import AuthCallback from "./pages/AuthCallback.jsx";
import Onboarding from "./pages/Onboarding.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Courses from "./pages/Courses.jsx";
import Practice from "./pages/Practice.jsx";
import Projects from "./pages/Projects.jsx";
import LearningWorkspace from "./pages/LearningWorkspace.jsx";
import TeacherDashboard from "./pages/TeacherDashboard.jsx";
import Roadmaps from "./pages/Roadmaps.jsx";
import CodeLabPage from "./pages/CodeLabPage.jsx";
import AiTutorPage from "./pages/AiTutorPage.jsx";
import StudyTracker from "./pages/StudyTracker.jsx";
import RetentionPredictor from "./pages/RetentionPredictor.jsx";
import RevisionPlanner from "./pages/RevisionPlanner.jsx";
import QuizStudio from "./pages/QuizStudio.jsx";
import PdfLab from "./pages/PdfLab.jsx";
import AnalyticsPage from "./pages/AnalyticsPage.jsx";
import DelayedRecallPage from "./pages/DelayedRecallPage.jsx";
import LearningGapsPage from "./pages/LearningGapsPage.jsx";
import PrivacyTransparencyPage from "./pages/PrivacyTransparencyPage.jsx";

function Protected({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

function FullScreenLoader() {
  return (
    <div className="h-screen w-screen flex items-center justify-center bg-[#080B14]">
      <div className="flex items-center gap-3 text-slate-400">
        <div className="h-8 w-8 rounded-full border-2 border-violet-500 border-t-transparent animate-spin" />
        <span className="font-display font-semibold text-slate-200">Loading EduBridge AI…</span>
      </div>
    </div>
  );
}

export default function App() {
  const location = useLocation();
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={location.pathname}
        initial={{ opacity: 0.92 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.16 }}
        className="min-h-screen"
      >
        <Routes location={location}>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/auth/callback" element={<AuthCallback />} />
          <Route path="/onboarding" element={<Protected><Onboarding /></Protected>} />
          <Route path="/dashboard" element={<Protected><Dashboard /></Protected>} />
          <Route path="/tracker" element={<Protected><StudyTracker /></Protected>} />
          <Route path="/retention" element={<Protected><RetentionPredictor /></Protected>} />
          <Route path="/planner" element={<Protected><RevisionPlanner /></Protected>} />
          <Route path="/recall" element={<Protected><DelayedRecallPage /></Protected>} />
          <Route path="/gaps" element={<Protected><LearningGapsPage /></Protected>} />
          <Route path="/quizzes" element={<Protected><QuizStudio /></Protected>} />
          <Route path="/pdf-lab" element={<Protected><PdfLab /></Protected>} />
          <Route path="/analytics" element={<Protected><AnalyticsPage /></Protected>} />
          <Route path="/privacy" element={<Protected><PrivacyTransparencyPage /></Protected>} />
          <Route path="/courses" element={<Protected><Courses /></Protected>} />
          <Route path="/roadmaps" element={<Protected><Roadmaps /></Protected>} />
          <Route path="/practice" element={<Protected><Practice /></Protected>} />
          <Route path="/projects" element={<Protected><Projects /></Protected>} />
          <Route path="/learn/:topicId" element={<Protected><LearningWorkspace /></Protected>} />
          <Route path="/codelab" element={<Protected><CodeLabPage /></Protected>} />
          <Route path="/tutor" element={<Protected><AiTutorPage /></Protected>} />
          <Route path="/teacher" element={<Protected><TeacherDashboard /></Protected>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </motion.div>
    </AnimatePresence>
  );
}
