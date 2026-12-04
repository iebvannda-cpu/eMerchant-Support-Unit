# Firestore Security Specification — eMerchant Support & Operations Control Workspace

## 1. Data Invariants

1. **Workspace Master Gate**: Every operational record (`merchants`, `makerCheckerRequests`, `auditLogs`, `onboardingItems`, `velocityAlerts`, `supportTickets`, `projects`, `kpiUnits`) belongs to a parent `/workspaces/{workspaceId}` document whose `ownerId` matches `request.auth.uid` (or a verified admin).
2. **Identity Integrity**: Every document created by an operator must bind `ownerId == request.auth.uid` and `workspaceId == workspaceId` with immutable `ownerId`, `workspaceId`, and `createdAt` fields after creation.
3. **Email Verification Mandate**: All reads and writes require `request.auth != null && request.auth.token.email_verified == true`.
4. **PII Isolation**: User email addresses are isolated in `/users/{userId}/private/{docId}` and never placed in public `/users/{userId}` records. Merchant banking/contact PII records are readable only by the workspace owner or verified admin.
5. **Temporal Integrity**: `createdAt` on create and `updatedAt` on update must strictly equal `request.time`.
6. **Terminal State Locking**:
   - `makerCheckerRequests` cannot transition away from `Approved` or `Rejected` once decided (unless overridden by `isAdmin()`).
   - `supportTickets` cannot mutate once `status == 'Resolved'` (unless overridden by `isAdmin()`).
   - `auditLogs` are strictly append-only (`update` and `delete` denied).
7. **Schema & Boundary Synchronicity**: Every string field enforces `.size()` bounds matching `firebase-blueprint.json`, every document ID matches `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), and every create enforces `keys().hasAll(...) && keys().hasOnly(...)`.

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Attack Vector | Target Collection | Malicious Payload / Condition | Expected Result |
|---|---------------|-------------------|-------------------------------|-----------------|
| 1 | Unverified Email Spoof | `/workspaces/{uid}` | `request.auth.token.email = "ieb.vannda@gmail.com"`, `email_verified = false` | `PERMISSION_DENIED` |
| 2 | Self-Assigned Admin Role | `/users/{uid}` | `{ uid, displayName: "Attacker", role: "admin", createdAt, updatedAt }` by non-admin | `PERMISSION_DENIED` |
| 3 | Ghost / Shadow Field Injection | `/workspaces/{uid}/merchants/{id}` | Valid merchant + `{ isVerified: true, adminOverride: true }` | `PERMISSION_DENIED` |
| 4 | Identity Spoofing (`ownerId`) | `/workspaces/{uid}/merchants/{id}` | `ownerId: "victim-uid"` while authenticated as `"attacker-uid"` | `PERMISSION_DENIED` |
| 5 | ID Poisoning (>128 chars / path traversal) | `/workspaces/{uid}/projects/../../evil` | `projectId` fails `isValidId()` regex or exceeds 128 chars | `PERMISSION_DENIED` |
| 6 | Denial-of-Wallet Oversized String | `/workspaces/{uid}/merchants/{id}` | `merchant_name_en` with 10,000 characters (`> 200`) | `PERMISSION_DENIED` |
| 7 | Client-Forged Timestamp | `/workspaces/{uid}/merchants/{id}` | `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` | `PERMISSION_DENIED` |
| 8 | Cross-Workspace Orphaned Write | `/workspaces/other-uid/merchants/{id}` | Authenticated as `attacker-uid`, writing to `other-uid` workspace | `PERMISSION_DENIED` |
| 9 | Immutable `ownerId` / `createdAt` Tampering | `/workspaces/{uid}/merchants/{id}` | Update changing `ownerId` or `createdAt` | `PERMISSION_DENIED` |
| 10 | Terminal State Reversal (Maker-Checker) | `/workspaces/{uid}/makerCheckerRequests/{id}` | Non-admin update changing `status: "Approved"` back to `"Pending"` | `PERMISSION_DENIED` |
| 11 | Audit Log Tampering / Deletion | `/workspaces/{uid}/auditLogs/{id}` | Any `update` or `delete` on an audit log document | `PERMISSION_DENIED` |
| 12 | Unscoped List Query Scraping | `/workspaces/{uid}/merchants` | `list` query without `where("ownerId", "==", auth.uid)` | `PERMISSION_DENIED` |
