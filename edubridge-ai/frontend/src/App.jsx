import { Routes, Route, Navigate } from "react-router-dom";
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
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/signup" element={<Signup />} />
      <Route path="/auth/callback" element={<AuthCallback />} />
      <Route
        path="/onboarding"
        element={
          <Protected>
            <Onboarding />
          </Protected>
        }
      />
      <Route
        path="/dashboard"
        element={
          <Protected>
            <Dashboard />
          </Protected>
        }
      />
      <Route
        path="/courses"
        element={
          <Protected>
            <Courses />
          </Protected>
        }
      />
      <Route
        path="/roadmaps"
        element={
          <Protected>
            <Roadmaps />
          </Protected>
        }
      />
      <Route
        path="/practice"
        element={
          <Protected>
            <Practice />
          </Protected>
        }
      />
      <Route
        path="/projects"
        element={
          <Protected>
            <Projects />
          </Protected>
        }
      />
      <Route
        path="/learn/:topicId"
        element={
          <Protected>
            <LearningWorkspace />
          </Protected>
        }
      />
      <Route
        path="/codelab"
        element={
          <Protected>
            <CodeLabPage />
          </Protected>
        }
      />
      <Route
        path="/tutor"
        element={
          <Protected>
            <AiTutorPage />
          </Protected>
        }
      />
      <Route
        path="/teacher"
        element={
          <Protected>
            <TeacherDashboard />
          </Protected>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
