import { apiRequest, fetchAllPages } from "./client";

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
