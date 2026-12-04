import React, { useEffect, useState } from "react";
import { useDispatch } from "react-redux";
import { ChevronLeft, ChevronRight, Loader2, Mail, RotateCw, Send, Trash2, X } from "lucide-react";
import ModalOverlay from "./ModalOverlay";
import { useConfirm } from "./ConfirmDialog";
import { pushToast } from "../store/slices/uiSlice";
import * as adminApi from "../api/admin";

const inputClass = "w-full rounded-lg border border-stone-200 px-3 py-2 text-sm outline-none focus:border-brand-600";
const pretty = (name) => String(name).replace(/-/g, " ");
const shortDate = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "—");

// The API may state the status, or only give accepted/expiry dates.
function statusOf(inv) {
  if (inv.status) return inv.status;
  if (inv.accepted_at) return "accepted";
  if (inv.expires_at && new Date(inv.expires_at) < new Date()) return "expired";
  return "pending";
}

const STATUS_PILL = {
  pending: "border-amber-200 bg-amber-50 text-amber-700",
  accepted: "border-emerald-200 bg-emerald-50 text-emerald-700",
  expired: "border-stone-200 bg-stone-100 text-stone-500",
  revoked: "border-stone-200 bg-stone-100 text-stone-500",
  cancelled: "border-stone-200 bg-stone-100 text-stone-500",
};

// Invites someone by email to become an admin. They get an email with a
// link to set their password (see AcceptInvitationPage).
export function InviteAdminModal({ roles, onClose, onSent }) {
  const dispatch = useDispatch();
  const [form, setForm] = useState({ email: "", name: "", roles: roles.length === 1 ? [roles[0].name] : [] });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const update = (field, value) => setForm((prev) => ({ ...prev, [field]: value }));
  const toggleRole = (name) => update("roles", form.roles.includes(name) ? form.roles.filter((r) => r !== name) : [...form.roles, name]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!form.email.trim()) return;
    if (form.roles.length === 0) return setError("Pick at least one role.");
    setSaving(true);
    try {
      await adminApi.sendInvitation({ email: form.email.trim(), name: form.name.trim(), roles: form.roles });
      dispatch(pushToast({ type: "success", message: `Invitation sent to ${form.email.trim()}.` }));
      onSent();
    } catch (err) {
      setError(err.message || "Couldn't send the invitation.");
      setSaving(false);
    }
  };

  return (
    <ModalOverlay>
      <form onSubmit={handleSubmit} className="max-h-[90vh] w-full max-w-md animate-scale-in overflow-y-auto rounded-2xl bg-white p-6">
        <div className="mb-1 flex items-center justify-between">
          <h2 className="text-base font-bold text-stone-900">Invite an admin</h2>
          <button type="button" onClick={onClose} className="text-stone-400 hover:text-stone-600">
            <X size={18} />
          </button>
        </div>
        <p className="mb-4 text-xs text-stone-500">They'll get an email with a link to set their own password.</p>

        {error && <p className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</p>}

        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-600">Email</label>
            <input autoFocus type="email" value={form.email} onChange={(e) => update("email", e.target.value)} required className={inputClass} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-600">
              Name <span className="font-normal text-stone-400">(optional)</span>
            </label>
            <input value={form.name} onChange={(e) => update("name", e.target.value)} className={inputClass} />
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
            className="flex items-center gap-1.5 rounded-lg bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
          >
            <Send size={13} /> {saving ? "Sending..." : "Send invitation"}
          </button>
        </div>
      </form>
    </ModalOverlay>
  );
}

// Sent invitations, paged on the server, with resend and cancel.
// `reloadKey` changes when a new invitation is sent.
export default function AdminInvitations({ reloadKey }) {
  const dispatch = useDispatch();
  const confirm = useConfirm();
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [busyId, setBusyId] = useState(null);
  const [result, setResult] = useState({ status: "loading", invitations: [], meta: null, error: "" });

  useEffect(() => {
    let cancelled = false;
    setResult((prev) => ({ ...prev, status: "loading" }));
    adminApi
      .listInvitations({ page })
      .then((json) => !cancelled && setResult({ status: "ready", invitations: json.data || [], meta: json.meta, error: "" }))
      .catch((err) => !cancelled && setResult({ status: "failed", invitations: [], meta: null, error: err.message || "Couldn't load the invitations." }));
    return () => {
      cancelled = true;
    };
  }, [page, refresh, reloadKey]);

  const act = async (inv, call, successMessage) => {
    setBusyId(inv.id);
    try {
      await call(inv.id);
      dispatch(pushToast({ type: "success", message: successMessage }));
      setRefresh((n) => n + 1);
    } catch (err) {
      dispatch(pushToast({ type: "error", message: err.message || "Something went wrong." }));
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (inv) => {
    const ok = await confirm({
      title: `Cancel the invitation to ${inv.email}?`,
      message: "The link in their email will stop working. You can invite them again later.",
      confirmLabel: "Cancel invitation",
    });
    if (ok) act(inv, adminApi.cancelInvitation, `Invitation to ${inv.email} cancelled.`);
  };

  const { status, invitations, meta, error } = result;
  const lastPage = meta?.last_page ?? 1;

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-stone-200 bg-stone-50 text-[10px] uppercase tracking-wider text-stone-400">
            <tr>
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Roles</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Sent</th>
              <th className="px-4 py-3">Expires</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {invitations.map((inv) => {
              const state = statusOf(inv);
              const open = state === "pending" || state === "expired";
              const busy = busyId === inv.id;
              return (
                <tr key={inv.id}>
                  <td className="px-4 py-3">
                    <span className="font-semibold text-stone-800">{inv.email}</span>
                    {inv.name && <span className="block text-stone-400">{inv.name}</span>}
                    {inv.invited_by?.name && <span className="block text-[10px] text-stone-400">Invited by {inv.invited_by.name}</span>}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {(inv.roles || []).map((r) => (
                        <span key={r} className="rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold capitalize text-rose-700">
                          {pretty(r)}
                        </span>
                      ))}
                      {!(inv.roles || []).length && <span className="text-stone-400">—</span>}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold capitalize ${STATUS_PILL[state] || STATUS_PILL.expired}`}>{state}</span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-stone-500">{shortDate(inv.last_sent_at || inv.created_at)}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-stone-500">{state === "accepted" ? "—" : shortDate(inv.expires_at)}</td>
                  <td className="px-4 py-3">
                    {open && (
                      <div className="flex justify-end gap-1.5">
                        <button
                          onClick={() => act(inv, adminApi.resendInvitation, `Invitation re-sent to ${inv.email}.`)}
                          disabled={busy}
                          title="Send the email again with a fresh link"
                          className="flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1.5 text-[10px] font-semibold text-stone-600 hover:bg-stone-50 disabled:opacity-50"
                        >
                          {busy ? <Loader2 size={11} className="animate-spin" /> : <RotateCw size={11} />} Resend
                        </button>
                        <button
                          onClick={() => handleCancel(inv)}
                          disabled={busy}
                          title="Cancel this invitation"
                          className="rounded-lg border border-stone-200 px-2 py-1.5 text-stone-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {status === "loading" && (
          <p className="flex items-center justify-center gap-2 p-6 text-xs text-stone-400">
            <Loader2 size={14} className="animate-spin" /> Loading...
          </p>
        )}
        {status === "failed" && <p className="p-6 text-center text-xs text-rose-600">{error}</p>}
        {status === "ready" && invitations.length === 0 && (
          <p className="flex flex-col items-center gap-2 p-10 text-center text-sm text-stone-400">
            <Mail size={22} className="text-stone-300" /> No invitations sent yet.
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
    </div>
  );
}
