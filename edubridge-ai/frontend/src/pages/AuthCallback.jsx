import { useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import { api } from "../api/client";

export default function AuthCallback() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { updateUser } = useAuth();

  useEffect(() => {
    const token = searchParams.get("token");
    const error = searchParams.get("error");

    if (error) {
      navigate(`/login?error=${encodeURIComponent(error)}`, { replace: true });
      return;
    }

    if (token) {
      localStorage.setItem("edubridge_token", token);
      api
        .me()
        .then((data) => {
          if (data?.user) {
            updateUser(data.user);
            navigate("/dashboard", { replace: true });
          } else {
            localStorage.removeItem("edubridge_token");
            navigate("/login?error=Authentication%20failed", { replace: true });
          }
        })
        .catch(() => {
          localStorage.removeItem("edubridge_token");
          navigate("/login?error=Failed%20to%20verify%20session", { replace: true });
        });
    } else {
      navigate("/login", { replace: true });
    }
  }, [searchParams, navigate, updateUser]);

  const provider = searchParams.get("provider") || "OAuth";

  return (
    <div className="min-h-screen bg-[#080B14] flex items-center justify-center">
      <div className="flex flex-col items-center gap-3 text-slate-400">
        <div className="h-9 w-9 rounded-full border-2 border-violet-500 border-t-transparent animate-spin" />
        <span className="font-display text-sm">
          {provider === "github"
            ? "Verifying your GitHub account with EduBridge AI…"
            : "Verifying your Google account with EduBridge AI…"}
        </span>
      </div>
    </div>
  );
}
