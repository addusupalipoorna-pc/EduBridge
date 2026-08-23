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
      navigate(`/login?error=${encodeURIComponent(error)}`);
      return;
    }

    if (token) {
      localStorage.setItem("edubridge_token", token);
      api
        .me()
        .then((data) => {
          if (data?.user) {
            updateUser(data.user);
            navigate(data.user.role === "teacher" ? "/teacher" : "/dashboard");
          } else {
            navigate("/dashboard");
          }
        })
        .catch(() => {
          navigate("/dashboard");
        });
    } else {
      navigate("/login");
    }
  }, [searchParams, navigate, updateUser]);

  return (
    <div className="min-h-screen bg-bg flex items-center justify-center">
      <div className="flex flex-col items-center gap-3 text-ink-muted">
        <div className="h-9 w-9 rounded-full border-2 border-violet border-t-transparent animate-spin" />
        <span className="font-display text-sm">Authenticating your real account with EduBridge AI…</span>
      </div>
    </div>
  );
}
