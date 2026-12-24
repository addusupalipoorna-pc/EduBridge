import { useState } from "react";
import { useLocation } from "react-router-dom";
import Sidebar from "../components/Sidebar.jsx";
import TopBar from "../components/TopBar.jsx";
import ProfileModal from "../components/ProfileModal.jsx";
import CodeLab from "../components/CodeLab.jsx";
import { useTheme } from "../auth/ThemeContext.jsx";

export default function CodeLabPage() {
  const { theme } = useTheme();
  const isLight = theme === "light";
  const location = useLocation();

  const [profileModalOpen, setProfileModalOpen] = useState(false);

  // Read query params or location state for initial question
  const queryParams = new URLSearchParams(location.search);
  const initialQ = queryParams.get("question") || location.state?.questionId;

  return (
    <div
      className={`h-screen h-[100dvh] overflow-hidden flex font-sans transition-colors duration-300 ${
        isLight ? "bg-[#F8FAFC] text-slate-800" : "bg-[#080B14] text-slate-100"
      }`}
    >
      <Sidebar onOpenProfile={() => setProfileModalOpen(true)} />

      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <TopBar title="Interactive Code Lab" onOpenProfile={() => setProfileModalOpen(true)} />

        <main className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-7 space-y-6">
          <CodeLab initialQuestionId={initialQ} />
        </main>
      </div>

      <ProfileModal
        isOpen={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
      />
    </div>
  );
}
