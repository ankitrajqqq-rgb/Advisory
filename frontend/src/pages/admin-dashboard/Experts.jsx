import { useEffect, useState } from "react";
import {
  HiOutlineCheckCircle,
  HiOutlineXMark,
  HiOutlineClock,
  HiOutlineEye,
  HiOutlineMagnifyingGlass,
} from "react-icons/hi2";
import DashboardPageHeader from "../../components/DashboardPageHeader";
import Button from "../../components/Button";
import { apiFetch } from "../../lib/api";

export default function AdminExperts() {
  const [experts, setExperts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(null);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [selectedExpert, setSelectedExpert] = useState(null);

  const loadExperts = async () => {
    try {
      const result = await apiFetch("/admin/experts");
      setExperts(result?.data || []);
    } catch (err) {
      console.error("Failed to load experts", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadExperts();
  }, []);

  const handleVerify = async (expertId) => {
    setProcessing(expertId);
    try {
      await apiFetch(`/admin/experts/${expertId}/verify`, {
        method: "PATCH",
      });

      setExperts((prev) =>
        prev.map((e) =>
          e._id === expertId
            ? { ...e, isVerified: true, verificationStatus: "VERIFIED" }
            : e
        )
      );
      if (selectedExpert?._id === expertId) {
        setSelectedExpert((prev) => ({
          ...prev,
          isVerified: true,
          verificationStatus: "VERIFIED",
        }));
      }
    } catch (err) {
      alert(err.message || "Failed to verify expert");
    } finally {
      setProcessing(null);
    }
  };

  const handleReject = async (expertId) => {
    setProcessing(expertId);
    try {
      await apiFetch(`/admin/experts/${expertId}/reject`, {
        method: "PATCH",
      });

      setExperts((prev) =>
        prev.map((e) =>
          e._id === expertId
            ? { ...e, isVerified: false, verificationStatus: "REJECTED" }
            : e
        )
      );
      if (selectedExpert?._id === expertId) {
        setSelectedExpert((prev) => ({
          ...prev,
          isVerified: false,
          verificationStatus: "REJECTED",
        }));
      }
    } catch (err) {
      alert(err.message || "Failed to reject expert");
    } finally {
      setProcessing(null);
    }
  };

  const handleRevoke = async (expertId) => {
    if (!confirm("Are you sure you want to revoke this expert's verified access?")) return;
    setProcessing(expertId);
    try {
      await apiFetch(`/admin/experts/${expertId}/revoke`, {
        method: "PATCH",
      });

      setExperts((prev) =>
        prev.map((e) =>
          e._id === expertId
            ? { ...e, isVerified: false, verificationStatus: "REJECTED" }
            : e
        )
      );
      if (selectedExpert?._id === expertId) {
        setSelectedExpert((prev) => ({
          ...prev,
          isVerified: false,
          verificationStatus: "REJECTED",
        }));
      }
    } catch (err) {
      alert(err.message || "Failed to revoke expert access");
    } finally {
      setProcessing(null);
    }
  };

  const pendingCount = experts.filter(
    (e) => !e.isVerified || e.verificationStatus === "PENDING"
  ).length;

  const filteredExperts = experts.filter((e) => {
    const nameMatch = (e.userId?.name || "").toLowerCase().includes(search.toLowerCase());
    const emailMatch = (e.userId?.email || "").toLowerCase().includes(search.toLowerCase());
    const headlineMatch = (e.headline || "").toLowerCase().includes(search.toLowerCase());
    const matchesSearch = nameMatch || emailMatch || headlineMatch;

    if (!matchesSearch) return false;

    if (statusFilter === "PENDING") {
      return !e.isVerified || e.verificationStatus === "PENDING";
    }
    if (statusFilter === "VERIFIED") {
      return e.isVerified && e.verificationStatus === "VERIFIED";
    }
    if (statusFilter === "REJECTED") {
      return e.verificationStatus === "REJECTED";
    }
    return true;
  });

  return (
    <div>
      <DashboardPageHeader
        title="Expert Management"
        description={`Review applications, verify advisor credentials, and manage platform permissions. (${pendingCount} pending review)`}
      />

      {/* Filter and Search Bar */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <HiOutlineMagnifyingGlass className="absolute left-3.5 top-3 h-5 w-5 text-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, email, or headline..."
            className="w-full rounded-xl border border-line bg-card py-2.5 pl-10 pr-4 text-sm focus:border-emerald focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: "ALL", label: "All Experts" },
            { id: "PENDING", label: `Pending (${pendingCount})` },
            { id: "VERIFIED", label: "Verified" },
            { id: "REJECTED", label: "Rejected" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                statusFilter === tab.id
                  ? "bg-navy text-white"
                  : "border border-line bg-card text-muted hover:border-emerald"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="text-sm text-muted">Loading experts...</div>
      ) : (
        <div className="rounded-xl2 border border-line bg-card shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line bg-surface">
                  <th className="px-6 py-4 text-left font-medium text-muted">Advisor Name</th>
                  <th className="px-6 py-4 text-left font-medium text-muted">Headline & Exp</th>
                  <th className="px-6 py-4 text-left font-medium text-muted">Status</th>
                  <th className="px-6 py-4 text-left font-medium text-muted">Submitted</th>
                  <th className="px-6 py-4 text-left font-medium text-muted">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredExperts.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-8 text-center text-muted">
                      No expert profiles found matching the current filter.
                    </td>
                  </tr>
                ) : (
                  filteredExperts.map((expert) => {
                    const isVerified = expert.isVerified && expert.verificationStatus === "VERIFIED";

                    return (
                      <tr key={expert._id} className="border-b border-line/50 hover:bg-surface/50">
                        <td className="px-6 py-4">
                          <button
                            onClick={() => setSelectedExpert(expert)}
                            className="text-left font-semibold text-ink hover:text-emerald hover:underline"
                          >
                            {expert.userId?.name || "Advisor"}
                          </button>
                          <p className="text-xs text-muted">{expert.userId?.email}</p>
                        </td>
                        <td className="px-6 py-4 text-ink">
                          <p className="line-clamp-1 font-medium">{expert.headline || "N/A"}</p>
                          <p className="text-xs text-muted">
                            {expert.experienceYears ? `${expert.experienceYears} yrs experience` : "Experience not listed"}
                            {expert.qualification ? ` • ${expert.qualification}` : ""}
                          </p>
                        </td>
                        <td className="px-6 py-4">
                          {isVerified ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-emerald/30 bg-emerald/10 px-2.5 py-0.5 text-xs font-semibold text-emerald">
                              <HiOutlineCheckCircle className="h-3.5 w-3.5" />
                              Verified
                            </span>
                          ) : expert.verificationStatus === "REJECTED" ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700">
                              <HiOutlineXMark className="h-3.5 w-3.5" />
                              Rejected
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                              <HiOutlineClock className="h-3.5 w-3.5" />
                              Pending Approval
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-4 text-xs text-muted">
                          {new Date(expert.createdAt).toLocaleDateString()}
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => setSelectedExpert(expert)}
                              className="inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-1 text-xs font-medium text-ink hover:border-emerald"
                            >
                              <HiOutlineEye className="h-3.5 w-3.5 text-muted" />
                              Profile
                            </button>

                            {isVerified ? (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleRevoke(expert._id)}
                                disabled={processing === expert._id}
                                className="border-red-200 text-xs py-1 px-2.5 text-red-600 hover:bg-red-50"
                              >
                                Revoke
                              </Button>
                            ) : (
                              <>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleVerify(expert._id)}
                                  disabled={processing === expert._id}
                                  className="border-emerald/30 text-xs py-1 px-2.5 text-emerald hover:bg-emerald/5"
                                >
                                  {processing === expert._id ? "..." : "Approve"}
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleReject(expert._id)}
                                  disabled={processing === expert._id}
                                  className="border-line text-xs py-1 px-2.5 text-muted hover:bg-ink/5"
                                >
                                  Reject
                                </Button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Expert Profile Review Modal */}
      {selectedExpert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/40 backdrop-blur-sm p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-line bg-card p-7 shadow-cardHover max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between border-b border-line pb-4">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Advisor Profile Review
                </span>
                <h3 className="mt-1 font-display text-2xl font-bold text-ink">
                  {selectedExpert.userId?.name || "Advisor Profile"}
                </h3>
                <p className="text-sm text-muted">{selectedExpert.userId?.email}</p>
              </div>
              <button
                onClick={() => setSelectedExpert(null)}
                className="rounded-full p-1 text-muted hover:bg-ink/5"
              >
                <HiOutlineXMark className="h-6 w-6" />
              </button>
            </div>

            <div className="mt-5 space-y-4">
              <div>
                <label className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Professional Headline
                </label>
                <p className="mt-1 font-medium text-ink">{selectedExpert.headline}</p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold uppercase tracking-wide text-muted">
                    Qualification
                  </label>
                  <p className="mt-1 text-sm text-ink">{selectedExpert.qualification || "N/A"}</p>
                </div>
                <div>
                  <label className="text-xs font-semibold uppercase tracking-wide text-muted">
                    Experience
                  </label>
                  <p className="mt-1 text-sm text-ink">{selectedExpert.experienceYears || 0} Years</p>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Languages Spoken
                </label>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {(selectedExpert.languages || []).map((lang, idx) => (
                    <span
                      key={idx}
                      className="rounded-md border border-line bg-surface px-2 py-0.5 text-xs text-ink"
                    >
                      {lang}
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Expertise Areas
                </label>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {(selectedExpert.expertise || []).map((exp, idx) => (
                    <span
                      key={idx}
                      className="rounded-md border border-emerald/20 bg-emerald/10 px-2 py-0.5 text-xs text-emerald"
                    >
                      {exp}
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Bio / Background Statement
                </label>
                <p className="mt-1 rounded-xl border border-line/60 bg-surface/50 p-4 text-sm leading-relaxed text-ink">
                  {selectedExpert.bio}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4 rounded-xl border border-line bg-card p-3 text-xs">
                <div>
                  <span className="text-muted">Verification Status: </span>
                  <span className="font-semibold text-ink">{selectedExpert.verificationStatus}</span>
                </div>
                <div>
                  <span className="text-muted">Access Granted: </span>
                  <span className="font-semibold text-ink">{selectedExpert.isVerified ? "Yes" : "No"}</span>
                </div>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-between border-t border-line pt-4">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSelectedExpert(null)}
              >
                Close
              </Button>

              <div className="flex items-center gap-2">
                {selectedExpert.isVerified ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleRevoke(selectedExpert._id)}
                    disabled={processing === selectedExpert._id}
                    className="border-red-200 text-red-600 hover:bg-red-50"
                  >
                    Revoke Access
                  </Button>
                ) : (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleReject(selectedExpert._id)}
                      disabled={processing === selectedExpert._id}
                      className="border-line text-muted hover:bg-ink/5"
                    >
                      Reject Application
                    </Button>
                    <Button
                      variant="accent"
                      size="sm"
                      onClick={() => handleVerify(selectedExpert._id)}
                      disabled={processing === selectedExpert._id}
                    >
                      Approve & Verify Expert
                    </Button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
