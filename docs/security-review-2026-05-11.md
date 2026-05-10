# 2026-05-11 Security Review Follow-up

## Scope

- API key exposure and tracked environment files
- Public API authentication and authorization boundaries
- Chat file upload and signed URL access
- Task assignment authorization
- Raw database error leakage in API responses
- Type, lint, test, and production build gates

## Findings and Fixes

- Fixed `/api/chat/files/[...path]` so signed chat file URLs require a `chat/{groupId}/...` path and verified membership in that group before issuing a signed URL.
- Fixed task assignment membership lookup to use the task `chat_group_id` instead of incorrectly comparing `group_members.group_id` to the task id.
- Removed raw database error details from selected API 500 responses:
  - Agent registration
  - Admin agent update
  - Task template create/delete
  - Task progress update
  - Task assignment
- Confirmed `.env.local` and `docs/keys-and-db.md` are not tracked by Git. Only placeholder example files are tracked.

## Verification

- `npm run typecheck` passed.
- `npm run lint` passed.
- `npm test` passed: 30 files, 344 tests.
- `npm run build` passed.

## Notes

- `docs/progress.md` and `docs/project-state.md` display as mojibake in the current PowerShell session. I avoided editing them directly to prevent expanding the encoding damage.
- Remaining `error.message` search hits are mostly internal throws/logging/workflow result objects. The public API response leaks found in this pass were addressed.
