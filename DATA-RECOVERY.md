# The Butler's Pantry: data storage and recovery

Discussion saved December 15, 2026. The recommendations below are for later
review, not approved changes. See the [project roadmap](./ROADMAP.md) for
the current app workflow.

**The main risk is having only one copy.** The app saves the pantry in
IndexedDB in the current browser profile. GitHub Pages can serve the app,
but it does not store each user's pantry. Clearing cached images and files
normally leaves IndexedDB alone. Clearing site data can erase it.

## Protect a pantry today

1. Open **Settings > Local backup > Export backup**. Confirm that `pantry.json`
   downloaded. Give it a dated name so you can keep previous versions.
2. Store a private copy outside the browser. Keep it off the device as well
   if you want protection against device loss. Do not put it in the public site.
3. Repeat after important changes and before clearing site data, changing
   browsers, moving devices or changing the app's domain.
4. To recover, open **Settings > Local backup > Restore backup**, select the
   file and confirm replacement. Export any existing pantry first. A restore
   replaces the profile rather than merging it.

To check a backup without disturbing the original, restore it in a separate
browser profile. Verify a scheduled meal, an **Any day** meal, a personal
recipe, favorites and shopping checks. Only changes captured in the file
can be recovered.

## What survives today

| Event | Expected outcome for successfully saved data |
| --- | --- |
| Refresh, browser restart, device restart or loss of connectivity | Local data remains available in the same browser profile. |
| Clear cached images and files only | The pantry normally remains. Offline app files may need to download again. |
| App update at the same origin | Data normally remains, provided the app can read its format. |
| Change browser, profile, device, protocol, host or port | The new location cannot automatically access the original pantry. |
| End a private browsing session | The browser generally discards that session's data. |
| Browser reclaims storage under pressure | The browser may evict local data. |
| Clear site data, delete the profile or lose the device | Recovery requires a surviving copy elsewhere. |

### Existing safeguards

* [Profile storage](./src/storage/profile.ts) validates data on read and write.
  It rejects stale-tab writes within the same transaction and does not replace
  an unreadable profile with defaults.
* [App save handling](./src/app/main.tsx) automatically saves changes and
  reports failed writes. A failed save is not durable.
* [Planned entries](./src/domain/model.ts) retain recipe snapshots so later
  recipe edits do not rewrite meal history. Those snapshots share the same
  database and cannot recover a deleted profile.
* [Backup controls](./src/features/Shopping.tsx) export the full profile and
  validate an incoming backup before offering replacement.

## Recommended improvements, in order

Keep the app local-first. The first three phases need no external service.
Only the last two require a provider. None of these phases is implemented
as part of this note.

### 1. Make local saves and storage limits visible

* Check `navigator.storage.persisted()` and request `navigator.storage.persist()`
  where supported. Report granted, denied and unavailable states accurately.
  A grant reduces eviction risk but cannot prevent deliberate deletion.
* Use `navigator.storage.estimate()` to warn when space is tight. Show the last
  successful save and distinguish saving, saved and failed states. Offer a
  retry or export when saving fails.

### 2. Add recovery history and improve external backups

* Consider keeping five daily and four weekly snapshots, plus a checkpoint
  before a restore, migration or destructive bulk edit. Create snapshots when
  the app runs and data changes. Limit retention to available space.
* Show dates and meal counts. Validate a snapshot before restoring it and
  preserve the current state first. Local history helps undo mistakes but
  disappears with site data.
* Add timestamped exports, format versions, migration support, integrity
  checks and a preview of what a restore will replace. Offer restore when
  the pantry is empty.
* Remind users after meaningful changes. Distinguish the last export request
  from a verified backup: starting a download does not prove the file survived.
* Optionally support a user-selected file in a synchronized folder such as
  OneDrive or Google Drive. Keep ordinary downloads available because browser
  permissions and mobile support vary.

### 3. Prepare storage for future synchronization

Keep recipe and planner behavior separate from storage providers. Retain
IndexedDB for immediate offline saves. Define stable record IDs, validated
schema migrations and revision tracking before adding a remote store.
Test failed migrations and recovery using older backups.

### 4. Offer optional accounts

Guests should retain recipes, planning, shopping, favorites, offline access,
local history and file backups without signing in. Offer to transfer guest
data explicitly when creating an account. If the account already has data,
preview both copies before merging or replacing anything.

Keep GitHub Pages for hosting. Compare Supabase (PostgreSQL, the initial
preference for related records), Firebase (Firestore) and Appwrite (managed
database). No provider is selected. Require an ongoing free option without
a trial or mandatory subscription. Recheck quotas, inactivity policies,
backup retention, export options and signup requirements before deciding.

### 5. Synchronize changes and support remote recovery

Queue offline edits locally, retry on reconnect and show the last successful
sync separately from local save status. Resolve conflicting edits without
silently overwriting either copy. Never treat a newly empty browser as an
instruction to delete the remote pantry.

After a device change or site-data clear, signing in should restore the last
successfully synchronized version. Unsynced edits still require a surviving
local copy or export. Keep version history and independent exports because
sync can propagate accidental deletions too.

## Suggested user experience

In **Settings > Data & Recovery**, show storage location, persistence status,
last local save, last export and, if signed in, pending changes and last sync.
Offer **Export backup**, **Restore backup** and **View recovery history**.
After a guest starts personalizing the pantry, offer a dismissible reminder:

> Your recipes and meal plans are saved in this browser. Download a backup
> before clearing site data or switching devices.

Add a sign-in option only once remote recovery works. Verify recovery in a
fresh browser, offline edits on two devices, conflicting changes, a failed
write and an accidental deletion before promising account-based recovery.

## Keep meal reuse separate from recovery

| Feature | Purpose | Status |
| --- | --- | --- |
| Calendar export (`.ics`) | Show dated meals in a calendar. It omits unscheduled meals and full recipe data. | Available |
| Full backup (`.json`) | Restore the pantry as it was at export time. | Available |
| Named meal plan and weekly JSON export | Reuse or transfer one editable week without replacing the profile. | Proposed |

For reusable plans, start with copying an entire week, then add named templates
and weekly import/export. Preserve recipe snapshots, sides, servings, meal
slots, weekdays and **Any day** assignments. Offer to merge, replace with
confirmation or load unscheduled into a current or future week. Regenerate the
shopping list and keep completed weeks read-only. Editing a copy should not
change the template or the original week. A browser-only template is still
not an independent backup.
