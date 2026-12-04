import { apiRequest, fetchAllPages, toQuery } from "./client";

// Admin-only access control (roles and permissions).

export function listRoles() {
  return fetchAllPages("/v1/admin/roles");
}

// guard_name "admin" roles carry admin permissions; "user" roles (learner,
// trainer) currently have none.
export function createRole({ name, guardName, permissions }) {
  return apiRequest("/v1/admin/roles", { method: "POST", body: { name, guard_name: guardName, permissions } });
}

export function updateRole(id, { name, guardName, permissions }) {
  return apiRequest(`/v1/admin/roles/${id}`, { method: "PUT", body: { name, guard_name: guardName, permissions } });
}

export function deleteRole(id) {
  return apiRequest(`/v1/admin/roles/${id}`, { method: "DELETE" });
}

export function listPermissions() {
  return fetchAllPages("/v1/admin/permissions");
}

// ── Admin accounts ──
// One page of admin accounts (15 per page by default) with their roles and
// permissions. Returns the full envelope so the caller gets `meta`.
export function listAdmins({ page = 1, search } = {}) {
  return apiRequest(`/v1/admin/admins${toQuery({ page, search: search || undefined, sort: "name" })}`, { raw: true });
}

// `roles` are admin-guard role names (e.g. "super-admin").
export function createAdmin({ name, email, password, roles }) {
  return apiRequest("/v1/admin/admins", { method: "POST", body: { name, email, password, roles } });
}

// ── Admin invitations ──
// Admins invite someone by email; the email links to the app's accept page
// (/invitations/:token), where they set a password. The admin-side routes
// are under /v1; the two public ones (preview, accept) are not.

// One page of invitations. Returns the full envelope so the caller gets `meta`.
export function listInvitations({ page = 1 } = {}) {
  return apiRequest(`/v1/admin/invitations${toQuery({ page })}`, { raw: true });
}

// `name` is optional; `roles` are admin-guard role names.
export function sendInvitation({ email, name, roles }) {
  return apiRequest("/v1/admin/invitations", { method: "POST", body: { email, name: name || undefined, roles } });
}

export function resendInvitation(id) {
  return apiRequest(`/v1/admin/invitations/${id}/resend`, { method: "POST" });
}

export function cancelInvitation(id) {
  return apiRequest(`/v1/admin/invitations/${id}`, { method: "DELETE" });
}

// Public: who the invitation is for. 404 when the link is invalid, expired
// or already used.
export function previewInvitation(token) {
  return apiRequest(`/admin/invitations/${encodeURIComponent(token)}`, { auth: false });
}

// Public: sets the new admin's password (min 8, confirmed). May return a
// session ({ token, admin }); otherwise they sign in on the admin login.
export function acceptInvitation(token, { password, passwordConfirmation }) {
  return apiRequest(`/admin/invitations/${encodeURIComponent(token)}/accept`, {
    method: "POST",
    body: { password, password_confirmation: passwordConfirmation },
    auth: false,
  });
}
