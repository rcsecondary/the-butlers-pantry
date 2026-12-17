---
title: "The Butler's Pantry"
description: "Release milestones and review guide for the meal planner."
---

## The Butler's Pantry | Release tracker

Local release candidate ready for review. Open the
[task checklist](.copilot-tracking/plans/2026-12-15/pantry-plan.md#phase-checklist)
for requirements, dependencies and test cases.

## What a successful week looks like

On Sunday, choose dinners under 30 minutes without deep frying. Pick a bowl recipe for four,
scale it to two and see a recommendation that reuses spinach. Add both to the week.
At the store, see one spinach total, check it off and add dish soap. Move dinner to next
week and see both lists update without losing the soap.

## Milestones

* [x] Owner authorized local-first implementation on 2026-12-15.
* [x] P01: Cook from the starter library or a personal recipe. Close the tab and return to it.
* [x] P02: Complete the Sunday scenario at phone width. Restore a backup in a new browser.
* [x] P03: Release candidate. Import a supported recipe, export the calendar and use a saved list offline.
* [ ] Publication: Confirm repository, Pages eligibility and target URL separately before deploying.

Update milestones when their linked tasks pass. Keep detailed checks in the plan only.
During implementation, record the active task, blockers, verification results and next task in the changes record.

## The Butler (local beta)

Under Settings > Cooking style, pick a preset and adjust its priorities.
Select Plan with The Butler below the Meal planner heading to draft this
week or next. Back to planner returns to the overview. Choose days, meals
and a time limit, then lock, swap or remove suggestions before accepting.
Draft meals show compact recipe photos when available.
Review replacements before saving. Only matching dates and meal slots in
the final draft replace existing dishes, including sides. Other meals and
Any day entries stay unchanged. Undo restores the previous plan.
Only recipes with matching meal labels qualify. Storage tips are estimates
based on ingredient names, not guarantees. With shortcuts on, drafts favor
recipes that can use microwave pouches or canned pulses, especially for
quick meals and pantry staples. Check package yields and directions.
Check a shortcut to update the grocery preview and the planned dish's
ingredients and instructions. The library recipe stays unchanged. Adapted
dishes omit original nutrition figures. Times are original estimates.
Tips without a checkbox are suggestions only.

The beta lives in `src/features/butler` with entry points in `src/app/main.tsx`.
Reset style clears the separate `pantry:butler:style:v1` browser preference.
Drafts disappear on navigation. Switch back to the release branch or revert
the feature commit to remove the beta. Accepted meals remain ordinary
planner entries without any schema migration.

## Beyond the first release

1. Add optional accounts and sync first if people plan on a laptop and shop on a phone.
   Until then, use backup transfer, not automatic sync.
2. Expand URL import through a permitted server-side integration. Keep manual entry available.
3. Add nutrition comparisons once ingredient matches and serving data are trustworthy.
4. Defer store catalogs and live stock. Shopping now estimates whole packages for
   recognized ingredients using common sizes, not store-specific products.
5. Defer a local language model until a measured need outweighs device cost.

Only use external services with an ongoing free tier. No trial signups, expiring credits
as a dependency or automatic paid upgrades.

## Run and verify

The recipe book has 179 adaptations, including 12 breakfast choices, 30 sides
and 20 slow cooker dishes. Search for Crockpot, Crock-Pot or slow cooker, or
choose Slow cooker in the cooking methods. No specialty equipment excludes them.
Overnight breakfasts include chilling time in prep so they stay out of the
30-minute filter. Waffles require a waffle iron.
Filter by Sides, or open a main and select optional sides before adding it to the week.
Pairings consider flavor, prep and cooking time, and competing equipment. They
respect ingredient and method exclusions. Each side gets the same serving count
and meal slot as the main, with its own editable entry and grocery quantities.
Sides are a recipe category, not a fourth daily meal slot.
Quick selects explicitly tagged meals (30 minutes or less including prep).
Recommended puts unplanned recipes first after applying filters. It favors
the closest household size, then ingredient reuse, personal ratings and
favorites, with alphabetical ties. Planning updates badges immediately.
Change filters, sort or week, or reopen Recipes to refresh recommendations.
Use Filters to set a minimum serving count or publisher rating.
Choose No rating for personal and imported recipes without a publisher score.
Cards show cooking times and the original yield below the title, followed by the method,
meal types, warnings and weekly planning notes. Publisher ratings and links
sit just above the recipe actions.

Open Cooking instructions in the meal slot header to see every dish on that
date in that meal slot. Any day entries open separately. Each dish uses its
planned servings. Ingredient and step checks and manually started timers
resume locally after refresh. On phones, tap Ingredients to expand the list.
Finish cooking asks before clearing checks and stopping the timer for that dish.
Cancel to keep cooking without losing progress. Timers are
in-app countdowns, not background alarms. Settings > Everyday preferences
lets you preview nine timer sounds and set the volume.
The alphabetized list includes Beep, Bell, Chime, Harp, Kalimba, Kitchen timer,
Marimba, Music box and Wind chimes. Kitchen timer is the default when no sound
has been saved; existing sound choices are kept. It plays two groups of four
classic digital beeps, with a pause between groups.
Mute sits beside the volume slider, disabling and graying it out while preserving
your chosen sound and volume,
including after saving and reloading. Previously saved Mute choices remain silent.
Soft attacks and decays avoid abrupt clicks,
and normalized sine-wave harmonics keep the tones mellow rather than buzzy.
Keep the app open and device sound on. Keep screen awake requires device support.

Today opens by default. Change Start page in Settings > Everyday preferences
to open Recipes instead. Direct links still open their destination.
Today shows the local day's menu, tomorrow and scheduled meals through the
next six days, even across week boundaries. Select a date to plan that day.
Any day dishes and remaining shopping items belong to the current week.
Shopping is a compact readiness card beside the Today heading on desktop,
and immediately below the heading on phones. It shows only the number of items
left, completion or empty-list status, and a link to the full list.
There is no shopping-item preview or progress bar.
Today's meals follow, with Coming up directly underneath rather than in a sidebar.
Meal cards and upcoming-day summaries use responsive grids on wider screens
and stack in the same reading and keyboard order on phones.
The shopping card stays visible when everything is checked off, celebrating with
"All done!" instead of disappearing. An empty list has a neutral status,
not a completion claim. Open shopping list always opens the current
week, even if you were browsing a different week elsewhere.
Household size affects recommendations only. Start at the original yield
and change servings manually. Scaling adjusts recognized ingredient amounts, not
cooking times, equipment or quantities written into directions.
Personal recipe notes and ratings are separate from publisher information.
Use Undo before the notification expires or the next save replaces it.
Compact save, clipboard and screen-awake notices float above the bottom navigation.
The thin bar shows time remaining unless reduced motion is enabled. Keyboard
focus keeps actions available. Copying a link does not replace Undo.
Start shopping groups remaining items by aisle and moves checked items to
Completed. Finish shopping returns to the regular list without clearing checks.

Meal types and quick filters use compact rows with inline labels on wide
screens. Buttons wrap on smaller screens without hiding any options.
In advanced filters, Ingredients and Cooking methods sit above their smaller
Include and Exclude labels at every screen width.
On phones, open Filters for meal types and quick filters. On larger screens,
quick filters stay visible below the meal-type buttons, ordered as Favorites,
30 min or less, No specialty equipment, No cook, Big Batch and No pork.
No pork screens recipe and suggested side ingredients for common pork products
and unspecified sausages. It recognizes alternatives such as turkey bacon.
Check product labels for ingredients the recipe does not specify.
Search and Filters share the top row. Advanced filters expand directly beneath
that row, before meal type and quick filters, in the same keyboard order.
Filters turns solid green with a close icon while open. When collapsed, an
outline and count badge indicate that advanced settings still apply.
The panel groups ingredients and cooking methods, with one cook-time input
instead of preset buttons. Include and Exclude use multiselect dropdowns with
all available options in alphabetical order. No typing is required, and selected
terms remain visible when a dropdown is closed.
Done closes the panel and returns focus to Filters without clearing selections.
Clear preserves search, meal type and the other quick switches;
it also clears No cook because that switch shares the cook-time setting.
Big Batch finds recipes that make at least eight servings before scaling,
including personal and imported recipes. Planner portions do not change the tag.
Both groups have matching headings and spacing, with a divider between them.
The 30-minute button's tooltip clarifies that its limit includes prep and cooking.
Favorites uses your saved hearts. No specialty equipment excludes recipes tagged
as requiring it. No cook shares
the Max cook minutes setting at zero, so both controls stay in sync.
Combine it with a meal type or other filters. Max cook minutes counts only cooking.
The editor infers Quick when prep and cooking times are both known and total
30 minutes or less. Missing times do not imply zero.
Choose cooking methods and equipment from searchable multiselects.
Specialty equipment is detected using the same categories as recipe cards.
Nutrition is read-only: imported values are retained while ingredients and
serving yield stay unchanged; otherwise it shows Not available.
The app does not estimate nutrition from ingredient text.
Use Add ingredient for each item. Choose a suggestion or enter a custom name.
Names save in lowercase. Units default to common measurements from the recipe
book and can be overridden. Choose As needed for unmeasured items.
Use Add step for each instruction. Step numbers update when you remove a row
and are not part of the saved text. Rows stay compact, and step fields grow
vertically without allowing horizontal resizing.
At least one ingredient and one nonblank step are required. Source is optional.
Set one or more types when creating or importing recipes. An active meal filter
prefills the matching planner slot, without assigning a day.

Choose ingredients and methods from the dropdown checkboxes. Options come from
the active recipe library, including personal recipes. The app recognizes common
aliases such as scallion and green onion. Exclusions are not an allergy check.

Each original had at least 100 ratings
and a reader score of 4.5/5 or higher on 2026-12-15. Ratings are snapshots, not live.
Select the publisher and rating to open the original recipe. Cards show time
and servings beneath the title, specialty equipment beside the cooking method,
and a count of ingredients shared with other meals in the selected week.
Instructions, quantities and timing may differ in the app. Cards, planner and cooking
views load the photo from the original recipe's metadata directly from the publisher's
image hosts. Use the original URL when it provides more pixels than the thumbnail.
Detail views avoid enlarging small originals. Photos require connectivity and are
never replaced by stock images.

Weeks start on Sunday by default. Choose any weekday in Settings. Changing the
start day keeps meal dates fixed and resets recipe grocery checks.
Enable Breakfast, Lunch, or Dinner in Settings. Keep at least one enabled.
Disabling a slot asks for confirmation before removing current and future
meals, including Any day meals. Completed weeks are read-only.
Open a past week and select Copy to week to reuse a meal. Pick any date in
the destination week. The copy keeps the recipe and planned servings under
Any day. Choose another slot if the original is no longer enabled.
The planner shows four weeks at once, starting with the selected week.
Previous week and Next week move that window one week at a time, using the
same controls as Recipes, Shopping and the detailed week view.
The week navigator sits above the page title on Recipes, Planner and Shopping.
This week occupies the same space
whether it is a current-week badge or a return button, so navigation does not jump.
Each week lists meals by date, then
Breakfast, Lunch, and Dinner. Any day meals appear last.
Select a day in the calendar to jump to its meals. Numbers count dishes, so
a main and a side fill one slot. Expand Meal list to see recipes in cooking order.
Select View week to see all seven days,
even when the week is empty. Each meal slot has its own full-width row.
Cooking instructions open separately with the planned serving size.
Meal cards share one visual style. Labels indicate the meal slot and day, not card colors.
The app caches Fraunces and DM Sans alongside the interface for offline use.

On phones, the header includes extra top breathing room and respects iOS safe-area
insets. Confirm the clearance on a physical notched iPhone, including home-screen mode;
desktop browser emulation cannot reproduce every Safari blur treatment.

Ingredients and directions appear side by side when a dish has enough room.
On narrower screens, collapse Ingredients to bring the steps into view.

The top-right Share icon on a built-in recipe card or its instructions
shares the original recipe, not your plan or serving adjustments.
It requests the device share sheet where supported (normally over HTTPS).
Without it, phones offer Messages, Email and Copy link. Desktop browsers
without native sharing copy the link. Failed copies show a selectable URL.
Cancelling the share sheet does not report an error.
Personal recipes and copies remain local and have no Share button.
Recipients open the recipe in the app and can add it to their selected week.
Unknown recipe links show an explicit unavailable message without changing data.

GitHub Pages serves build-generated recipe preview pages under `share/<recipe-id>/`.
Their initial HTML includes recipe titles, timing, servings, publisher attribution and
Open Graph images from existing publisher photo URLs, with the app icon as the fallback
when no photo is supplied. Browsers redirect into the app; the page also has an open link
for browsers with JavaScript disabled. These pages need connectivity and are excluded
from the offline app cache and navigation fallback. Preview appearance depends on the
messaging app, its cached metadata and access to publisher images.
The canonical deployment URL is set in `vite.config.ts`; update it when moving hosts.
Each day shows your configured meal slots. Select Add to search the recipe book or
assign an Any day meal without duplicating it. Add another keeps the existing meal.
Open Edit meal to change servings, reschedule, repeat, or remove a meal.
Selecting a different meal slot saves the form immediately. The card moves
to that slot on the selected date, or stays in Any day if the date is blank.
Each occupied slot groups its dishes inside one card. Dragging is off by default.
Enable drag and drop to drag a dish by its photo, title or card background onto
a slot, onto a day without changing its meal type, or back to Any day.
Use Add to plan to choose a week, day, slot, servings and optional sides.
Leave Any day selected for flexible meals. Shopping includes all selected meals.
Assign a day in the planner to include a meal in a calendar export. Shopping rows show
two distinct meal names and a count for any others.
Shopping uses the same aliases as recipe search and checks product form before
the base ingredient. For example, garlic goes in Produce and garlic powder in
Pantry. Unrecognized products appear under Other. These groups work offline
and do not represent a specific store's layout.
Shopping groups equivalent ingredients under one checkbox, including common
aliases, preparation wording and repeated unmeasured items. Compatible weights
and volumes combine before rounding to packages. Each recipe ingredient shows
`Needed:` below its name. Green counts show whole items or retail packages only.
For example, 1 egg and 8 large eggs need one 12-egg pack.
The list uses kitchen fractions for counts and spoon measures, cups for
common larger volumes, and rounded metric totals otherwise. Display rounding
never affects purchase counts or saved checks.
Cooking ingredient lists use the same kitchen fractions. Small cup and
tablespoon amounts switch to smaller spoons. Metric amounts show at most
two decimal places. The ≈ symbol marks rounded amounts.
Egg whites and yolks stay separate. Shopping leads with whole-package buying
estimates where a compatible size is known,
such as two 12-egg packs for 13 eggs or one 500 ml bottle for 12 tbsp olive oil.
Required recipe amounts remain underneath. Sizes are estimates to check in store.
Proteins include chicken cuts, ground meats, steaks, fish fillets, shrimp, tofu
and dry lentils. Counted cuts use piece-based packs; weighed cuts use weight-based
packs. Dry rice uses 500 g bags; cooked rice uses 250 g ready-cooked pouches.
Known products use estimated weights (marked `≈`), for example 160 g per cup
of corn kernels and 113 g per cup of shredded cheddar. Package sizes are
estimates, not store inventory. Unspecified amounts show "As needed".
Unknown products and incompatible units keep the recipe amounts with a
neutral prompt instead of a guessed package count. Checkmarks track the original
requirements, not the rounded package estimates.

Use Node.js 24 and `npm ci` for a fresh checkout. Run `npm run dev` for development.
For offline testing, run `npm run build` then `npm run preview`. Open the printed
URL under `/the-butlers-pantry/` and open Settings. In About, wait for "Ready
offline" on the first visit. About also shows the version from `package.json`,
the personal-use notice, recipe credits, storage details and a manual update check. Save errors and
available updates still appear above the main view.
Bookmarks and browser tabs use the pantry cloche icon. Apple home-screen
shortcuts use a 180px touch icon, while the install manifest provides 192px
and maskable 512px icons. Icon assets are cached for offline use.
The header uses a tightly cropped forest-green cloche on a transparent background,
with its base aligned to the title's baseline, not its descenders.
The dome-to-handle junction sits near the capital-letter tops, with the handle
and leaves extending above the text,
while favicons and home-screen icons keep their green tile. Icon links use
Vite's public-asset paths so the base path is applied once in development and production.
The previous citrus-and-leaf logo is
preserved in `public/logo-original.svg`.

The shared HTML page asks search engines not to index the app with `noindex`.
This does not restrict access to a public deployment.
Development and preview ports have separate browser storage. Transfer via Settings.

Run `npm run lint`, `npm test`, `npm run build`, `npx playwright install chromium --only-shell`
and `npm run e2e` before release. CI checks the app and prepares a Pages artifact.
Successful runs on `main` deploy to GitHub Pages; pull requests only run checks.
For each new release, bump the package version and prepend one matching entry
to [src/releases.json](src/releases.json). Group related changes into a few
short bullets about what users can do or see. The build checks the current
version and rejects duplicate or empty entries. Settings > About > View
changelog shows the notes bundled with the deployed app, not commit history.
Rebuilding the same version does not create another entry.
In the public repository's Settings > Pages, select GitHub Actions as the source.
The hosted app lives at `https://rcsecondary.github.io/the-butlers-pantry/`.
Pantry data stays in each browser; hosting does not add account sync.
The Microsoft managed-user repository is retained separately and cannot host
a user-owned Pages site.
The focus-highlight browser checks cover representative controls across recipes,
filters, shopping, settings, planner, cooking and dialogs at phone and desktop
widths, forced colors and 200% CSS zoom. They check focus visibility, neighboring
control overlap, clipping and obstruction. Repeated recipe cards share one sample.
Selected chips retain a separate keyboard outline. The weekly calendar fits
all seven days without horizontal scrolling.
These checks do not constitute a complete accessibility conformance assessment.
If a release fails, export a local backup, restore the last schema-compatible build at the
same origin and path, accept the update and verify the list before restoring any backup.
