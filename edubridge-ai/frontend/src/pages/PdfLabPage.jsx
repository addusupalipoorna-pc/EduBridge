import { useState } from "react";
import Sidebar from "../components/Sidebar.jsx";
import TopBar from "../components/TopBar.jsx";
import ProfileModal from "../components/ProfileModal.jsx";
import DocumentLabPanel from "../components/DocumentLabPanel.jsx";
import { useTheme } from "../auth/ThemeContext.jsx";

export default function PdfLabPage() {
  const { theme } = useTheme();
  const isLight = theme === "light";
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  return (
    <div
      className={`h-screen h-[100dvh] overflow-hidden flex font-sans transition-colors duration-300 ${
        isLight ? "bg-[#F8FAFC] text-slate-800" : "bg-[#080B14] text-slate-100"
      }`}
    >
      <Sidebar onOpenProfile={() => setProfileModalOpen(true)} />

      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <TopBar title="PDF & Document Lab" onOpenProfile={() => setProfileModalOpen(true)} />

        <main className="flex-1 overflow-y-auto p-4 md:p-6 flex flex-col gap-4 max-w-6xl w-full mx-auto">
          <DocumentLabPanel />
        </main>
      </div>

      <ProfileModal isOpen={profileModalOpen} onClose={() => setProfileModalOpen(false)} />
    </div>
  );
}
