import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { FcGoogle } from "react-icons/fc";
import {
  HiOutlineEnvelope,
  HiOutlineLockClosed,
  HiOutlineUser,
  HiOutlineBriefcase,
  HiOutlineShieldCheck,
} from "react-icons/hi2";
import Button from "../components/Button";
import { loginSideImage } from "../assets/images";
import { apiFetch } from "../lib/api";

export default function Login() {
  const [searchParams] = useSearchParams();
  const initialType = searchParams.get("role") === "admin"
    ? "admin"
    : searchParams.get("role") === "expert"
    ? "expert"
    : "user";

  const [loginType, setLoginType] = useState(initialType);
  const [form, setForm] = useState({ email: "", password: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(searchParams.get("error") || "");
  const navigate = useNavigate();

  const handleGoogleLogin = () => {
    const backendBase = (import.meta.env.VITE_API_BASE || "").replace(/\/$/, "");
    window.location.href = `${backendBase}/auth/google`;
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const payload = {
        ...form,
        loginType:
          loginType === "admin"
            ? "ADMIN"
            : loginType === "expert"
            ? "EXPERT"
            : "USER",
      };

      const result = await apiFetch("/auth/login", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      if (result.token) {
        localStorage.setItem("token", result.token);
        localStorage.setItem("userRole", result.role || "USER");
        localStorage.setItem("userId", result.userId);
        localStorage.setItem("userName", result.userName);
        localStorage.setItem("userEmail", result.email);
      }

      if (result.role === "ADMIN") {
        navigate("/admin");
      } else if (result.role === "EXPERT") {
        navigate("/expert-dashboard");
      } else {
        navigate("/dashboard");
      }
    } catch (err) {
      setError(err.message || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-2">
      <div className="relative hidden bg-navy lg:block">
        <img
          src={loginSideImage}
          alt=""
          className="absolute inset-0 h-full w-full object-cover opacity-40"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-navy via-navy/70 to-navy/40" />
        <div className="relative flex h-full flex-col justify-between p-12">
          <Link to="/" className="font-display text-xl font-bold text-white">
            Advisory
          </Link>
          <div className="max-w-md">
            <p className="font-display text-3xl font-bold leading-tight text-white">
              Real Experts. Real Sessions. Real Growth.
            </p>
            <p className="mt-4 text-white/70">
              Connect with verified professionals and get personalized advice
              for the decisions that matter most.
            </p>
          </div>
          <p className="text-xs text-white/40">
            © 2026 Advisory Group. All rights reserved.
          </p>
        </div>
      </div>

      <div className="flex items-center justify-center px-6 py-16">
        <div className="w-full max-w-sm">
          <Link
            to="/"
            className="font-display text-xl font-bold text-ink lg:hidden"
          >
            Advisory
          </Link>
          <h1 className="mt-6 font-display text-3xl font-bold text-ink">
            {loginType === "admin"
              ? "Administrator Login"
              : loginType === "expert"
              ? "Expert Login"
              : "Welcome back"}
          </h1>
          <p className="mt-2 text-sm text-muted">
            {loginType === "admin"
              ? "Enter your administrator credentials to access the management portal."
              : loginType === "expert"
              ? "Log in to manage your advisory practice and sessions."
              : "Log in to manage your bookings and sessions."}
          </p>

          {/* Toggle between Client, Expert, and Administrator Login */}
          <div className="mt-6 grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => {
                setLoginType("user");
                setError("");
              }}
              className={`flex flex-col items-center gap-1.5 rounded-xl2 border p-3 text-center transition-colors ${
                loginType === "user"
                  ? "border-emerald bg-emerald/5 text-emerald"
                  : "border-line text-muted hover:border-emerald/30"
              }`}
            >
              <HiOutlineUser className="h-5 w-5" />
              <span className="text-xs font-semibold text-ink">Client</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setLoginType("expert");
                setError("");
              }}
              className={`flex flex-col items-center gap-1.5 rounded-xl2 border p-3 text-center transition-colors ${
                loginType === "expert"
                  ? "border-emerald bg-emerald/5 text-emerald"
                  : "border-line text-muted hover:border-emerald/30"
              }`}
            >
              <HiOutlineBriefcase className="h-5 w-5" />
              <span className="text-xs font-semibold text-ink">Expert</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setLoginType("admin");
                setError("");
              }}
              className={`flex flex-col items-center gap-1.5 rounded-xl2 border p-3 text-center transition-colors ${
                loginType === "admin"
                  ? "border-emerald bg-emerald/5 text-emerald"
                  : "border-line text-muted hover:border-emerald/30"
              }`}
            >
              <HiOutlineShieldCheck className="h-5 w-5" />
              <span className="text-xs font-semibold text-ink">Admin</span>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-8 space-y-4">
            <div>
              <label className="text-xs font-semibold uppercase tracking-wide text-muted">
                {loginType === "admin"
                  ? "Administrator Email"
                  : loginType === "expert"
                  ? "Expert Email"
                  : "Email"}
              </label>
              <div className="mt-2 flex items-center gap-2 rounded-xl border border-line px-4 py-3 focus-within:border-emerald">
                <HiOutlineEnvelope className="h-5 w-5 text-muted" />
                <input
                  name="email"
                  type="email"
                  required
                  value={form.email}
                  onChange={handleChange}
                  placeholder={
                    loginType === "admin"
                      ? "admin@advisory.com"
                      : loginType === "expert"
                      ? "advisor@example.com"
                      : "you@example.com"
                  }
                  className="w-full bg-transparent text-sm focus:outline-none"
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold uppercase tracking-wide text-muted">
                Password
              </label>
              <div className="mt-2 flex items-center gap-2 rounded-xl border border-line px-4 py-3 focus-within:border-emerald">
                <HiOutlineLockClosed className="h-5 w-5 text-muted" />
                <input
                  name="password"
                  type="password"
                  required
                  value={form.password}
                  onChange={handleChange}
                  placeholder="••••••••"
                  className="w-full bg-transparent text-sm focus:outline-none"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {error}
              </div>
            )}

            <div className="flex items-center justify-between text-sm">
              <label className="flex items-center gap-2 text-muted">
                <input type="checkbox" className="h-4 w-4 accent-emerald" />
                Remember me
              </label>
              <Link
                to="/forgot-password"
                className="font-medium text-emerald hover:underline"
              >
                Forgot password?
              </Link>
            </div>

            <Button
              type="submit"
              variant="accent"
              size="lg"
              className="w-full"
              disabled={loading}
            >
              {loading
                ? "Verifying..."
                : loginType === "admin"
                ? "Login as Administrator"
                : loginType === "expert"
                ? "Login as Expert"
                : "Login"}
            </Button>
          </form>

          {loginType !== "admin" && (
            <>
              <div className="my-6 flex items-center gap-3">
                <div className="h-px flex-1 bg-line" />
                <span className="text-xs text-muted">or</span>
                <div className="h-px flex-1 bg-line" />
              </div>

              <button
                type="button"
                onClick={handleGoogleLogin}
                className="flex w-full items-center justify-center gap-3 rounded-full border border-line py-3 text-sm font-semibold text-ink hover:bg-ink/5 transition-colors cursor-pointer"
              >
                <FcGoogle className="h-5 w-5" />
                Continue with Google
              </button>
            </>
          )}

          <p className="mt-8 text-center text-sm text-muted">
            {loginType === "admin" ? (
              <span className="text-xs text-muted">
                Protected system area. Authorized personnel only.
              </span>
            ) : loginType === "expert" ? (
              <>
                Want to join Advisory as an expert?{" "}
                <Link
                  to="/become-an-expert"
                  className="font-semibold text-emerald hover:underline"
                >
                  Become an Expert
                </Link>
              </>
            ) : (
              <>
                Don't have an account?{" "}
                <Link
                  to="/signup"
                  className="font-semibold text-emerald hover:underline"
                >
                  Create Account
                </Link>
              </>
            )}
          </p>
        </div>
      </div>
    </div>
  );
}
