import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  HiOutlineUserGroup,
  HiOutlineCalendarDays,
  HiOutlineBanknotes,
  HiOutlineIdentification,
  HiOutlineVideoCamera,
  HiOutlineArrowTrendingUp,
  HiOutlineClock,
  HiOutlineEnvelope,
  HiOutlineLockClosed,
  HiOutlineUser,
  HiOutlinePhone,
} from "react-icons/hi2";
import Button from "../components/Button";
import SectionHeading from "../components/SectionHeading";
import { becomeExpertHero } from "../assets/images";
import { apiFetch } from "../lib/api";

const benefits = [
  { title: "Reach New Clients", icon: HiOutlineUserGroup },
  { title: "Set Your Own Availability", icon: HiOutlineCalendarDays },
  { title: "Set Your Session Pricing", icon: HiOutlineBanknotes },
  { title: "Build Your Professional Profile", icon: HiOutlineIdentification },
  { title: "Conduct Online Sessions", icon: HiOutlineVideoCamera },
  { title: "Track Earnings", icon: HiOutlineArrowTrendingUp },
];

const steps = [
  "Apply with Credentials",
  "Email Verification",
  "Admin Review & Verification",
  "Publish Profile",
  "Start Advising Clients",
];

export default function BecomeExpert() {
  const navigate = useNavigate();
  const token = localStorage.getItem("token");
  const isAuthenticated = Boolean(token);
  const userEmail = localStorage.getItem("userEmail");
  const userName = localStorage.getItem("userName");

  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    phone: "",
    headline: "",
    qualification: "",
    experienceYears: "",
    languages: "English",
    expertise: "Career Coaching",
    bio: "",
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleScrollToForm = () => {
    const el = document.getElementById("expert-registration");
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      if (isAuthenticated) {
        // Authenticated user completing expert profile
        const payload = {
          headline: form.headline,
          bio: form.bio,
          expertise: form.expertise
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean),
          qualification: form.qualification,
          experienceYears: Number(form.experienceYears),
          languages: form.languages
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean),
        };

        const result = await apiFetch("/experts/profile", {
          method: "POST",
          body: JSON.stringify(payload),
        });

        setSuccess(
          result.message ||
            "Expert application submitted successfully. Your profile is pending administrator review."
        );
      } else {
        // New expert user registering account and profile
        const payload = {
          name: form.name,
          email: form.email,
          password: form.password,
          phone: form.phone,
          headline: form.headline,
          qualification: form.qualification,
          experienceYears: Number(form.experienceYears),
          languages: form.languages
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean),
          expertise: form.expertise
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean),
          bio: form.bio,
        };

        const result = await apiFetch("/auth/expert-register", {
          method: "POST",
          body: JSON.stringify(payload),
        });

        setSuccess(
          result.message ||
            "Expert registration submitted successfully! Redirecting to email verification..."
        );

        setTimeout(() => {
          try {
            sessionStorage.setItem("advisory_pending_email", form.email.trim());
            sessionStorage.setItem("advisory_pending_is_expert", "true");
          } catch {
            // Ignore storage exceptions
          }
          navigate("/verify-otp", {
            state: { email: form.email.trim(), isExpert: true },
          });
        }, 1500);
      }
    } catch (err) {
      setError(err.message || "Unable to submit expert registration.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-navy py-28">
        <img
          src={becomeExpertHero}
          alt=""
          className="absolute inset-0 h-full w-full object-cover opacity-25"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-navy/70 to-navy" />
        <div className="relative mx-auto max-w-3xl px-6 text-center lg:px-8">
          <h1 className="font-display text-4xl font-semibold leading-tight tracking-tight text-white sm:text-5xl">
            Turn Your Expertise Into Impact.
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-white/70">
            Help people make better decisions while building your professional presence.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <Button
              onClick={handleScrollToForm}
              variant="accent"
              size="lg"
            >
              Apply as an Expert
            </Button>
            <Button
              to="/login?role=expert"
              variant="outlineLight"
              size="lg"
            >
              Login as Expert
            </Button>
          </div>
        </div>
      </section>

      {/* Benefits Section */}
      <section className="py-20">
        <div className="mx-auto max-w-7xl px-6 lg:px-8">
          <SectionHeading
            eyebrow="Why Join"
            title="Benefits of advising on Advisory"
            align="center"
            className="mx-auto text-center"
          />
          <div className="mt-14 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {benefits.map((b) => (
              <div
                key={b.title}
                className="flex items-center gap-4 rounded-xl2 border border-line bg-card p-6 shadow-card"
              >
                <div className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-emerald/10 text-emerald">
                  <b.icon className="h-5 w-5" />
                </div>
                <p className="font-medium text-ink">{b.title}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How Becoming an Expert Works */}
      <section className="bg-card py-20">
        <div className="mx-auto max-w-5xl px-6 lg:px-8">
          <SectionHeading
            eyebrow="Getting Started"
            title="How becoming an expert works"
            align="center"
            className="mx-auto text-center"
          />
          <div className="mt-14 grid grid-cols-1 gap-6 sm:grid-cols-5">
            {steps.map((step, i) => (
              <div key={step} className="text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-navy font-display text-lg font-bold text-white">
                  {i + 1}
                </div>
                <p className="mt-4 text-sm font-medium text-ink">{step}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Registration Form Section */}
      <section className="py-20" id="expert-registration">
        <div className="mx-auto max-w-4xl rounded-xl2 border border-line bg-card p-8 shadow-card">
          <div className="flex items-start justify-between">
            <div>
              <h2 className="font-display text-3xl font-bold text-ink">
                Expert Registration & Profile
              </h2>
              <p className="mt-2 text-sm text-muted">
                {isAuthenticated
                  ? `Applying with your account: ${userName || userEmail}. Complete your expert credentials below.`
                  : "Submit your account and professional credentials. All profiles are reviewed and verified before approval."}
              </p>
            </div>
            <span className="hidden items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 sm:inline-flex">
              <HiOutlineClock className="h-4 w-4" />
              Pending Admin Review
            </span>
          </div>

          <form onSubmit={handleSubmit} className="mt-8 space-y-6">
            {/* Account Information (for unauthenticated visitors) */}
            {!isAuthenticated && (
              <div>
                <h3 className="border-b border-line pb-2 text-sm font-semibold uppercase tracking-wider text-muted">
                  1. Account Information
                </h3>
                <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-2">
                  <FieldWithIcon
                    icon={HiOutlineUser}
                    label="Full Name"
                    name="name"
                    value={form.name}
                    onChange={handleChange}
                    placeholder="Dr. Samantha Rao"
                  />
                  <FieldWithIcon
                    icon={HiOutlineEnvelope}
                    label="Work Email"
                    name="email"
                    type="email"
                    value={form.email}
                    onChange={handleChange}
                    placeholder="samantha@domain.com"
                  />
                  <FieldWithIcon
                    icon={HiOutlineLockClosed}
                    label="Password"
                    name="password"
                    type="password"
                    value={form.password}
                    onChange={handleChange}
                    placeholder="••••••••"
                  />
                  <FieldWithIcon
                    icon={HiOutlinePhone}
                    label="Phone Number"
                    name="phone"
                    value={form.phone}
                    onChange={handleChange}
                    placeholder="+91 98765 43210"
                    required={false}
                  />
                </div>
              </div>
            )}

            {/* Professional Credentials */}
            <div>
              <h3 className="border-b border-line pb-2 text-sm font-semibold uppercase tracking-wider text-muted">
                {isAuthenticated ? "Expert Credentials" : "2. Professional Credentials"}
              </h3>
              <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-2">
                <Field
                  label="Professional Headline"
                  name="headline"
                  value={form.headline}
                  onChange={handleChange}
                  placeholder="Senior Career Coach & Leadership Advisor"
                />
                <Field
                  label="Primary Qualification"
                  name="qualification"
                  value={form.qualification}
                  onChange={handleChange}
                  placeholder="MBA, CFA, CFP, LLB, etc."
                />
                <Field
                  label="Years of Experience"
                  name="experienceYears"
                  type="number"
                  value={form.experienceYears}
                  onChange={handleChange}
                  placeholder="8"
                />
                <Field
                  label="Languages Spoken"
                  name="languages"
                  value={form.languages}
                  onChange={handleChange}
                  placeholder="English, Hindi"
                />
              </div>

              <div className="mt-5">
                <Field
                  label="Expertise Tags (comma-separated)"
                  name="expertise"
                  value={form.expertise}
                  onChange={handleChange}
                  placeholder="Career Coaching, Executive Leadership, Interview Prep"
                />
              </div>

              <div className="mt-5">
                <label className="text-xs font-semibold uppercase tracking-wide text-muted">
                  About You & Advisory Background
                </label>
                <textarea
                  name="bio"
                  rows={5}
                  required
                  value={form.bio}
                  onChange={handleChange}
                  placeholder="Describe your background, areas of mentorship or advisory experience, and how you assist your clients."
                  className="mt-2 w-full rounded-xl border border-line px-4 py-3 text-sm focus:border-emerald focus:outline-none"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                {error}
              </div>
            )}

            {success && (
              <div className="rounded-xl border border-emerald-200 bg-emerald/10 p-4 text-sm text-emerald-800">
                {success}
              </div>
            )}

            <Button
              type="submit"
              variant="accent"
              size="lg"
              className="w-full"
              disabled={loading}
            >
              {loading
                ? "Submitting Application..."
                : isAuthenticated
                ? "Submit Expert Profile for Review"
                : "Submit Expert Registration"}
            </Button>
          </form>

          <div className="mt-8 flex flex-col items-center justify-between gap-3 border-t border-line pt-6 text-sm text-muted sm:flex-row">
            <p>
              Already an approved expert?{" "}
              <Link
                to="/login?role=expert"
                className="font-semibold text-emerald hover:underline"
              >
                Login as Expert
              </Link>
            </p>
            <p className="text-xs text-muted">
              Note: Expert privileges require administrative approval before activation.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

function Field({ label, name, value, onChange, type = "text", placeholder, required = true }) {
  return (
    <div>
      <label className="text-xs font-semibold uppercase tracking-wide text-muted">
        {label}
      </label>
      <input
        name={name}
        type={type}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        required={required}
        className="mt-2 w-full rounded-xl border border-line px-4 py-3 text-sm focus:border-emerald focus:outline-none"
      />
    </div>
  );
}

function FieldWithIcon({
  icon: Icon,
  label,
  name,
  value,
  onChange,
  type = "text",
  placeholder,
  required = true,
}) {
  return (
    <div>
      <label className="text-xs font-semibold uppercase tracking-wide text-muted">
        {label}
      </label>
      <div className="mt-2 flex items-center gap-2 rounded-xl border border-line px-4 py-3 focus-within:border-emerald">
        <Icon className="h-5 w-5 text-muted" />
        <input
          name={name}
          type={type}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          required={required}
          className="w-full bg-transparent text-sm focus:outline-none"
        />
      </div>
    </div>
  );
}
