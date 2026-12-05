import React, { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Loader2, LogOut, MailCheck, RefreshCw } from "lucide-react";
import { logoutUser, restoreSession, selectCurrentUser } from "../store/slices/authSlice";
import { pushToast } from "../store/slices/uiSlice";
import { getDashboard } from "../api/learning";
import ResendVerification from "../components/ResendVerification";
import afenetLogo from "../assets/images/afenet-logo.jpeg";

// Shown to a signed-in learner or instructor whose email isn't verified —
// the API refuses every /v1/user/* call until they open the emailed link.
export default function VerifyEmailGate() {
  const dispatch = useDispatch();
  const user = useSelector(selectCurrentUser);
  const [checking, setChecking] = useState(false);

  // After verifying in another tab or on another device: ask the API again.
  const recheck = async () => {
    setChecking(true);
    await dispatch(restoreSession());
    try {
      await getDashboard("user"); // 403s (and re-flags) if still unverified
      window.location.reload();
    } catch {
      dispatch(pushToast({ type: "error", message: "Your email isn't verified yet — open the link in the email we sent." }));
      setChecking(false);
    }
  };

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-gradient-to-br from-stone-100 via-stone-50 to-brand-50 px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 text-center shadow-sm sm:p-8">
        <div className="mx-auto mb-4 flex h-12 w-20 items-center justify-center overflow-hidden rounded-xl bg-white ring-1 ring-stone-200">
          <img src={afenetLogo} alt="AFENET" className="h-full w-full object-contain p-1" />
        </div>
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-brand-50">
          <MailCheck size={22} className="text-brand-700" />
        </div>
        <h1 className="text-lg font-bold text-stone-900">Verify your email to continue</h1>
        <p className="mt-2 text-sm text-stone-500">
          Hi {user?.name?.split(" ")[0] || "there"}, we sent a link to <span className="font-semibold text-stone-700">{user?.email}</span>. Open it
          to verify your address and unlock your courses.
        </p>
        <ResendVerification email={user?.email || ""} className="mt-5" />
        <button
          type="button"
          onClick={recheck}
          disabled={checking}
          className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg bg-brand-700 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
        >
          {checking ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />} I've verified — continue
        </button>
        <button
          type="button"
          onClick={() => dispatch(logoutUser())}
          className="mx-auto mt-5 flex items-center gap-1.5 text-xs font-semibold text-stone-500 hover:text-stone-800"
        >
          <LogOut size={13} /> Sign out
        </button>
      </div>
    </div>
  );
}
