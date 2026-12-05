import React, { useState } from "react";
import { Loader2, MailCheck } from "lucide-react";
import { resendVerificationEmail } from "../api/auth";

// Sends a fresh verification link. `email` pre-fills the address; with
// `editable` the person can type a different one.
export default function ResendVerification({ email: initialEmail = "", editable = false, className = "" }) {
  const [email, setEmail] = useState(initialEmail);
  const [state, setState] = useState({ status: "idle", message: "" });

  const send = async () => {
    const address = email.trim();
    if (!address.includes("@")) return setState({ status: "error", message: "Enter the email address you signed up with." });
    setState({ status: "sending", message: "" });
    try {
      await resendVerificationEmail(address);
      setState({ status: "sent", message: `We've sent a new link to ${address}. Check your inbox and spam folder.` });
    } catch (err) {
      setState({ status: "error", message: err.message || "Couldn't send the email. Please try again." });
    }
  };

  return (
    <div className={className}>
      {editable && (
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Your email address"
          className="mb-2 w-full rounded-lg border-0 bg-stone-100 px-3.5 py-2.5 text-sm text-stone-900 outline-none ring-1 ring-transparent focus:bg-white focus:ring-2 focus:ring-brand-600"
        />
      )}
      <button
        type="button"
        onClick={send}
        disabled={state.status === "sending"}
        className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-brand-200 bg-white px-4 py-2 text-xs font-semibold text-brand-700 hover:bg-brand-50 disabled:opacity-60"
      >
        {state.status === "sending" ? <Loader2 size={13} className="animate-spin" /> : <MailCheck size={13} />}
        {state.status === "sent" ? "Send it again" : "Resend verification email"}
      </button>
      {state.message && (
        <p className={`mt-2 text-xs ${state.status === "error" ? "text-rose-600" : "text-emerald-700"}`}>{state.message}</p>
      )}
    </div>
  );
}
