import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  HiOutlineUsers,
  HiOutlineBriefcase,
  HiOutlineCreditCard,
  HiOutlineExclamationTriangle,
  HiOutlineCheckCircle,
  HiOutlineClock,
  HiOutlineTag,
  HiOutlineArrowRight,
} from "react-icons/hi2";
import DashboardPageHeader from "../../components/DashboardPageHeader";
import StatCard from "../../components/StatCard";
import { apiFetch } from "../../lib/api";

export default function AdminOverview() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadStats = async () => {
      try {
        const result = await apiFetch("/admin/stats");
        setStats(result?.stats);
      } catch (err) {
        console.error("Failed to load stats", err);
      } finally {
        setLoading(false);
      }
    };

    loadStats();
  }, []);

  if (loading) {
    return <div className="text-sm text-muted">Loading dashboard...</div>;
  }

  const statItems = [
    {
      label: "Total Registered Users",
      value: stats?.totalUsers || 0,
      icon: HiOutlineUsers,
      color: "bg-blue-50 text-blue-900",
    },
    {
      label: "Registered Experts",
      value: stats?.totalExperts || 0,
      icon: HiOutlineBriefcase,
      color: "bg-emerald-50 text-emerald-900",
    },
    {
      label: "Active Accounts",
      value: stats?.activeAccounts || 0,
      icon: HiOutlineCheckCircle,
      color: "bg-teal-50 text-teal-900",
    },
    {
      label: "Total Revenue",
      value: `₹${(stats?.totalRevenue || 0).toLocaleString()}`,
      icon: HiOutlineCreditCard,
      color: "bg-yellow-50 text-yellow-900",
    },
  ];

  const pendingApps = stats?.pendingApplications ?? stats?.unverifiedExperts ?? 0;
  const openDisputes = stats?.openDisputes || 0;

  return (
    <div>
      <DashboardPageHeader
        title="Administrator Dashboard"
        description="Platform administration, system health, and management tools."
      />

      {/* Stats Grid */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
        {statItems.map((stat, idx) => (
          <StatCard key={idx} {...stat} />
        ))}
      </div>

      {/* Action / Alert Cards */}
      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Link
          to="/admin/experts"
          className="group rounded-xl2 border border-amber-200 bg-amber-50 p-6 transition-shadow hover:shadow-card"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-900">
                <HiOutlineClock className="h-6 w-6" />
              </div>
              <div>
                <h3 className="font-display font-semibold text-amber-950">
                  Pending Expert Applications
                </h3>
                <p className="text-2xl font-bold text-amber-900">{pendingApps}</p>
                <p className="text-xs text-amber-800">Review credentials & approve advisors</p>
              </div>
            </div>
            <HiOutlineArrowRight className="h-5 w-5 text-amber-800 transition-transform group-hover:translate-x-1" />
          </div>
        </Link>

        <Link
          to="/admin/disputes"
          className="group rounded-xl2 border border-red-200 bg-red-50 p-6 transition-shadow hover:shadow-card"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-900">
                <HiOutlineExclamationTriangle className="h-6 w-6" />
              </div>
              <div>
                <h3 className="font-display font-semibold text-red-950">Open Disputes</h3>
                <p className="text-2xl font-bold text-red-900">{openDisputes}</p>
                <p className="text-xs text-red-800">Requires mediator resolution</p>
              </div>
            </div>
            <HiOutlineArrowRight className="h-5 w-5 text-red-800 transition-transform group-hover:translate-x-1" />
          </div>
        </Link>
      </div>

      {/* Quick Navigation Panels */}
      <div className="mt-8">
        <h3 className="font-display text-lg font-semibold text-ink">Management Modules</h3>
        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Link
            to="/admin/users"
            className="flex flex-col items-center gap-2 rounded-xl border border-line bg-card p-4 text-center transition hover:border-emerald"
          >
            <HiOutlineUsers className="h-6 w-6 text-emerald" />
            <span className="text-xs font-semibold text-ink">User Management</span>
          </Link>
          <Link
            to="/admin/experts"
            className="flex flex-col items-center gap-2 rounded-xl border border-line bg-card p-4 text-center transition hover:border-emerald"
          >
            <HiOutlineBriefcase className="h-6 w-6 text-emerald" />
            <span className="text-xs font-semibold text-ink">Expert Verification</span>
          </Link>
          <Link
            to="/admin/categories"
            className="flex flex-col items-center gap-2 rounded-xl border border-line bg-card p-4 text-center transition hover:border-emerald"
          >
            <HiOutlineTag className="h-6 w-6 text-emerald" />
            <span className="text-xs font-semibold text-ink">Service Categories</span>
          </Link>
          <Link
            to="/admin/transactions"
            className="flex flex-col items-center gap-2 rounded-xl border border-line bg-card p-4 text-center transition hover:border-emerald"
          >
            <HiOutlineCreditCard className="h-6 w-6 text-emerald" />
            <span className="text-xs font-semibold text-ink">Financial Records</span>
          </Link>
        </div>
      </div>

      {/* Recent Activity Table */}
      <div className="mt-8 rounded-xl2 border border-line bg-card p-6 shadow-card">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-lg font-semibold text-ink">Recent Bookings & Activity</h3>
          <Link to="/admin/transactions" className="text-xs font-medium text-emerald hover:underline">
            View all transactions →
          </Link>
        </div>
        <div className="mt-6 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line">
                <th className="px-4 py-3 text-left font-medium text-muted">User</th>
                <th className="px-4 py-3 text-left font-medium text-muted">Expert</th>
                <th className="px-4 py-3 text-left font-medium text-muted">Amount</th>
                <th className="px-4 py-3 text-left font-medium text-muted">Status</th>
              </tr>
            </thead>
            <tbody>
              {!stats?.recentBookings || stats.recentBookings.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-muted">
                    No recent booking activity found.
                  </td>
                </tr>
              ) : (
                stats.recentBookings.map((booking) => (
                  <tr key={booking._id} className="border-b border-line/50">
                    <td className="px-4 py-3">
                      <p className="font-medium text-ink">{booking.userId?.name || "Client"}</p>
                      <p className="text-xs text-muted">{booking.userId?.email || "N/A"}</p>
                    </td>
                    <td className="px-4 py-3 text-ink">
                      {booking.expertId?.headline || "Expert Advisor"}
                    </td>
                    <td className="px-4 py-3 font-display font-semibold text-emerald">
                      ₹{(booking.amount || 0).toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${
                          booking.bookingStatus === "CONFIRMED"
                            ? "bg-emerald/10 text-emerald"
                            : booking.bookingStatus === "COMPLETED"
                            ? "bg-blue-50 text-blue-900"
                            : "bg-yellow-50 text-yellow-900"
                        }`}
                      >
                        {booking.bookingStatus || "PENDING"}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
