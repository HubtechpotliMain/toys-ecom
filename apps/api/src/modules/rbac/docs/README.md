# RBAC Module

## Purpose

Admin role-based access control with Redis-cached permissions and HTTP APIs for Super Admin management.

## Public interfaces

- `RbacService.getAdminPermissions(adminId)`
- `GET/POST/PATCH/DELETE /v1/admin/rbac/*`

## Security

- `super_admin` bypasses permission checks
- Permission cache invalidated on role changes

## Performance

- Redis cache TTL 5 minutes (`admin:permissions:{id}`)
