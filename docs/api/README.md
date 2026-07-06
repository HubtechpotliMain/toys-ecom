# API Reference

Base URL: `http://localhost:3001/v1` (development)

Interactive Swagger docs: `http://localhost:3001/v1/docs`

## Authentication

All authenticated endpoints require `Authorization: Bearer {access_token}`.

### Auth Endpoints

| Method | Path | Description |
|--------|------|-------------|
| POST | `/auth/register` | Register new customer |
| POST | `/auth/login` | Login with email/password |
| POST | `/auth/otp/send` | Send OTP |
| POST | `/auth/otp/verify` | Verify OTP login |
| POST | `/auth/refresh` | Refresh access token |
| POST | `/auth/logout` | Revoke session |
| POST | `/auth/forgot-password` | Request password reset |
| POST | `/auth/reset-password` | Reset password |
| GET | `/auth/sessions` | List active sessions |

### Catalog Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/categories` | Category tree |
| GET | `/brands` | List brands |
| GET | `/products` | Product listing with filters |
| GET | `/products/:slug` | Product detail |
| GET | `/collections/:slug` | Collection products |
| GET | `/search` | Meilisearch query |
| GET | `/search/autocomplete` | Typeahead |

### Commerce Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET/POST/PATCH/DELETE | `/cart/*` | Optional | Cart management |
| GET/POST/DELETE | `/wishlist/*` | Required | Wishlist |
| POST | `/checkout/validate` | Optional | Validate checkout |
| POST | `/checkout/create-order` | Optional | Create order + payment |
| GET | `/orders` | Required | Order history |
| GET | `/orders/:id` | Required | Order detail |

### Admin Endpoints

All under `/admin/*` with admin JWT + RBAC permissions.

See Swagger docs for complete endpoint list with request/response schemas.

## Response Format

```json
{
  "success": true,
  "data": {},
  "meta": { "limit": 20, "cursor": "...", "hasMore": true },
  "error": null
}
```
