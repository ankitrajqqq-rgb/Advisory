import { useEffect, useState } from "react";
import {
  HiOutlineCheckCircle,
  HiOutlineXMark,
  HiOutlineExclamationTriangle,
  HiOutlineUser,
  HiOutlineShieldCheck,
  HiOutlineBriefcase,
  HiOutlineMagnifyingGlass,
} from "react-icons/hi2";
import DashboardPageHeader from "../../components/DashboardPageHeader";
import Button from "../../components/Button";
import { apiFetch } from "../../lib/api";

export default function AdminUsers() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(null);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [selectedUser, setSelectedUser] = useState(null);
  const [roleModalUser, setRoleModalUser] = useState(null);
  const [newRole, setNewRole] = useState("USER");

  const loadUsers = async () => {
    try {
      const result = await apiFetch("/admin/users");
      setUsers(result?.data || []);
    } catch (err) {
      console.error("Failed to load users", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const handleDeactivate = async (userId) => {
    setProcessing(userId);
    try {
      await apiFetch(`/admin/users/${userId}/deactivate`, {
        method: "PATCH",
      });
      setUsers((prev) =>
        prev.map((u) => (u._id === userId ? { ...u, isActive: false, status: "INACTIVE" } : u))
      );
    } catch (err) {
      alert(err.message || "Failed to deactivate user");
    } finally {
      setProcessing(null);
    }
  };

  const handleSuspend = async (userId) => {
    if (!confirm("Are you sure you want to suspend this user account?")) return;
    setProcessing(userId);
    try {
      await apiFetch(`/admin/users/${userId}/suspend`, {
        method: "PATCH",
      });
      setUsers((prev) =>
        prev.map((u) => (u._id === userId ? { ...u, isActive: false, status: "SUSPENDED" } : u))
      );
    } catch (err) {
      alert(err.message || "Failed to suspend user");
    } finally {
      setProcessing(null);
    }
  };

  const handleActivate = async (userId) => {
    setProcessing(userId);
    try {
      await apiFetch(`/admin/users/${userId}/activate`, {
        method: "PATCH",
      });
      setUsers((prev) =>
        prev.map((u) => (u._id === userId ? { ...u, isActive: true, status: "ACTIVE" } : u))
      );
    } catch (err) {
      alert(err.message || "Failed to activate user");
    } finally {
      setProcessing(null);
    }
  };

  const handleUpdateRole = async () => {
    if (!roleModalUser) return;
    setProcessing(roleModalUser._id);
    try {
      const res = await apiFetch(`/admin/users/${roleModalUser._id}/role`, {
        method: "PATCH",
        body: JSON.stringify({ role: newRole }),
      });
      setUsers((prev) =>
        prev.map((u) => (u._id === roleModalUser._id ? { ...u, role: newRole } : u))
      );
      setRoleModalUser(null);
      alert(res.message || "Role updated successfully");
    } catch (err) {
      alert(err.message || "Failed to update role");
    } finally {
      setProcessing(null);
    }
  };

  const filteredUsers = users.filter((u) => {
    const matchesSearch =
      (u.name || "").toLowerCase().includes(search.toLowerCase()) ||
      (u.email || "").toLowerCase().includes(search.toLowerCase());
    const matchesRole = roleFilter === "ALL" || u.role === roleFilter;
    return matchesSearch && matchesRole;
  });

  return (
    <div>
      <DashboardPageHeader
        title="User Management"
        description="View registered accounts, manage account statuses, and configure roles."
      />

      {/* Filter and Search Bar */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <HiOutlineMagnifyingGlass className="absolute left-3.5 top-3 h-5 w-5 text-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or email..."
            className="w-full rounded-xl border border-line bg-card py-2.5 pl-10 pr-4 text-sm focus:border-emerald focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2">
          {["ALL", "USER", "EXPERT", "ADMIN"].map((r) => (
            <button
              key={r}
              onClick={() => setRoleFilter(r)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                roleFilter === r
                  ? "bg-navy text-white"
                  : "border border-line bg-card text-muted hover:border-emerald"
              }`}
            >
              {r === "ALL" ? "All Users" : r}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="text-sm text-muted">Loading users...</div>
      ) : (
        <div className="rounded-xl2 border border-line bg-card shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line bg-surface">
                  <th className="px-6 py-4 text-left font-medium text-muted">Name & Email</th>
                  <th className="px-6 py-4 text-left font-medium text-muted">Role</th>
                  <th className="px-6 py-4 text-left font-medium text-muted">Account Status</th>
                  <th className="px-6 py-4 text-left font-medium text-muted">Email Verified</th>
                  <th className="px-6 py-4 text-left font-medium text-muted">Joined Date</th>
                  <th className="px-6 py-4 text-left font-medium text-muted">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-8 text-center text-muted">
                      No users match the criteria.
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((user) => {
                    const isSuspended = user.status === "SUSPENDED" || (!user.isActive && user.status !== "INACTIVE");
                    const isActive = user.isActive && user.status !== "SUSPENDED";

                    return (
                      <tr key={user._id} className="border-b border-line/50 hover:bg-surface/50">
                        <td className="px-6 py-4">
                          <button
                            onClick={() => setSelectedUser(user)}
                            className="text-left font-medium text-ink hover:text-emerald hover:underline"
                          >
                            {user.name}
                          </button>
                          <p className="text-xs text-muted">{user.email}</p>
                        </td>
                        <td className="px-6 py-4">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              user.role === "ADMIN"
                                ? "bg-purple-50 text-purple-900 border border-purple-200"
                                : user.role === "EXPERT"
                                ? "bg-emerald/10 text-emerald border border-emerald/20"
                                : "bg-blue-50 text-blue-900 border border-blue-200"
                            }`}
                          >
                            {user.role === "ADMIN" ? (
                              <HiOutlineShieldCheck className="h-3.5 w-3.5" />
                            ) : user.role === "EXPERT" ? (
                              <HiOutlineBriefcase className="h-3.5 w-3.5" />
                            ) : (
                              <HiOutlineUser className="h-3.5 w-3.5" />
                            )}
                            {user.role}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-1.5">
                            {isSuspended ? (
                              <>
                                <HiOutlineExclamationTriangle className="h-4 w-4 text-red-500" />
                                <span className="text-xs font-semibold text-red-600">Suspended</span>
                              </>
                            ) : isActive ? (
                              <>
                                <HiOutlineCheckCircle className="h-4 w-4 text-emerald" />
                                <span className="text-xs font-semibold text-emerald">Active</span>
                              </>
                            ) : (
                              <>
                                <HiOutlineXMark className="h-4 w-4 text-muted" />
                                <span className="text-xs font-semibold text-muted">Inactive</span>
                              </>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          {user.isEmailVerified || user.isVerified ? (
                            <span className="text-xs font-medium text-emerald">Verified</span>
                          ) : (
                            <span className="text-xs font-medium text-amber-600">Unverified</span>
                          )}
                        </td>
                        <td className="px-6 py-4 text-xs text-muted">
                          {new Date(user.createdAt).toLocaleDateString()}
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-2">
                            {isActive ? (
                              <>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleSuspend(user._id)}
                                  disabled={processing === user._id}
                                  className="border-red-200 text-red-600 hover:bg-red-50 text-xs py-1 px-2.5"
                                >
                                  Suspend
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleDeactivate(user._id)}
                                  disabled={processing === user._id}
                                  className="border-line text-muted hover:bg-ink/5 text-xs py-1 px-2.5"
                                >
                                  Deactivate
                                </Button>
                              </>
                            ) : (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleActivate(user._id)}
                                disabled={processing === user._id}
                                className="border-emerald/30 text-emerald hover:bg-emerald/5 text-xs py-1 px-2.5"
                              >
                                Activate
                              </Button>
                            )}
                            <button
                              onClick={() => {
                                setRoleModalUser(user);
                                setNewRole(user.role);
                              }}
                              className="text-xs font-medium text-navy hover:text-emerald underline"
                            >
                              Role
                            </button>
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

      {/* User Details Modal */}
      {selectedUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/40 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-line bg-card p-6 shadow-cardHover">
            <div className="flex items-start justify-between border-b border-line pb-4">
              <div>
                <h3 className="font-display text-xl font-bold text-ink">{selectedUser.name}</h3>
                <p className="text-sm text-muted">{selectedUser.email}</p>
              </div>
              <button
                onClick={() => setSelectedUser(null)}
                className="rounded-full p-1 text-muted hover:bg-ink/5"
              >
                <HiOutlineXMark className="h-6 w-6" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between py-1 border-b border-line/40">
                <span className="text-muted">Account ID:</span>
                <span className="font-mono text-xs text-ink">{selectedUser._id}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-line/40">
                <span className="text-muted">System Role:</span>
                <span className="font-semibold text-ink">{selectedUser.role}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-line/40">
                <span className="text-muted">Status:</span>
                <span className="font-semibold text-ink">{selectedUser.status || (selectedUser.isActive ? "ACTIVE" : "INACTIVE")}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-line/40">
                <span className="text-muted">Phone:</span>
                <span className="text-ink">{selectedUser.phone || "Not provided"}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-line/40">
                <span className="text-muted">Email Verified:</span>
                <span className="text-ink">{selectedUser.isEmailVerified ? "Yes" : "No"}</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-muted">Registered On:</span>
                <span className="text-ink">{new Date(selectedUser.createdAt).toLocaleString()}</span>
              </div>
            </div>

            <div className="mt-6">
              <Button
                variant="outline"
                className="w-full"
                onClick={() => setSelectedUser(null)}
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Role Management Modal */}
      {roleModalUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/40 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-2xl border border-line bg-card p-6 shadow-cardHover">
            <h3 className="font-display text-lg font-bold text-ink">
              Change Role: {roleModalUser.name}
            </h3>
            <p className="mt-1 text-xs text-muted">
              Select a new role for this account. Expert accounts will require profile verification.
            </p>

            <div className="mt-4 space-y-2">
              {["USER", "EXPERT", "ADMIN"].map((r) => (
                <label
                  key={r}
                  className={`flex cursor-pointer items-center justify-between rounded-xl border p-3 text-sm transition-colors ${
                    newRole === r ? "border-emerald bg-emerald/5 font-semibold text-ink" : "border-line text-muted"
                  }`}
                >
                  <span>{r === "USER" ? "Standard Client (USER)" : r === "EXPERT" ? "Advisor (EXPERT)" : "Administrator (ADMIN)"}</span>
                  <input
                    type="radio"
                    name="role"
                    value={r}
                    checked={newRole === r}
                    onChange={() => setNewRole(r)}
                    className="accent-emerald"
                  />
                </label>
              ))}
            </div>

            <div className="mt-6 flex items-center justify-end gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setRoleModalUser(null)}
              >
                Cancel
              </Button>
              <Button
                variant="accent"
                size="sm"
                onClick={handleUpdateRole}
                disabled={processing === roleModalUser._id}
              >
                {processing === roleModalUser._id ? "Saving..." : "Save Role"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
