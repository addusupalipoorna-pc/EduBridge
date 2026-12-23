import { useEffect, useState } from "react";
import { ShieldCheck, Download, Trash2, Flag, Cloud, Activity, Lock, Bell } from "lucide-react";
import { useNavigate } from "react-router-dom";
import Sidebar from "../components/Sidebar.jsx";
import TopBar from "../components/TopBar.jsx";
import ProfileModal from "../components/ProfileModal.jsx";
import { useTheme } from "../auth/ThemeContext.jsx";
import { useAuth } from "../auth/AuthContext.jsx";
import { useToast } from "../components/ToastContext.jsx";
import { api } from "../api/client";
import { requestFcmDeviceToken, syncFirestoreNotificationPrefs } from "../firebase";

export default function PrivacyTransparencyPage() {
  const { theme } = useTheme();
  const { user, logout } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const isLight = theme === "light";

  const [status, setStatus] = useState(null);
  const [consent, setConsent] = useState({
    data_collection_consent: 1,
    ai_analytics_consent: 1,
    ab_testing_consent: 1,
    retention_policy_days: 365,
  });
  const [notifPrefs, setNotifPrefs] = useState({
    daily_reminders: true,
    upcoming_revisions: true,
    quiz_reminders: true,
    progress_alerts: true,
    preferred_hour: 19,
    device_count: 0,
  });
  const [fcmStatusNote, setFcmStatusNote] = useState("");
  const [reviewNote, setReviewNote] = useState("");
  const [reviewType, setReviewType] = useState("retention_prediction");
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  const [probing, setProbing] = useState(false);

  async function loadStatus(probe = false) {
    if (probe) setProbing(true);
    try {
      const res = await api.privacyStatus(probe);
      setStatus(res);
      if (res.consent) setConsent(res.consent);
      const np = await api.notificationPreferences().catch(() => null);
      if (np?.preferences) setNotifPrefs(np.preferences);
      if (probe) toast({ title: "Cloud & AI connection probe completed", type: "info" });
    } catch (err) {
      toast({ title: "Privacy Load Error", description: err.message, type: "error" });
    } finally {
      if (probe) setProbing(false);
    }
  }

  useEffect(() => {
    loadStatus();
  }, []);

  async function handleSaveConsent() {
    try {
      await api.updateConsent({
        data_collection_consent: Boolean(consent.data_collection_consent),
        ai_analytics_consent: Boolean(consent.ai_analytics_consent),
        ab_testing_consent: Boolean(consent.ab_testing_consent),
        retention_policy_days: Number(consent.retention_policy_days),
      });
      toast({ title: "Consent & retention policy saved", type: "success" });
      loadStatus();
    } catch (err) {
      toast({ title: "Save failed", description: err.message, type: "error" });
    }
  }

  async function handleCleanup() {
    try {
      const res = await api.cleanupExpiredData();
      toast({
        title: "Retention cleanup completed",
        description: `Removed ${res?.recordsDeleted ?? 0} expired record(s) older than ${consent.retention_policy_days} days.`,
        type: "success",
      });
      loadStatus();
    } catch (err) {
      toast({ title: "Cleanup failed", description: err.message, type: "error" });
    }
  }

  async function handleSaveNotifPrefs() {
    try {
      const res = await api.updateNotificationPreferences(notifPrefs);
      if (res?.preferences) setNotifPrefs(res.preferences);
      if (user?.firebase_uid || user?.id) {
        await syncFirestoreNotificationPrefs(user.firebase_uid || user.id, notifPrefs);
      }
      toast({ title: "Notification & FCM preferences saved", type: "success" });
    } catch (err) {
      toast({ title: "Failed to save notification preferences", description: err.message, type: "error" });
    }
  }

  async function handleEnableFcmPush() {
    const res = await requestFcmDeviceToken();
    if (res.token) {
      await api.registerFcmToken(res.token);
      setFcmStatusNote("FCM device token registered successfully.");
      toast({ title: "Browser push notifications enabled (FCM)", type: "success" });
      loadStatus();
    } else {
      const msgMap = {
        unsupported_browser: "Browser does not support Web Push Notifications (in-app notifications remain active).",
        messaging_unsupported: "Firebase Messaging is unsupported in this browser context.",
        permission_denied: "Notification permission was denied by the browser.",
        vapid_key_missing: "Notification permission granted & service worker registered; add VITE_FIREBASE_VAPID_KEY for external Web Push tokens.",
      };
      const note = msgMap[res.reason] || `FCM unavailable (${res.reason})`;
      setFcmStatusNote(note);
      toast({ title: "FCM Status", description: note, type: "info" });
    }
  }

  async function handleCheckReminders() {
    try {
      const res = await api.checkDueReminders();
      toast({
        title: "Reminder Check Complete",
        description: `Created ${res?.notificationsCreated ?? 0} reminder(s) locally on Spark schedule.`,
        type: "success",
      });
    } catch (err) {
      toast({ title: "Reminder check failed", description: err.message, type: "error" });
    }
  }

  async function handleExport() {
    try {
      const txt = await api.exportMyData();
      const blob = new Blob([txt], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "edubridge-my-data-export.json";
      a.click();
      URL.revokeObjectURL(url);
      toast({ title: "Full JSON data archive exported", type: "success" });
      loadStatus();
    } catch (err) {
      toast({ title: "Export failed", description: err.message, type: "error" });
    }
  }

  async function handleSubmitReview(e) {
    e.preventDefault();
    if (!reviewNote.trim()) return;
    try {
      await api.submitHumanReview({
        targetType: reviewType,
        targetId: "user_report",
        decision: "flagged",
        reviewerNote: reviewNote,
      });
      setReviewNote("");
      toast({ title: "Human review flag recorded", type: "success" });
      loadStatus();
    } catch (err) {
      toast({ title: "Submit failed", description: err.message, type: "error" });
    }
  }

  async function handleDeleteAccount() {
    if (deleteConfirm !== "DELETE") {
      toast({ title: 'Type "DELETE" to confirm account removal', type: "error" });
      return;
    }
    try {
      await api.deleteMyAccount();
      toast({ title: "Account and all learning records deleted", type: "info" });
      logout();
      navigate("/");
    } catch (err) {
      toast({ title: "Delete failed", description: err.message, type: "error" });
    }
  }

  const cardCls = `rounded-3xl p-5 border ${
    isLight ? "bg-white border-slate-200 shadow-xs" : "bg-[#0F1526]/95 border-slate-800"
  }`;

  return (
    <div className={`min-h-screen flex font-sans ${isLight ? "bg-[#F8FAFC] text-slate-800" : "bg-[#080B14] text-slate-100"}`}>
      <Sidebar onOpenProfile={() => setProfileModalOpen(true)} />
      <div className="flex-1 flex flex-col min-w-0">
        <TopBar title="Privacy, Ethics & AI Transparency" onOpenProfile={() => setProfileModalOpen(true)} />

        <main className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-7 space-y-6 max-w-6xl w-full mx-auto">
          <div>
            <h2 className={`font-display font-bold text-2xl flex items-center gap-2 ${isLight ? "text-slate-900" : "text-white"}`}>
              <ShieldCheck className="h-6 w-6 text-emerald-400" />
              Ethical AI, Data Governance & Cloud Transparency
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Control your learning-data consent, inspect how AI & ML estimates are produced, export or delete your records, and verify live cloud/AI provider status.
            </p>
          </div>

          {/* Ethical AI Disclaimers */}
          <div className={`${cardCls} border-emerald-500/30 bg-emerald-500/5`}>
            <h3 className="font-display font-bold text-sm mb-2 flex items-center gap-2 text-emerald-400">
              <Lock className="h-4 w-4" /> AI Transparency & Limitations
            </h3>
            <ul className="space-y-1.5 text-xs text-slate-300 list-disc pl-4">
              {(status?.disclaimers || []).map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
          </div>

          {/* Provider & GCP Connectivity Status */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className={cardCls}>
              <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
                <h3 className="font-display font-bold text-sm flex items-center gap-2">
                  <Cloud className="h-4 w-4 text-cyan-400" /> Generative AI & GCP Infrastructure Status
                </h3>
                <button
                  type="button"
                  onClick={() => loadStatus(true)}
                  disabled={probing}
                  className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-cyan-600/20 border border-cyan-500/30 text-cyan-400 hover:bg-cyan-600/30 disabled:opacity-50"
                >
                  {probing ? "Probing..." : "Run Live Cloud Probe"}
                </button>
              </div>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">AI Provider Status:</span>
                  <strong className="text-cyan-400">{status?.aiConfig?.statusLabel || "Checking..."}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">GCP STATUS:</span>
                  <strong className={status?.gcp?.connected ? "text-emerald-400" : "text-amber-400"}>
                    {status?.gcp?.gcpStatus || "NOT CONNECTED"}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Vertex AI Enabled:</span>
                  <strong>{status?.gcp?.vertexAiEnabled ? "Yes" : "No (Local Google AI Studio / Fallback)"}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Estimated Token Usage:</span>
                  <strong className="font-mono">{status?.tokenUsage?.estimatedTokens ?? 0} tokens ({status?.tokenUsage?.calls ?? 0} calls)</strong>
                </div>
              </div>
              {status?.cloudServices && (
                <div className="mt-3 pt-3 border-t border-slate-800/40 grid grid-cols-2 sm:grid-cols-3 gap-2 text-[10px] font-mono">
                  {Object.entries(status.cloudServices).map(([k, v]) => (
                    <div key={k} className={`p-2 rounded-xl border ${isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14] border-slate-800"}`}>
                      <span className="text-slate-400 block uppercase">{k}</span>
                      <strong className={v === "CONNECTED" ? "text-emerald-400" : "text-amber-400"}>{v}</strong>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Consent & Retention Controls */}
            <div className={`${cardCls} space-y-3`}>
              <h3 className="font-display font-bold text-sm">Learner Consent & Retention Policy</h3>
              <label className="flex items-center justify-between text-xs cursor-pointer">
                <span>Allow learning-activity & recall data collection</span>
                <input
                  type="checkbox"
                  checked={Boolean(consent.data_collection_consent)}
                  onChange={(e) => setConsent((p) => ({ ...p, data_collection_consent: e.target.checked ? 1 : 0 }))}
                />
              </label>
              <label className="flex items-center justify-between text-xs cursor-pointer">
                <span>Allow Gemini / ML analytics & recommendations</span>
                <input
                  type="checkbox"
                  checked={Boolean(consent.ai_analytics_consent)}
                  onChange={(e) => setConsent((p) => ({ ...p, ai_analytics_consent: e.target.checked ? 1 : 0 }))}
                />
              </label>
              <label className="flex items-center justify-between text-xs cursor-pointer">
                <span>Participate in A/B revision strategy comparison</span>
                <input
                  type="checkbox"
                  checked={Boolean(consent.ab_testing_consent)}
                  onChange={(e) => setConsent((p) => ({ ...p, ab_testing_consent: e.target.checked ? 1 : 0 }))}
                />
              </label>
              <div className="flex items-center justify-between text-xs">
                <span>Data retention window (days):</span>
                <input
                  type="number"
                  min={30}
                  max={1825}
                  value={consent.retention_policy_days}
                  onChange={(e) => setConsent((p) => ({ ...p, retention_policy_days: Number(e.target.value) }))}
                  className={`w-24 rounded-xl border px-2.5 py-1 text-xs font-mono ${isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14] border-slate-800"}`}
                />
              </div>
              <button onClick={handleSaveConsent} className="w-full py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold">
                Save Governance Preferences
              </button>
            </div>
          </div>

          {/* Firebase & FCM Notification Preferences (Spark Plan ₹0) */}
          <div className={cardCls}>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h3 className="font-display font-bold text-sm flex items-center gap-2">
                <Bell className="h-4 w-4 text-cyan-400" /> Firebase Auth, Firestore & FCM Reminders (Spark Plan ₹0)
              </h3>
              <span className="text-[11px] font-mono text-emerald-400">
                Project: {status?.firebase?.projectId || "edu-bridge-ai-180e3"} · {status?.firebase?.firestoreStatus || "CONFIGURED"}
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs mb-4">
              <label className="flex items-center justify-between cursor-pointer">
                <span>Daily revision reminders</span>
                <input
                  type="checkbox"
                  checked={Boolean(notifPrefs.daily_reminders)}
                  onChange={(e) => setNotifPrefs((p) => ({ ...p, daily_reminders: e.target.checked }))}
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span>Upcoming spaced-repetition alerts</span>
                <input
                  type="checkbox"
                  checked={Boolean(notifPrefs.upcoming_revisions)}
                  onChange={(e) => setNotifPrefs((p) => ({ ...p, upcoming_revisions: e.target.checked }))}
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span>Delayed-recall & quiz reminders</span>
                <input
                  type="checkbox"
                  checked={Boolean(notifPrefs.quiz_reminders)}
                  onChange={(e) => setNotifPrefs((p) => ({ ...p, quiz_reminders: e.target.checked }))}
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span>Learning progress milestone alerts</span>
                <input
                  type="checkbox"
                  checked={Boolean(notifPrefs.progress_alerts)}
                  onChange={(e) => setNotifPrefs((p) => ({ ...p, progress_alerts: e.target.checked }))}
                />
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSaveNotifPrefs}
                className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold"
              >
                Save Notification Preferences
              </button>
              <button
                type="button"
                onClick={handleEnableFcmPush}
                className="px-4 py-2 rounded-xl bg-cyan-600/20 hover:bg-cyan-600/30 border border-cyan-500/30 text-cyan-400 text-xs font-bold"
              >
                Enable Browser Push (FCM) · Devices: {notifPrefs.device_count || 0}
              </button>
              <button
                type="button"
                onClick={handleCheckReminders}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold"
              >
                Check Due Reminders Now
              </button>
            </div>
            {fcmStatusNote && <p className="mt-2.5 text-[11px] text-slate-400">{fcmStatusNote}</p>}
          </div>

          {/* Human Review & Data Portability / Deletion */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <form onSubmit={handleSubmitReview} className={`${cardCls} space-y-3`}>
              <h3 className="font-display font-bold text-sm flex items-center gap-2">
                <Flag className="h-4 w-4 text-amber-400" /> Human Review for AI Decisions
              </h3>
              <p className="text-[11px] text-slate-400">
                Dispute a short-answer AI grade, flag an inaccurate quiz question, or question a retention-risk alert.
              </p>
              <select
                value={reviewType}
                onChange={(e) => setReviewType(e.target.value)}
                className={`w-full rounded-xl border px-3 py-2 text-xs ${isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14] border-slate-800"}`}
              >
                <option value="retention_prediction">Retention Risk Prediction</option>
                <option value="quiz_question">AI Quiz Question</option>
                <option value="short_answer">Short-Answer Semantic Grade</option>
                <option value="recommendation">AI Revision Recommendation</option>
              </select>
              <textarea
                rows={2}
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                placeholder="Explain what should be reviewed or corrected..."
                className={`w-full rounded-xl border px-3 py-2 text-xs ${isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14] border-slate-800"}`}
              />
              <button type="submit" className="w-full py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold">
                Submit for Human Review
              </button>
            </form>

            <div className={`${cardCls} space-y-4`}>
              <h3 className="font-display font-bold text-sm">Data Export & Account Deletion</h3>
              <button
                onClick={handleExport}
                className="w-full py-2.5 rounded-xl bg-cyan-600/20 hover:bg-cyan-600/30 border border-cyan-500/30 text-cyan-400 text-xs font-bold flex items-center justify-center gap-2"
              >
                <Download className="h-4 w-4" /> Export All My Learning Data (JSON)
              </button>
              <button
                type="button"
                onClick={handleCleanup}
                className="w-full py-2 rounded-xl bg-violet-600/15 hover:bg-violet-600/25 border border-violet-500/30 text-violet-300 text-xs font-bold"
              >
                Run Expiry Cleanup
              </button>
              <div className="pt-3 border-t border-slate-800/60 space-y-2">
                <p className="text-[11px] text-rose-400 font-semibold">Danger Zone: Permanently delete account & all records</p>
                <div className="flex gap-2">
                  <input
                    value={deleteConfirm}
                    onChange={(e) => setDeleteConfirm(e.target.value)}
                    placeholder='Type "DELETE" to confirm'
                    className={`flex-1 rounded-xl border px-3 py-2 text-xs ${isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14] border-slate-800"}`}
                  />
                  <button
                    onClick={handleDeleteAccount}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete Account
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Audit Log */}
          <div className={cardCls}>
            <h3 className="font-display font-bold text-sm mb-3 flex items-center gap-2">
              <Activity className="h-4 w-4 text-violet-400" /> Sensitive-Free Audit Log
            </h3>
            <div className="space-y-1.5 max-h-56 overflow-y-auto text-xs">
              {(status?.auditLogs || []).length === 0 ? (
                <p className="text-slate-400">No governance or assessment events logged yet.</p>
              ) : (
                status.auditLogs.map((log) => (
                  <div key={log.id} className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-900/40 border border-slate-800/60">
                    <span><strong className="text-cyan-400">{log.action}</strong> · {log.resource} ({log.detail})</span>
                    <span className="font-mono text-[10px] text-slate-500">{log.created_at}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </main>
      </div>
      <ProfileModal isOpen={profileModalOpen} onClose={() => setProfileModalOpen(false)} />
    </div>
  );
}
