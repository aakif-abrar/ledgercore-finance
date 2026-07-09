# Security Policy

LedgerCore Finance is a portfolio project. It is not a certified security product and makes no
regulatory or compliance claims, but reasonable care has been taken with authentication,
authorization, tenant isolation, and financial integrity.

## Reporting a vulnerability

Please open a private report via GitHub's "Report a vulnerability" feature on this repository rather
than filing a public issue.

## Design notes

- Passwords are bcrypt hashes at cost 12. Login returns the same message for an unknown email and a
  wrong password.
- Sessions are signed JWTs in an `httpOnly`, `sameSite=lax` cookie, marked `secure` in production.
- Every mutation checks a named permission on the server. The UI hiding an action is not the control.
- Every query is scoped to the signed-in organization. Lookups by id always include the
  `organizationId`, so one tenant cannot read another tenant's records by guessing an id.
- Invoice totals are recomputed on the server from the submitted line items. A total supplied by the
  browser is ignored.
- Invoice numbers are claimed with an atomic increment inside the writing transaction and backed by a
  unique index.
- CSV exports neutralise spreadsheet formula injection.
- Secrets are read from the environment. No `.env` file is committed.
