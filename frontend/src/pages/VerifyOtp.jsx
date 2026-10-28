import { useState, useEffect } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { apiFetch } from "../lib/api";

const STORAGE_EMAIL_KEY = "advisory_pending_email";
const STORAGE_EXPERT_KEY = "advisory_pending_is_expert";

export default function VerifyOtp() {
  const navigate = useNavigate();
  const location = useLocation();

  const navEmail = location.state?.email || "";
  const navIsExpert = location.state?.isExpert;

  const savedEmail = (() => {
    try {
      return sessionStorage.getItem(STORAGE_EMAIL_KEY) || "";
    } catch {
      return "";
    }
  })();

  const savedIsExpert = (() => {
    try {
      return sessionStorage.getItem(STORAGE_EXPERT_KEY) === "true";
    } catch {
      return false;
    }
  })();

  const initialEmail = (navEmail || savedEmail).trim();
  const isExpert = Boolean(navIsExpert ?? savedIsExpert);

  const [email, setEmail] = useState(initialEmail);
  const [isEditingEmail, setIsEditingEmail] = useState(!initialEmail);
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Countdown timer for Resend OTP button
  useEffect(() => {
    if (cooldown <= 0) return;
    const interval = setInterval(() => {
      setCooldown((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [cooldown]);

  const handleEmailChange = (e) => {
    const val = e.target.value;
    setEmail(val);
    try {
      sessionStorage.setItem(STORAGE_EMAIL_KEY, val.trim());
    } catch {
      // Ignore storage errors in restricted contexts
    }
  };

  const handleResendOtp = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError("Please enter your registered email address to request a new OTP.");
      setIsEditingEmail(true);
      return;
    }

    setResending(true);
    setError("");
    setSuccess("");

    try {
      const result = await apiFetch("/auth/resend-otp", {
        method: "POST",
        body: JSON.stringify({ email: trimmedEmail }),
      });

      setSuccess(result.message || "A new verification OTP has been sent. Please check your email.");
      setCooldown(60);
    } catch (err) {
      const msg = err.message || "Failed to resend OTP";
      setError(msg);

      // Check if server indicated remaining cooldown seconds
      const secondsMatch = msg.match(/(\d+)\s*second/i);
      if (secondsMatch && secondsMatch[1]) {
        const secs = parseInt(secondsMatch[1], 10);
        if (secs > 0) setCooldown(secs);
      }
    } finally {
      setResending(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    const trimmedOtp = otp.trim();

    if (!trimmedEmail) {
      setError("Please provide your registered email address.");
      setIsEditingEmail(true);
      return;
    }

    if (!trimmedOtp || trimmedOtp.length !== 6) {
      setError("Please enter a valid 6-digit OTP.");
      return;
    }

    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const result = await apiFetch("/auth/verify-otp", {
        method: "POST",
        body: JSON.stringify({ email: trimmedEmail, otp: trimmedOtp }),
      });

      // Clear pending storage keys once successfully verified
      try {
        sessionStorage.removeItem(STORAGE_EMAIL_KEY);
        sessionStorage.removeItem(STORAGE_EXPERT_KEY);
      } catch {
        // Ignore storage errors
      }

      const successMsg =
        isExpert || result.role === "EXPERT"
          ? "Email verified successfully! Note: Your expert profile is now pending admin approval before access is granted."
          : result.message || "OTP verified successfully. You can now log in!";

      setSuccess(successMsg);

      const targetRoute = isExpert || result.role === "EXPERT" ? "/login?role=expert" : "/login";
      setTimeout(() => navigate(targetRoute), 1500);
    } catch (err) {
      setError(err.message || "OTP verification failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface px-6 py-16">
      <div className="w-full max-w-md rounded-2xl border border-line bg-card p-8 shadow-card">
        <div className="flex items-center justify-between">
          <Link to="/signup" className="text-sm font-medium text-emerald hover:underline">
            ← Back to signup
          </Link>
          <Link to="/login" className="text-xs font-medium text-muted hover:text-emerald">
            Go to login
          </Link>
        </div>

        <h1 className="mt-6 font-display text-3xl font-bold text-ink">Verify your email</h1>
        
        {email && !isEditingEmail ? (
          <p className="mt-2 text-sm text-muted">
            Enter the 6-digit OTP sent to{" "}
            <span className="font-semibold text-ink">{email}</span>.{" "}
            <button
              type="button"
              onClick={() => setIsEditingEmail(true)}
              className="text-xs font-medium text-emerald hover:underline ml-1"
            >
              (Change)
            </button>
          </p>
        ) : (
          <p className="mt-2 text-sm text-muted">
            Enter your registered email address and the 6-digit OTP sent to your inbox.
          </p>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {(!email || isEditingEmail) && (
            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="verify-email" className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Registered Email Address
                </label>
                {initialEmail && (
                  <button
                    type="button"
                    onClick={() => {
                      setEmail(initialEmail);
                      setIsEditingEmail(false);
                    }}
                    className="text-xs text-muted hover:text-emerald"
                  >
                    Cancel
                  </button>
                )}
              </div>
              <input
                id="verify-email"
                type="email"
                value={email}
                onChange={handleEmailChange}
                required
                placeholder="name@example.com"
                className="mt-2 w-full rounded-xl border border-line px-4 py-3 text-sm focus:border-emerald focus:outline-none"
              />
            </div>
          )}

          <div>
            <label htmlFor="verify-otp" className="text-xs font-semibold uppercase tracking-wide text-muted">
              6-Digit OTP
            </label>
            <input
              id="verify-otp"
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              required
              placeholder="123456"
              className="mt-2 w-full rounded-xl border border-line px-4 py-3 text-center text-lg tracking-widest font-mono focus:border-emerald focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-lg bg-red-50 p-3 text-sm text-red-600 border border-red-200">
              {error}
            </div>
          )}
          {success && (
            <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700 border border-emerald-200">
              {success}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !otp || !email}
            className="w-full rounded-full bg-emerald px-5 py-3 text-sm font-semibold text-white transition hover:bg-emerald-light disabled:opacity-60"
          >
            {loading ? "Verifying..." : "Verify OTP"}
          </button>
        </form>

        <div className="mt-6 text-center text-xs text-muted">
          <span>Didn&apos;t receive the code? </span>
          {cooldown > 0 ? (
            <span className="font-medium text-muted">
              Resend in {cooldown}s
            </span>
          ) : (
            <button
              type="button"
              onClick={handleResendOtp}
              disabled={resending || !email.trim()}
              className="font-semibold text-emerald hover:underline disabled:opacity-50"
            >
              {resending ? "Sending..." : "Resend OTP"}
            </button>
          )}
        </div>

        <div className="mt-6 border-t border-line pt-4 text-center text-xs text-muted">
          <span>Need help or wrong account? </span>
          <Link to="/signup" className="font-medium text-emerald hover:underline">
            Register again
          </Link>
        </div>
      </div>
    </div>
  );
}
