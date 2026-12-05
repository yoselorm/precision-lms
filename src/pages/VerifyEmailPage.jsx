import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { verifyEmail } from "../store/slices/authSlice";
import { pushToast } from "../store/slices/uiSlice";
import ResendVerification from "../components/ResendVerification";
import afenetLogo from "../assets/images/afenet-logo.jpeg";

// Where the verification email lands: /verify-email?token=…. Confirms the
// token straight away. If the API returns a session the person is signed
// in; otherwise they're sent to sign in. A bad or expired link offers a
// fresh one.
// `token` is read from the link by App.
export default function VerifyEmailPage({ token }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [state, setState] = useState({ status: token ? "verifying" : "invalid", error: token ? "" : "This link is incomplete — it's missing its code." });
  const sent = useRef(false);
  const signedIn = useSelector((s) => s.auth.isAuthenticated);

  useEffect(() => {
    if (!token || sent.current) return;
    sent.current = true; // the token is single-use; don't send it twice in StrictMode
    dispatch(verifyEmail({ token })).then((result) => {
      if (result.error) {
        setState({ status: "invalid", error: result.payload || "This link is invalid or has expired." });
      } else if (result.payload.token && result.payload.user) {
        dispatch(pushToast({ type: "success", message: "Your email is verified — welcome!" }));
        navigate("/", { replace: true });
      } else {
        setState({ status: "verified", error: "" });
      }
    });
  }, [token, dispatch, navigate]);

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-gradient-to-br from-stone-100 via-stone-50 to-brand-50 px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 text-center shadow-sm sm:p-8">
        <div className="mx-auto mb-4 flex h-12 w-20 items-center justify-center overflow-hidden rounded-xl bg-white ring-1 ring-stone-200">
          <img src={afenetLogo} alt="AFENET" className="h-full w-full object-contain p-1" />
        </div>

        {state.status === "verifying" && (
          <p className="flex items-center justify-center gap-2 py-8 text-sm text-stone-400">
            <Loader2 size={16} className="animate-spin" /> Verifying your email...
          </p>
        )}

        {state.status === "verified" && (
          <>
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50">
              <CheckCircle2 size={22} className="text-emerald-600" />
            </div>
            <h1 className="text-lg font-bold text-stone-900">Your email is verified</h1>
            <p className="mt-2 text-sm text-stone-500">
              {signedIn ? "You're all set." : "You can now sign in."} If you signed up as an instructor, an admin still needs to approve your
              account first.
            </p>
            <Link
              to={signedIn ? "/" : "/login"}
              replace
              className="mt-5 inline-block rounded-lg bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-800"
            >
              {signedIn ? "Continue" : "Sign in"}
            </Link>
          </>
        )}

        {state.status === "invalid" && (
          <>
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-rose-50">
              <AlertCircle size={22} className="text-rose-600" />
            </div>
            <h1 className="text-lg font-bold text-stone-900">We couldn't verify your email</h1>
            <p className="mt-2 text-sm text-stone-500">{state.error}</p>
            <p className="mt-4 mb-2 text-left text-xs font-semibold text-stone-700">Get a new link</p>
            <ResendVerification editable className="text-left" />
            <Link to="/login" replace className="mt-5 inline-block text-sm font-semibold text-brand-700 hover:underline">
              Back to sign in
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
