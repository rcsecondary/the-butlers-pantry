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
and meal slot as the main, with its own editable Any day entry and grocery quantities.
Sides are a recipe category, not a fourth daily meal slot.
Quick selects explicitly tagged meals (30 minutes or less including prep).
Recipes appear alphabetically in an empty week. When you plan meals, recipes
that reuse more ingredients come first, with alphabetical ties and planned
recipes last. Use Filters to set a minimum serving count or publisher rating.
Choose No rating for personal and imported recipes without a publisher score.
Cards show cooking times and servings below the title, followed by the method,
meal types, warnings and weekly planning notes. Publisher ratings and links
sit just above the recipe actions.

Open Cooking instructions in the meal slot header to see every dish on that
date in that meal slot. Any day entries open separately. Each dish uses its
planned servings. Check ingredients and steps independently while the page
is open. Collapse ingredients to keep directions in view.

Meal types and quick filters use compact rows with inline labels on wide
screens. Buttons wrap on smaller screens without hiding any options.
In advanced filters, Ingredients and Cooking methods sit above their smaller
Include and Exclude labels at every screen width.
Quick filters stay visible below the meal-type buttons, ordered as Favorites,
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
Earlier weeks and Later weeks move between consecutive four-week ranges.
Their tooltips show the destination dates and update as you browse.
The visible date range stays above the list. Back to this week appears when
browsing away from the current week, whose heading is marked This week.
Each week lists meals by date, then
Breakfast, Lunch, and Dinner. Any day meals appear last.
Select a day in the calendar to jump to its meals. Numbers count dishes, so
a main and a side fill one slot. Expand Meal list to see recipes in cooking order.
Select View week to see all seven days,
even when the week is empty. Each meal slot has its own full-width row.
Cooking instructions open separately with the planned serving size.
Meal cards share one visual style. Labels indicate the meal slot and day, not card colors.
The app caches Fraunces and DM Sans alongside the interface for offline use.
Each day shows your configured meal slots. Select Add to search the recipe book or
assign an Any day meal without duplicating it. Add another keeps the existing meal.
Open Edit meal to change servings, reschedule, repeat, or remove a meal.
Selecting a different meal slot saves the form immediately. The card moves
to that slot on the selected date, or stays in Any day if the date is blank.
Each occupied slot groups its dishes inside one card. Dragging is off by default.
Enable drag and drop to drag a dish by its photo, title or card background onto
a slot, onto a day without changing its meal type, or back to Any day.
Use Add to week to fill the planner's Any day section. Shopping includes all selected meals.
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
