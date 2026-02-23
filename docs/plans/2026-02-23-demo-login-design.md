# Demo Login Section Design

## Summary

Add a demo login section below the existing login form on the login page, allowing users to quickly sign in as any of the seeded demo accounts grouped by organization type.

## Approach

Hardcode demo account credentials (email + password `password123`) directly in the login page frontend. When clicked, use the existing `login()` auth flow — no backend changes needed.

## Layout

- Below the login form, inside the same Card, add a separator and "Demo Accounts" section
- Accounts grouped by organization type: Sender, Transporter, Receiver
- Each account is a clickable button showing: name, role badge, organization
- Clicking triggers the existing `onSubmit` logic with loading/error handling

## Demo Accounts (from seed data)

| Name | Role | Organization |
|------|------|-------------|
| Admin FFI | admin | Frisian Flag Indonesia |
| Manager FFI | sender_manager | Frisian Flag Indonesia |
| Manager Maersk | transporter_manager | PT Maersk Indonesia |
| Budi Santoso | transporter_driver | PT Maersk Indonesia |
| Warehouse Manager | receiver_manager | PT Distribusi Jakarta Utama |
| Assistant Dist JKT | receiver_assistant | PT Distribusi Jakarta Utama |

## Files Changed

- `apps/web/src/pages/login.tsx` — only file modified

## Behavior

- Clicking a demo account calls `login(email, 'password123')` and navigates to `/dashboard`
- Loading state disables all demo buttons while logging in
- Error handling reuses the existing error display
- Always visible (not dev-only)
