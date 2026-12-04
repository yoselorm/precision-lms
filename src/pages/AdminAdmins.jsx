import React, { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { ChevronLeft, ChevronRight, Loader2, Plus, Search, Send, ShieldCheck, X } from "lucide-react";
import Header from "../components/Header";
import ModalOverlay from "../components/ModalOverlay";
import { pushToast } from "../store/slices/uiSlice";
import { selectCurrentUser } from "../store/slices/authSlice";
import { generatePassword } from "./AdminUsers";
import * as adminApi from "../api/admin";
import AdminInvitations, { InviteAdminModal } from "../components/AdminInvitations";

const inputClass = "w-full rounded-lg border border-stone-200 px-3 py-2 text-sm outline-none focus:border-brand-600";
const pretty = (name) => name.replace(/-/g, " ");

// Adds an admin account. Admins are separate from learners and trainers, and
// what they can do comes from their admin roles (see Roles & permissions).
function AdminFormModal({ roles, onClose, onCreated }) {
  const dispatch = useDispatch();
  const [form, setForm] = useState({ name: "", email: "", password: generatePassword(), roles: roles.length === 1 ? [roles[0].name] : [] });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const update = (field, value) => setForm((prev) => ({ ...prev, [field]: value }));
  const toggleRole = (name) => update("roles", form.roles.includes(name) ? form.roles.filter((r) => r !== name) : [...form.roles, name]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!form.name.trim() || !form.email.trim()) return;
    if (form.password.length < 8) return setError("The temporary password must be at least 8 characters.");
    if (form.roles.length === 0) return setError("Pick at least one role.");
    setSaving(true);
    try {
      await adminApi.createAdmin({ ...form, name: form.name.trim(), email: form.email.trim() });
      dispatch(
        pushToast({
          type: "success",
          message: `${form.name.trim()} was added as an admin. They can sign in on the admin login with ${form.email.trim()} and the temporary password.`,
        })
      );
      onCreated();
    } catch (err) {
      setError(err.message || "Couldn't add the admin.");
      setSaving(false);
    }
  };

  return (
    <ModalOverlay>
      <form onSubmit={handleSubmit} className="max-h-[90vh] w-full max-w-md animate-scale-in overflow-y-auto rounded-2xl bg-white p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-bold text-stone-900">Add an admin</h2>
          <button type="button" onClick={onClose} className="text-stone-400 hover:text-stone-600">
            <X size={18} />
          </button>
        </div>

        {error && <p className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</p>}

        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-600">Full name</label>
            <input autoFocus value={form.name} onChange={(e) => update("name", e.target.value)} required className={inputClass} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-600">Email</label>
            <input type="email" value={form.email} onChange={(e) => update("email", e.target.value)} required className={inputClass} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-600">Temporary password</label>
            <input value={form.password} onChange={(e) => update("password", e.target.value)} className={`${inputClass} font-mono`} />
            <p className="mt-1 text-[11px] text-stone-400">Share it with them — they can change it after signing in.</p>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-600">Roles</label>
            {roles.length === 0 ? (
              <p className="text-xs text-rose-600">No admin roles exist yet — create one under Roles &amp; permissions first.</p>
            ) : (
              <div className="space-y-1.5">
                {roles.map((role) => (
                  <label key={role.id} className="flex cursor-pointer items-start gap-2 rounded-lg border border-stone-200 px-3 py-2 hover:bg-stone-50">
                    <input type="checkbox" checked={form.roles.includes(role.name)} onChange={() => toggleRole(role.name)} className="mt-0.5" />
                    <span>
                      <span className="block text-xs font-semibold capitalize text-stone-800">{pretty(role.name)}</span>
                      <span className="block text-[11px] text-stone-400">
                        {role.permissions?.length ? `${role.permissions.length} permissions` : "No permissions"}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-stone-200 px-4 py-2 text-sm font-semibold text-stone-600 hover:bg-stone-50">
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || roles.length === 0}
            className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
          >
            {saving ? "Adding..." : "Add admin"}
          </button>
        </div>
      </form>
    </ModalOverlay>
  );
}

// Admin accounts, paged on the server (GET /admin/admins, 15 per page).
export default function AdminAdmins({ onMenuClick }) {
  const currentUser = useSelector(selectCurrentUser);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState({ status: "loading", admins: [], meta: null, error: "" });
  const [roles, setRoles] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [tab, setTab] = useState("admins");
  const [showInvite, setShowInvite] = useState(false);
  const [invitesKey, setInvitesKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setResult((prev) => ({ ...prev, status: "loading" }));
    adminApi
      .listAdmins({ page, search: query })
      .then((json) => !cancelled && setResult({ status: "ready", admins: json.data || [], meta: json.meta, error: "" }))
      .catch((err) => !cancelled && setResult({ status: "failed", admins: [], meta: null, error: err.message || "Couldn't load the admins." }));
    return () => {
      cancelled = true;
    };
  }, [page, query, reloadKey]);

  // Admin-guard roles, for the "Add admin" form.
  useEffect(() => {
    adminApi
      .listRoles()
      .then((all) => setRoles(all.filter((r) => r.guard_name === "admin")))
      .catch(() => setRoles([]));
  }, []);

  const { status, admins, meta, error } = result;
  const lastPage = meta?.last_page ?? 1;

  return (
    <div className="flex h-full flex-1 flex-col overflow-y-auto bg-stone-50">
      <Header title="Admins" subtitle={meta ? `${meta.total} admin account${meta.total === 1 ? "" : "s"}` : "Admin accounts"} onMenuClick={onMenuClick} />

      {showForm && roles && (
        <AdminFormModal
          roles={roles}
          onClose={() => setShowForm(false)}
          onCreated={() => {
            setShowForm(false);
            setPage(1);
            setReloadKey((k) => k + 1);
          }}
        />
      )}

      {showInvite && roles && (
        <InviteAdminModal
          roles={roles}
          onClose={() => setShowInvite(false)}
          onSent={() => {
            setShowInvite(false);
            setTab("invitations");
            setInvitesKey((k) => k + 1);
          }}
        />
      )}

      <div className="space-y-4 p-4 sm:p-6 lg:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-2">
            {[
              ["admins", "Admins"],
              ["invitations", "Invitations"],
            ].map(([id, label]) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                  tab === id ? "border-brand-600 bg-brand-50 text-brand-800" : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setShowForm(true)}
              disabled={!roles}
              title="Create the account yourself with a temporary password"
              className="flex items-center justify-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-60"
            >
              <Plus size={14} /> Add admin
            </button>
            <button
              onClick={() => setShowInvite(true)}
              disabled={!roles}
              title="Email them a link to set up their own account"
              className="flex items-center justify-center gap-1.5 rounded-lg bg-brand-700 px-3 py-2 text-xs font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
            >
              <Send size={13} /> Invite admin
            </button>
          </div>
        </div>

        {tab === "invitations" && <AdminInvitations reloadKey={invitesKey} />}

        {tab === "admins" && (
        <>
        <div className="flex flex-col gap-2 sm:flex-row">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPage(1);
              setQuery(search.trim());
            }}
            className="relative flex-1"
          >
            <Search size={14} className="pointer-events-none absolute left-3 top-2.5 text-stone-400" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                // Clearing the box shows everyone again.
                if (!e.target.value && query) {
                  setPage(1);
                  setQuery("");
                }
              }}
              placeholder="Search by name or email, then press Enter..."
              className="w-full rounded-lg border border-stone-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-brand-600"
            />
          </form>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-stone-200 bg-stone-50 text-[10px] uppercase tracking-wider text-stone-400">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Roles</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Added</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {admins.map((a) => (
                <tr key={a.id}>
                  <td className="px-4 py-3 font-semibold text-stone-800">
                    {a.name}
                    {a.id === currentUser?.id && <span className="ml-1 font-normal text-stone-400">(you)</span>}
                  </td>
                  <td className="px-4 py-3 text-stone-500">{a.email || "—"}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {(a.roles || []).length ? (
                        a.roles.map((r) => (
                          <span key={r} className="rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold capitalize text-rose-700">
                            {pretty(r)}
                          </span>
                        ))
                      ) : (
                        <span className="text-stone-400">No role</span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-bold capitalize ${
                        a.status === "active" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-stone-200 bg-stone-100 text-stone-500"
                      }`}
                    >
                      {a.status || "—"}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-stone-500">
                    {a.created_at ? new Date(a.created_at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {status === "loading" && (
            <p className="flex items-center justify-center gap-2 p-6 text-xs text-stone-400">
              <Loader2 size={14} className="animate-spin" /> Loading...
            </p>
          )}
          {status === "failed" && <p className="p-6 text-center text-xs text-rose-600">{error}</p>}
          {status === "ready" && admins.length === 0 && (
            <p className="flex flex-col items-center gap-2 p-10 text-center text-sm text-stone-400">
              <ShieldCheck size={22} className="text-stone-300" /> {query ? "No admins match this search." : "No admins yet."}
            </p>
          )}
        </div>

        {lastPage > 1 && (
          <div className="flex items-center justify-end gap-2 text-xs text-stone-500">
            <span>
              Page {page} of {lastPage}
            </span>
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1 || status === "loading"}
              title="Previous page"
              className="rounded-lg border border-stone-200 bg-white p-1.5 hover:bg-stone-50 disabled:opacity-40"
            >
              <ChevronLeft size={14} />
            </button>
            <button
              onClick={() => setPage((p) => Math.min(lastPage, p + 1))}
              disabled={page >= lastPage || status === "loading"}
              title="Next page"
              className="rounded-lg border border-stone-200 bg-white p-1.5 hover:bg-stone-50 disabled:opacity-40"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        )}
        </>
        )}
      </div>
    </div>
  );
}
