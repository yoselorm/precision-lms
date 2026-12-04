import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { AlertCircle, Eye, EyeOff, Info, Loader2, ShieldCheck } from "lucide-react";
import { acceptInvitation, selectCurrentUser } from "../store/slices/authSlice";
import { pushToast } from "../store/slices/uiSlice";
import * as adminApi from "../api/admin";
import afenetLogo from "../assets/images/afenet-logo.jpeg";

const inputClass =
  "w-full rounded-lg border-0 bg-stone-100 px-3.5 py-2.5 text-sm text-stone-900 outline-none ring-1 ring-transparent transition placeholder:text-stone-400 focus:bg-white focus:ring-2 focus:ring-brand-600";

const pretty = (name) => String(name).replace(/-/g, " ");

// Where an admin invitation email lands — /admin/accept-invite?token=… (the
// backend's link), or /invitations/:token and similar. Shows who
// the invitation is for, then the new admin sets a password (with its
// confirmation), sent to the backend along with the token. If the API
// returns a session they're signed straight in; otherwise they go to the
// admin login.
// `token` is read from the link by App (query string or path).
export default function AcceptInvitationPage({ token }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const currentUser = useSelector(selectCurrentUser);
  const [invite, setInvite] = useState({ status: "loading", data: null, error: "" });
  const [form, setForm] = useState({ password: "", confirm: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) {
      setInvite({ status: "invalid", data: null, error: "This invitation link is incomplete — it's missing its code." });
      return undefined;
    }
    let cancelled = false;
    adminApi
      .previewInvitation(token)
      .then((data) => {
        if (cancelled) return;
        setInvite({ status: "ready", data: data || {}, error: "" });
      })
      .catch((err) => !cancelled && setInvite({ status: "invalid", data: null, error: err.message || "This invitation link is invalid, expired, or already used." }));
    return () => {
      cancelled = true;
    };
  }, [token]);

  const update = (field, value) => setForm((prev) => ({ ...prev, [field]: value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (form.password.length < 8) return setError("Your password must be at least 8 characters.");
    if (form.password !== form.confirm) return setError("The two passwords don't match.");
    setSaving(true);
    const result = await dispatch(
      acceptInvitation({ token, password: form.password, passwordConfirmation: form.confirm })
    );
    setSaving(false);
    if (result.error) return setError(result.payload || "Couldn't accept the invitation.");
    if (result.payload.token && result.payload.user) {
      dispatch(pushToast({ type: "success", message: "Welcome! Your admin account is ready." }));
      navigate("/", { replace: true });
    } else {
      dispatch(pushToast({ type: "success", message: "Your admin account is ready — sign in with your email and new password." }));
      navigate("/admin/login", { replace: true });
    }
  };

  const data = invite.data || {};
  const email = data.email || "";
  const roles = Array.isArray(data.roles) ? data.roles : [];
  const invitedBy = data.invited_by?.name || data.inviter?.name || (typeof data.invited_by === "string" ? data.invited_by : "");

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-gradient-to-br from-stone-100 via-stone-50 to-brand-50 px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mx-auto mb-4 flex h-12 w-20 items-center justify-center overflow-hidden rounded-xl bg-white ring-1 ring-stone-200">
          <img src={afenetLogo} alt="AFENET" className="h-full w-full object-contain p-1" />
        </div>

        {invite.status === "loading" && (
          <p className="flex items-center justify-center gap-2 py-8 text-sm text-stone-400">
            <Loader2 size={16} className="animate-spin" /> Checking your invitation...
          </p>
        )}

        {invite.status === "invalid" && (
          <div className="text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-rose-50">
              <AlertCircle size={22} className="text-rose-600" />
            </div>
            <h1 className="text-lg font-bold text-stone-900">This invitation can't be used</h1>
            <p className="mt-2 text-sm text-stone-500">{invite.error}</p>
            <p className="mt-2 text-sm text-stone-500">Ask the admin who invited you to send a new invitation.</p>
            <Link to="/admin/login" className="mt-5 inline-block text-sm font-semibold text-brand-700 hover:underline">
              Go to the admin sign-in
            </Link>
          </div>
        )}

        {invite.status === "ready" && (
          <form onSubmit={handleSubmit}>
            <div className="mb-5 text-center">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-brand-700">
                <ShieldCheck size={12} /> Admin invitation
              </span>
              <h1 className="mt-3 text-lg font-bold text-stone-900">{data.name ? `Welcome, ${data.name.split(" ")[0]}` : "Set up your admin account"}</h1>
              <p className="mt-1 text-sm text-stone-500">
                {invitedBy ? `${invitedBy} invited you` : "You've been invited"} to be an admin on the AFENET LMS
                {email ? (
                  <>
                    {" "}
                    as <span className="font-semibold text-stone-700">{email}</span>
                  </>
                ) : null}
                .
              </p>
              {roles.length > 0 && (
                <div className="mt-2 flex flex-wrap justify-center gap-1">
                  {roles.map((r) => (
                    <span key={r} className="rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold capitalize text-rose-700">
                      {pretty(r)}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {currentUser && (
              <p className="mb-3 flex items-start gap-1.5 rounded-lg bg-stone-50 px-3 py-2 text-xs text-stone-600">
                <Info size={14} className="mt-px shrink-0" />
                <span>
                  You're signed in as <span className="font-semibold">{currentUser.name}</span> on this browser — accepting will sign you out of that
                  account.
                </span>
              </p>
            )}

            {error && (
              <p className="mb-3 flex items-start gap-1.5 rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                <AlertCircle size={14} className="mt-px shrink-0" /> {error}
              </p>
            )}

            <div className="space-y-3">
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-semibold text-stone-700">Choose a password</label>
                  <button type="button" onClick={() => setShowPassword((v) => !v)} className="flex items-center gap-1 text-[11px] font-semibold text-stone-500 hover:text-stone-700">
                    {showPassword ? <EyeOff size={12} /> : <Eye size={12} />} {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
                <input
                  type={showPassword ? "text" : "password"}
                  value={form.password}
                  onChange={(e) => update("password", e.target.value)}
                  placeholder="At least 8 characters"
                  autoComplete="new-password"
                  required
                  className={inputClass}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-stone-700">Confirm password</label>
                <input
                  type={showPassword ? "text" : "password"}
                  value={form.confirm}
                  onChange={(e) => update("confirm", e.target.value)}
                  placeholder="Type it again"
                  autoComplete="new-password"
                  required
                  className={inputClass}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="mt-5 flex w-full items-center justify-center gap-1.5 rounded-lg bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
            >
              {saving && <Loader2 size={14} className="animate-spin" />} {saving ? "Setting up..." : "Accept invitation"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
