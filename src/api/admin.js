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
