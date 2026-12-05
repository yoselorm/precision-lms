import { apiRequest } from "./client";

// Admins and learners/trainers are separate guards with separate login
// endpoints, matching the app's two sign-in pages: `portal` "admin" uses
// /admin/login (→ data.admin), anything else /login (→ data.user). The
// guard decides which /me and /logout endpoints the token works with.
export async function login(email, password, portal) {
  const guard = portal === "admin" ? "admin" : "user";
  const data = await apiRequest(guard === "admin" ? "/admin/login" : "/login", {
    method: "POST",
    body: { email, password },
    auth: false,
  });
  return { user: guard === "admin" ? data.admin : data.user, token: data.token, guard };
}

// Sign-up returns { user } with no token: everyone verifies their email
// first (and trainers then wait for admin approval). An older API returned a
// token straight away; that's still handled.
export async function register({ name, email, password, role, department }) {
  const data = await apiRequest("/register", {
    method: "POST",
    body: { name, email, password, role, department: department || null },
    auth: false,
  });
  return { user: data.user ?? data, token: data.token || null, guard: "user" };
}

// `token` overrides the session token (a token just handed back by the API,
// before it's stored).
export function fetchMe(guard, token) {
  return apiRequest(guard === "admin" ? "/admin/me" : "/me", { token });
}

export function logout(guard, token) {
  return apiRequest(guard === "admin" ? "/admin/logout" : "/logout", { method: "POST", token });
}


// The link in the verification email is {app}/verify-email?token=…; this
// confirms it. May return a session ({ token, user }); otherwise the person
// signs in.
export async function verifyEmail(token) {
  const data = await apiRequest(`/verify-email/${encodeURIComponent(token)}`, { method: "POST", auth: false });
  return { user: data?.user ?? null, token: data?.token ?? null, guard: "user" };
}

export function resendVerificationEmail(email) {
  return apiRequest("/resend-verification-email", { method: "POST", body: { email }, auth: false });
}
