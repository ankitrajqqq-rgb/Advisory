import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { HiOutlineArrowPath } from "react-icons/hi2";
import { apiFetch } from "../lib/api";

export default function AuthCallback() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    const error = searchParams.get("error");
    if (error) {
      navigate(`/login?error=${encodeURIComponent(error)}`, { replace: true });
      return;
    }

    const code = searchParams.get("code");
    const directToken = searchParams.get("token");

    const handleLoginSuccess = (payload) => {
      try {
        localStorage.setItem("token", payload.token);
        localStorage.setItem("userRole", payload.role || "USER");
        if (payload.userId) localStorage.setItem("userId", payload.userId);
        if (payload.userName) localStorage.setItem("userName", payload.userName);
        if (payload.email) localStorage.setItem("userEmail", payload.email);

        if (payload.role === "ADMIN") {
          navigate("/admin", { replace: true });
        } else if (payload.role === "EXPERT") {
          navigate("/expert-dashboard", { replace: true });
        } else {
          navigate("/dashboard", { replace: true });
        }
      } catch (err) {
        console.error("Failed to save auth state to localStorage:", err);
        setErrorMessage("Failed to store authentication details. Please ensure cookies and localStorage are enabled.");
      }
    };

    if (code) {
      // Exchange short-lived single-use code for JWT session
      apiFetch("/auth/google/exchange", {
        method: "POST",
        body: JSON.stringify({ code }),
      })
        .then((res) => {
          if (res?.token) {
            handleLoginSuccess(res);
          } else {
            navigate("/login?error=" + encodeURIComponent("Failed to retrieve authentication token."), { replace: true });
          }
        })
        .catch((err) => {
          console.error("Code exchange failed:", err);
          navigate("/login?error=" + encodeURIComponent(err.message || "Authentication code exchange failed."), { replace: true });
        });
    } else if (directToken) {
      handleLoginSuccess({
        token: directToken,
        role: searchParams.get("role"),
        userId: searchParams.get("userId"),
        userName: searchParams.get("userName"),
        email: searchParams.get("email"),
      });
    } else {
      navigate("/login", { replace: true });
    }
  }, [navigate, searchParams]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 text-center shadow-sm">
        {errorMessage ? (
          <div>
            <p className="text-sm font-semibold text-red-600">{errorMessage}</p>
            <button
              onClick={() => navigate("/login", { replace: true })}
              className="mt-4 rounded-lg bg-navy px-4 py-2 text-sm text-white hover:bg-navy/90"
            >
              Return to Login
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center gap-3">
            <HiOutlineArrowPath className="h-8 w-8 animate-spin text-emerald" />
            <p className="text-base font-semibold text-ink">Completing Google authentication...</p>
            <p className="text-xs text-muted">Please wait while we redirect you to your dashboard.</p>
          </div>
        )}
      </div>
    </div>
  );
}
