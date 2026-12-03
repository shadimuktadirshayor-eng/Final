# Security Summary

**Reviewed Files**: 26
**Issues Resolved**: 8

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Role Access Control | `server/routes/admin.ts` | 47 | Editorial-only accounts (`EDITOR`) could reach overview KPIs, audit logs, organization settings, and contact form submissions because only the top-level router checked their role. | High | Fixed | Added `requireRoles('SUPER_ADMIN', 'ADMIN')` explicitly to `/api/admin/overview`, `/api/admin/audit-logs`, `/api/admin/settings`, and `/api/admin/contact-messages`. |
| Private Document Session & Ownership | `server/routes/auth.ts` | 583 | Supporting documents uploaded before registration kept `uploadedBy = null`, preventing newly registered applicants from downloading their own documents, while private media downloads did not check `sessionVersion` revocation. | High | Fixed | Claimed ownership (`uploadedBy`) on `/api/auth/register` for uploaded media URLs and enforced `user.sessionVersion !== payload.sv` plus UUID validation in `/api/media/:publicId`. |
| Suspension Session Invalidation | `server/routes/admin.ts` | 609 | Permanent suspension revoked active reporter sessions, while temporary suspension and application rejection left previously issued session tokens valid until natural expiry. | High | Fixed | Called `revokeReporterSessions` on `TEMPORARILY_SUSPENDED`, `SUSPENDED`, and `REJECTED` status transitions so existing tokens are rejected immediately. |
| File Upload Content Verification | `server/lib/security.ts` | 290 | Upload endpoints relied solely on the client-supplied MIME header without inspecting file bytes, allowing renamed HTML/script payloads to be stored as images or PDFs. | High | Fixed | Added `verifyMagicBytes` validation checking real binary headers for JPEG, PNG, WebP, PDF, MP4, and WebM files on all upload endpoints. |
| Unsafe URL Scheme Handling | `src/pages/ArticleDetailPage.tsx` | 139 | Image, video, attachment, and social link URLs could contain unsafe schemes such as `javascript:` if supplied through unvalidated API payloads. | Medium | Fixed | Added `isSafeUrl` validation on server inputs and `safeHref` filtering across article media, attachments, profile avatars, and footer social links. |
| Unverified Google OAuth Email & Privilege Window | `server/routes/auth.ts` | 305 | Google Sign-In matched accounts by email without checking `email_verified` and promoted the first Google sign-in visitor to `SUPER_ADMIN` if setup had not run yet. | High | Fixed | Rejected unverified email tokens (`decoded.email_verified === false`) and restricted new Google sign-ins to `REPORTER`, keeping initial admin setup exclusively on `/api/auth/bootstrap-admin`. |
| Route Parameter & Staff Privilege Checks | `server/routes/admin.ts` | 1190 | Non-numeric route IDs caused database cast errors (500), and staff updates lacked strict hierarchy guards against self-deactivation or ordinary admins modifying other admins. | Medium | Fixed | Added `parsePositiveInt` checks across all `:id` routes and restricted `ADMIN` changes, `SUPER_ADMIN` targets, and self-deactivation with session revocation and audit logging. |
| Production Session Secret Configuration | `server/lib/security.ts` | 20 | If `SESSION_SECRET` is omitted from environment variables, the server generates an ephemeral in-memory secret at startup that invalidates sessions across restarts. | Medium | Needs Follow-Up | Documented `SESSION_SECRET` in `.env.example`; operators must configure a persistent random secret in deployment secrets before going live. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| SQL Query Safety | `server/routes/*.ts` | All queries use Drizzle ORM parameterized builders with validated integer IDs and explicit status allow-lists. |
| Password & Session Security | `server/lib/security.ts` | Uses per-user random salts with `scryptSync` and timing-safe verification; sessions are HMAC-SHA256 signed cookies (`HttpOnly`, `SameSite=None` in cross-origin preview / `Lax` otherwise) checked against `sessionVersion`. |
| CSRF Protection | `server.ts` | Enforces `X-Requested-With: XMLHttpRequest` or same-host `Origin` verification on all cookie-authenticated state-changing requests. |
| Public QR Privacy Boundary | `server/routes/public.ts` | `/api/verify/:token` returns only public accreditation fields and conditionally omits suspension descriptions unless explicitly marked public; `email`, `mobile`, `nidNumber`, `address`, `supportingDocs`, and `privateAdminNotes` are never returned. |
| Audit Log Integrity | `server/routes/admin.ts` | Exposes only read-only `GET /api/admin/audit-logs` (restricted to `SUPER_ADMIN` and `ADMIN`); no update or delete endpoints exist. |

## PoC Verification

### Editor Privilege Escalation to Admin Endpoints
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Role Check |
| Impact | High |
| Affected File | `server/routes/admin.ts:47` |
| Test Scenario | Authenticated `EDITOR` sends `GET /api/admin/overview`, `GET /api/admin/audit-logs`, `GET /api/admin/settings`, and `GET /api/admin/contact-messages`. |

#### How It Was Fixed
Restricted admin-only endpoints with `requireRoles('SUPER_ADMIN', 'ADMIN')` and `requirePermission('manage_settings')` instead of relying only on the router-wide role check that included `EDITOR`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `EDITOR` token arrives at `/api/admin/overview` and `/api/admin/audit-logs` | Passes `requireAuth` and router base role check |
| 2 | Route-level `requireRoles('SUPER_ADMIN', 'ADMIN')` evaluates `req.authUser.role` (`EDITOR`) | Rejects request with HTTP `403` |
| 3 | Final result (`GET /api/admin/news` still returns `200` for `EDITOR`) | **Handled Safely** |

#### Conclusion
**Fix Verified** - `EDITOR` accounts are blocked (`403`) from all administrative overview, audit log, reporter, user, settings, and contact-message routes while keeping editorial queue access.

### Spoofed Binary File Upload Bypass
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unvalidated File Upload Content |
| Impact | High |
| Affected File | `server/routes/auth.ts:392` |
| Test Scenario | Client uploads `evil.png` containing `<html><script>alert(1)</script></html>` with spoofed `Content-Type: image/png` to `/api/register/upload`. |

#### How It Was Fixed
Added `verifyMagicBytes(file.buffer, file.mimetype)` after Multer parsing to inspect leading binary file signatures before storing media records in PostgreSQL.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `POST /api/register/upload` receives multipart payload with `image/png` header | Passes MIME allow-list check |
| 2 | `verifyMagicBytes` checks first 8 bytes against PNG signature (`89 50 4E 47 0D 0A 1A 0A`) | Signature mismatch returns `false` |
| 3 | Handler aborts before DB insert and responds with HTTP `400` | **Handled Safely** |

#### Conclusion
**Fix Verified** - Spoofed uploads are rejected at `400` prior to database persistence, while verified PNG/PDF files succeed (`201`).

### Stale Session Access After Suspension or Staff Deactivation
#### Summary
| Field | Value |
|---|---|
| Issue Type | Stale Session Token Retention |
| Impact | High |
| Affected File | `server/routes/admin.ts:609` |
| Test Scenario | Active reporter receives `TEMPORARILY_SUSPENDED` or `SUSPENDED` status, then replays previously issued JWT against `/api/reporter/dashboard` and `/api/media/:publicId`. |

#### How It Was Fixed
Incremented `users.session_version` via `revokeReporterSessions` on temporary suspension, permanent suspension, rejection, and staff deactivation, and enforced `user.sessionVersion === payload.sv` inside both `requireAuth` and `/api/media/:publicId`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Admin sets reporter status to `TEMPORARILY_SUSPENDED` | `session_version` increments in `users` table |
| 2 | Previously issued JWT (`sv: 1`) calls `/api/reporter/dashboard` and private `/api/media/:publicId` | `user.sessionVersion !== payload.sv` triggers |
| 3 | Middleware and media route immediately reject request with HTTP `401` | **Handled Safely** |

#### Conclusion
**Fix Verified** - Suspended reporters and deactivated staff lose access immediately across both API endpoints and private document downloads.

### Private Supporting Document Cross-Account Access
#### Summary
| Field | Value |
|---|---|
| Issue Type | Broken Object-Level Access Control |
| Impact | High |
| Affected File | `server/routes/auth.ts:705` |
| Test Scenario | Unauthenticated caller or a second reporter requests another applicant's private PDF via `GET /api/media/:publicId`. |

#### How It Was Fixed
Claimed `media_files.uploaded_by` ownership when `/api/auth/register` finalizes registration, and verified session authentication plus `file.uploadedBy === user.id || isAdmin` before streaming `PRIVATE_DOC` files.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `GET /api/media/:publicId` validates UUID format and inspects `file.category === 'PRIVATE_DOC'` | Enters authenticated ownership gate |
| 2 | Checks `extractTokenFromRequest`, `sessionVersion`, and `file.uploadedBy === user.id` | Returns `401` if unauthenticated, `403` for other reporters, `200` for owner or `ADMIN`/`SUPER_ADMIN` |
| 3 | Final result | **Handled Safely** |

#### Conclusion
**Fix Verified** - Private documents are strictly isolated to the owning applicant and authorized administrators.
