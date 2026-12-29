# A single daily home

The owner's 2026-11-29 request replaces the separate sample-heavy Overview with one **Today** destination. `/overview` redirects to `/#progress`, preserving bookmarks while removing the duplicate sidebar/mobile/search destination.

## What appears

- Daily totals come from saved tasks: outstanding, due today, overdue, and currently completed today. Loading/error values remain unknown instead of zero.
- Quick capture, focus, optional planning, habit logging, reminders, task radar, shortcuts and layout controls retain their existing behavior.
- **Close out the day** summarizes tasks finished on the local day, habit targets met, separate Just track activity and today’s saved journal status. Expand completed work or tomorrow’s deadlines. Timed tasks come first in time order, followed by date-only tasks. A reflection prompt responds to the day using loaded account data. It does not read journal text, call a model, move tasks or create entries.
- The **Your progress** section brings together active projects, personal goals and the last seven days of task completions and habit targets reached. Missing data is separate from an empty account. No history is manufactured for unlogged days. Weekly counts describe surviving records, not a historical ledger.
- Progress cards can be hidden through Customize Today. Older layout preferences remain compatible, and the progress anchor remains reachable even when hidden. Statistics and Weekly review remain dedicated deeper views.

## Removed demo behavior

Removed the personal demo schedules, events, projects, notifications, profile, chat transcripts and canned assistant responses, including their data factories and unused UI/store models/actions. Existing saved tasks, habits, projects, goals, journal data and Inbox records are untouched. Test fixtures and actual puzzle content remain test/game content. The source-backed Discover catalog is retained; it is separate from the invented personal events that previously appeared on Overview and in global search.

Search now includes saved goals rather than the legacy event examples. The account menu and Settings use the existing signed-in-email hook. Settings displays the device's time zone instead of the demo time zone. There is no profile-save button that pretends to persist an in-memory edit. The unconnected assistant is removed from navigation; its bookmarked route explains availability and links back to Today without accepting messages.

## Verification

Synthetic home tests cover empty/populated/unavailable account data, retained daily controls, actual completion totals, legacy routing, layout compatibility, account display and the absence of demo factories from application source. All preview records are invented and generated only by an explicitly enabled test harness; no personal records or credentials are read.

Validation on 2026-11-29: 856 tests across 102 suites passed, and the normal Turbopack production build passed, including TypeScript. Styled synthetic previews were inspected at desktop width and 320px width. The narrow summary-label issue found during inspection was fixed and rechecked; empty and unavailable states had no horizontal page overflow. These are static rendered layout checks, not authenticated interaction or physical-phone tests. The temporary loopback preview server was stopped after verification.

The implementation lives in the managed `real-data-home` worktree based on the deployed goals release, preserving the older checkout's unfinished privacy changes. This change does not modify database schema or connect an AI service. The owner authorized commit and deployment on 2026-11-29; signed-in and physical-phone acceptance remain owner checks.
