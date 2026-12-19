# SOS alert history: what the team dashboard shows

Applies from migration `20261220_01_sos_history_reconcile` (follow-up to `20261219_01_sos_alert_state`).

| Column | Meaning |
|---|---|
| `dispatch_state` | Outcome of the **latest** recorded attempt (first alert or escalation): `disabled`, `not_configured`, `queue_failed`, `queued`, or `not_attempted`. |
| `last_queued_at` | Time of the latest attempt that **queued** a request. Kept when a later attempt fails. |
| `last_alert_at` | Same as `last_queued_at` (kept for older code). Never set without a queued attempt. |
| `alert_history` | `known`, or `unknown` when the event has no attempt records (it predates alert recording, or the team created it directly). |
| `unverified_alert_at` | For `unknown` events only: the old time that cannot be verified. Never shown as a queued alert. |
| `acknowledged_at`, `acknowledged_by`, `escalations` | Never changed by the migration. |

**Queued is not delivered.** A request id only means the request went to the sender. Delivery and reading are not recorded. A person seeing the alert is shown by acknowledgement ("Seen").

**Dashboard wording:**
- **Latest attempt.** "Alert queued (not proof of delivery)"; "Latest attempt could not be queued"; "Latest attempt: alerts are off / not set up, no alert queued".
- **Earlier queue evidence.** It stays visible after a later failure: "· earlier alert queued HH:MM (not proof of delivery)".
- **Unknown history.** "Alert history unknown (no attempt records)", plus "recorded time …, unverified" when an old time exists.

**Reconciliation.** It is recomputed from `audit_log` (`sos.initial` / `sos.escalate` records), so applying it twice gives the same result.

**Rollback.** `supabase/rollbacks/20261220_01_sos_history_reconcile.down.sql` restores the 20261219_01 queue function. False times that were removed are not restored. Unverifiable old times of unknown events go back to `last_alert_at`, and a re-apply moves them again.

**Tests:**
- `supabase/tests/sos_history_upgrade.sh`: a populated pre-fix database through first apply, apply again, newest-only rollback/re-apply and full rollback/re-apply.
- `tests/repair_h3_check.py`: the dashboard.
- `tests/repair_h3_locale_check.py`: the visitor panel in 6 languages.

Real operator receipt and acknowledgement remain a staging gate.
