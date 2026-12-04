import React, { useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Plus, X, Check, Ban, Clock } from "lucide-react";
import Header from "../components/Header";
import { selectAllUsers, selectUsersStatus, createUser, setUserStatus, updateUserRole, selectUserByEmail } from "../store/slices/usersSlice";
import { useApiAction } from "../hooks/useApiAction";
import { pushToast } from "../store/slices/uiSlice";
import ModalOverlay from "../components/ModalOverlay";
import { useConfirm } from "../components/ConfirmDialog";
import { usePageData } from "../hooks/usePageData";
import { loadUsers } from "../store/loadAppData";
import { roleLabel, withArticle } from "../utils/roles";

// Admins are separate accounts, managed on the Admins page.
const ROLES = ["learner", "trainer"];

const ROLE_PILL = {
  learner: "bg-emerald-50 text-emerald-700 border-emerald-200",
  admin: "bg-rose-50 text-rose-700 border-rose-200",
  trainer: "bg-violet-50 text-violet-700 border-violet-200",
};

const STATUS_PILL = {
  approved: "bg-emerald-50 text-emerald-700 border-emerald-200",
  pending: "bg-amber-50 text-amber-700 border-amber-200",
  denied: "bg-stone-100 text-stone-500 border-stone-200",
};

const FILTERS = [
  { id: "all", label: "All" },
  { id: "learner", label: "Learners" },
  { id: "trainer", label: "Instructors" },
  { id: "pending", label: "Pending approval" },
];

// A readable temporary password the admin can pass on to the new user.
export function generatePassword() {
  const chars = "abcdefghjkmnpqrstuvwxyz23456789";
  return Array.from({ length: 10 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
}

function UserFormModal({ onClose }) {
  const dispatch = useDispatch();
  const [run, saving] = useApiAction();
  const [form, setForm] = useState({ name: "", email: "", password: generatePassword(), department: "", role: "learner" });
  const [error, setError] = useState("");

  const update = (field, value) => setForm((prev) => ({ ...prev, [field]: value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!form.name.trim() || !form.email.trim()) return;
    if (form.password.length < 8) {
      setError("The temporary password must be at least 8 characters.");
      return;
    }
    const exists = dispatch((_, getState) => selectUserByEmail(getState(), form.email.trim()));
    if (exists) {
      setError("An account with this email already exists.");
      return;
    }
    // Admin-created accounts are approved immediately, regardless of role —
    // the approval step only applies to trainers who self-signed-up.
    const created = await run(createUser({ ...form, name: form.name.trim(), email: form.email.trim() }), {
      successMessage: `${form.name} was added as ${withArticle(roleLabel(form.role))}. They can sign in with ${form.email.trim()} and the temporary password.`,
    });
    if (created) onClose();
  };

  return (
    <ModalOverlay>
      <form onSubmit={handleSubmit} className="w-full max-w-md animate-scale-in rounded-2xl bg-white p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-bold text-stone-900">Add a user</h2>
          <button type="button" onClick={onClose} className="text-stone-400 hover:text-stone-600">
            <X size={18} />
          </button>
        </div>

        {error && <p className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</p>}

        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-600">Full name</label>
            <input
              value={form.name}
              onChange={(e) => update("name", e.target.value)}
              required
              placeholder="e.g. Kofi Adu"
              className="w-full rounded-lg border border-stone-200 px-3 py-2 text-sm outline-none focus:border-brand-600"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-600">Email address</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => update("email", e.target.value)}
              required
              placeholder="e.g. kofi.adu@afenet.org"
              className="w-full rounded-lg border border-stone-200 px-3 py-2 text-sm outline-none focus:border-brand-600"
            />
          </div>
          <div>
            <label className="mb-1 flex items-center justify-between text-xs font-semibold text-stone-600">
              Temporary password
              <button type="button" onClick={() => update("password", generatePassword())} className="text-[11px] font-semibold text-brand-700 hover:underline">
                Generate new
              </button>
            </label>
            <input
              value={form.password}
              onChange={(e) => update("password", e.target.value)}
              required
              className="w-full rounded-lg border border-stone-200 px-3 py-2 font-mono text-sm outline-none focus:border-brand-600"
            />
            <p className="mt-1 text-[11px] text-stone-400">Share this with the user so they can sign in.</p>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-600">Department</label>
            <input
              value={form.department}
              onChange={(e) => update("department", e.target.value)}
              placeholder="e.g. Finance"
              className="w-full rounded-lg border border-stone-200 px-3 py-2 text-sm outline-none focus:border-brand-600"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-600">Role</label>
            <select
              value={form.role}
              onChange={(e) => update("role", e.target.value)}
              className="w-full rounded-lg border border-stone-200 px-3 py-2 text-sm capitalize outline-none focus:border-brand-600"
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {roleLabel(r)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-stone-200 px-4 py-2 text-sm font-semibold text-stone-600 hover:bg-stone-50">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-60">
            {saving ? "Adding..." : "Add user"}
          </button>
        </div>
      </form>
    </ModalOverlay>
  );
}

export default function AdminUsers({ onMenuClick }) {
  usePageData(loadUsers);
  const [run, busy] = useApiAction();
  const users = useSelector(selectAllUsers);
  const usersStatus = useSelector(selectUsersStatus);
  const [showForm, setShowForm] = useState(false);
  const [filter, setFilter] = useState("all");
  const confirm = useConfirm();

  const pendingCount = users.filter((u) => u.status === "pending").length;

  const filtered = useMemo(() => {
    if (filter === "all") return users;
    if (filter === "pending") return users.filter((u) => u.status === "pending");
    return users.filter((u) => u.role === filter);
  }, [users, filter]);

  const handleRoleChange = async (user, role) => {
    if (role === user.role) return;
    const ok = await confirm({
      title: `Make ${user.name} ${withArticle(roleLabel(role))}?`,
      message:
        role === "trainer"
          ? "They'll be able to create courses and run classes."
          : "They'll lose instructor access — their courses and classes stay in place.",
      confirmLabel: `Make ${roleLabel(role)}`,
    });
    if (!ok) return;
    await run(updateUserRole({ userId: user.id, role }), { successMessage: `${user.name} is now ${withArticle(roleLabel(role))}.` });
  };

  const handleStatusChange = async (user, status) => {
    if (status === "approved") {
      const ok = await confirm({
        title: `Approve ${user.name}?`,
        message:
          user.status === "denied"
            ? "They were denied earlier. Approving gives them instructor access to create courses and run classes."
            : "They'll get instructor access to create courses and run classes.",
        confirmLabel: "Approve instructor",
      });
      if (!ok) return;
    }
    await run(setUserStatus({ userId: user.id, status }), {
      successMessage: `${user.name} was ${status === "approved" ? "approved" : "denied"}.`,
    });
  };

  return (
    <div className="flex h-full flex-1 flex-col overflow-y-auto bg-stone-50">
      <Header title="Users" subtitle={`${users.length} people in the system`} onMenuClick={onMenuClick} />

      <div className="space-y-4 p-4 sm:p-6 lg:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                onClick={() => setFilter(f.id)}
                className={`relative rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                  filter === f.id ? "border-brand-600 bg-brand-50 text-brand-800" : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
                }`}
              >
                {f.label}
                {f.id === "pending" && pendingCount > 0 && (
                  <span className="ml-1.5 rounded-full bg-amber-500 px-1.5 py-0.5 text-[9px] font-bold text-white">{pendingCount}</span>
                )}
              </button>
            ))}
          </div>
          <button
            onClick={() => setShowForm(true)}
            className="flex items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-2 text-xs font-semibold text-white hover:bg-brand-800"
          >
            <Plus size={14} /> Add user
          </button>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-stone-200 bg-stone-50 text-[10px] uppercase tracking-wider text-stone-400">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filtered.map((u) => {
                const status = u.status;
                return (
                  <tr key={u.id}>
                    <td className="flex items-center gap-2.5 px-4 py-3">
                      <img src={u.avatarUrl} alt={u.name} className="h-7 w-7 rounded-full object-cover" />
                      <span className="font-semibold text-stone-800">{u.name}</span>
                    </td>
                    <td className="px-4 py-3 text-stone-500">{u.email || "—"}</td>
                    <td className="px-4 py-3 text-stone-500">{u.department || "—"}</td>
                    <td className="px-4 py-3">
                      <select
                        value={u.role}
                        disabled={busy}
                        onChange={(e) => handleRoleChange(u, e.target.value)}
                        title="Change role"
                        className={`cursor-pointer rounded-full border px-2 py-0.5 text-[10px] font-bold capitalize outline-none ${ROLE_PILL[u.role]}`}
                      >
                        <option value="learner">learner</option>
                        <option value="trainer">instructor</option>
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`flex w-fit items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold capitalize ${STATUS_PILL[status]}`}>
                        {status === "pending" && <Clock size={10} />}
                        {status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {u.role === "trainer" && status === "pending" && (
                        <div className="flex justify-end gap-1.5">
                          <button
                            onClick={() => handleStatusChange(u, "approved")}
                            disabled={busy}
                            className="flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[10px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            <Check size={11} /> Approve
                          </button>
                          <button
                            onClick={() => handleStatusChange(u, "denied")}
                            className="flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1.5 text-[10px] font-semibold text-stone-600 hover:bg-stone-50"
                          >
                            <Ban size={11} /> Deny
                          </button>
                        </div>
                      )}
                      {u.role === "trainer" && status === "denied" && (
                        <button
                          onClick={() => handleStatusChange(u, "approved")}
                          className="flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1.5 text-[10px] font-semibold text-stone-600 hover:bg-stone-50"
                        >
                          <Check size={11} /> Approve anyway
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {filtered.length === 0 && (
            <p className="p-4 text-center text-xs text-stone-400">
              {usersStatus === "loading" ? "Loading users..." : users.length === 0 ? "No learners or instructors yet." : "No users match this filter."}
            </p>
          )}
        </div>
      </div>

      {showForm && <UserFormModal onClose={() => setShowForm(false)} />}
    </div>
  );
}
