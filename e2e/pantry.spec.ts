import { expect, type Page, test } from "@playwright/test";
import { initial } from "../src/domain/model";
import { blank, starters } from "../src/domain/recipes";
import { shift, today, week } from "../src/domain/week";

async function eggRecipes(page: Page, extraIngredients = "") {
	const recipes = ["Oatmeal Pancakes", "Shakshouka", "French Toast"].map(
		(name, i) => ({
			...blank,
			id: name,
			name,
			servings: 4,
			ingredients: `${[1, 5, 4][i]} eggs${i === 1 ? extraIngredients : ""}`,
			steps: "Cook until set.",
			prep: 5,
			cook: 10,
		}),
	);
	await restoreProfile(page, JSON.stringify({ ...initial, recipes }));
	await page.getByRole("link", { name: "Recipes", exact: true }).click();
}

/** Replace the test pantry through Settings and wait for the restore prompt. */
async function restoreProfile(page: Page, profile: string) {
	await page.goto("./#settings");
	const accepted = page
		.waitForEvent("dialog")
		.then((dialog) => dialog.accept());
	await page.getByLabel("Restore backup").evaluate((input, json) => {
		if (!(input instanceof HTMLInputElement))
			throw Error("Expected file input");
		const transfer = new DataTransfer();
		transfer.items.add(
			new File([json], "recipes.json", { type: "application/json" }),
		);
		input.files = transfer.files;
		input.dispatchEvent(new Event("change", { bubbles: true }));
	}, profile);
	await accepted;
	await expect(page.getByRole("status")).toContainText("Local only");
}

test("cooking groups only the same scheduled slot and keeps dish progress separate", async ({
	page,
}) => {
	const date = "2026-12-14";
	const entries = ["Main", "Side", "Dinner", "Tuesday", "Flexible"].map(
		(name, i) => ({
			id: name,
			date: i === 3 ? shift(date, 1) : date,
			slot: i === 2 ? "Dinner" : "Lunch",
			weekOnly: i === 4,
			servings: i === 1 ? 2 : 4,
			recipe: {
				...blank,
				id: name,
				name,
				ingredients: "4 carrots",
				steps: "Slice.\nServe.",
			},
		}),
	);
	await restoreProfile(page, JSON.stringify({ ...initial, entries }));
	await page.goto(`./#week/${date}`);
	const lunch = page.locator(`[data-drop="${date}"] [data-meal-slot="Lunch"]`);
	const cook = lunch.getByRole("link", { name: "Cooking instructions" });
	await expect(cook).toHaveCount(1);
	await expect(lunch.locator("article a")).toHaveCount(0);
	await cook.click();
	const dishes = page.getByRole("article");
	await expect(dishes.locator("h2")).toHaveText(["Main", "Side"]);
	await expect(dishes.last().getByLabel("2 carrots")).toBeVisible();
	await dishes.first().getByLabel("Slice.").check();
	await expect(dishes.first()).toContainText("1 of 2 done");
	await expect(dishes.last()).toContainText("0 of 2 done");
	for (const width of [1280, 320]) {
		await page.setViewportSize({ width, height: 800 });
		const [first, second] = await dishes.evaluateAll((nodes) =>
			nodes.map((node) => node.getBoundingClientRect().top),
		);
		expect(first === second).toBe(width === 1280);
		expect(
			await page.evaluate(() => document.documentElement.scrollWidth),
		).toBeLessThanOrEqual(width);
	}
	await page.getByRole("button", { name: "Side", exact: true }).click();
	await expect(dishes.last().locator("h2")).toBeFocused();
	await expect(dishes.first().getByLabel("Slice.")).toBeChecked();
	await expect(page.getByRole("link", { name: /Back to week/ })).toHaveCSS(
		"text-decoration-line",
		"none",
	);
	await page.goto("./#cook/Flexible");
	await expect(dishes.locator("h2")).toHaveText(["Flexible"]);
});

/** Measure the painted outline against neighboring controls and clipping containers. */
async function checkHighlights(page: Page, state: string) {
	await page.keyboard.press("Tab");
	const problems = await page.evaluate(async () => {
		const scale = Number.parseFloat(
			getComputedStyle(document.documentElement).zoom,
		);
		const root = document.querySelector("dialog[open]") ?? document;
		const controls = Array.from(
			root.querySelectorAll<HTMLElement>(
				"a[href], button, input, textarea, select, summary, [tabindex]",
			),
		).filter(
			(el) =>
				el.checkVisibility() &&
				!el.matches(":disabled") &&
				!el.closest("[inert]") &&
				(!el.closest(".recipe-card") ||
					el.closest(".recipe-card") ===
						document.querySelector(".recipe-card")),
		);
		const issues: string[] = [];
		for (const el of controls) {
			el.focus();
			await new Promise<void>((resolve) =>
				requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
			);
			if (document.activeElement !== el) continue;
			const style = getComputedStyle(el);
			const width = Number.parseFloat(style.outlineWidth);
			const extent =
				Math.max(0, width + Number.parseFloat(style.outlineOffset)) * scale;
			const name = (
				el.getAttribute("aria-label") ||
				el.textContent ||
				el.getAttribute("name") ||
				el.tagName
			)
				.trim()
				.slice(0, 60);
			if (!el.matches(":focus-visible") || width < 2)
				issues.push(`${name}: keyboard focus is not clearly outlined`);
			const rect = el.getBoundingClientRect();
			const foreground = document.elementFromPoint(
				(rect.left + rect.right) / 2,
				(rect.top + rect.bottom) / 2,
			);
			if (!foreground || !el.contains(foreground))
				issues.push(`${name}: focused control is obscured`);
			const ring = {
				left: rect.left - extent,
				right: rect.right + extent,
				top: rect.top - extent,
				bottom: rect.bottom + extent,
			};
			for (const other of controls) {
				if (el === other || el.contains(other) || other.contains(el)) continue;
				const b = other.getBoundingClientRect();
				if (
					ring.left < b.right - 0.5 &&
					ring.right > b.left + 0.5 &&
					ring.top < b.bottom - 0.5 &&
					ring.bottom > b.top + 0.5
				)
					issues.push(
						`${name}: outline overlaps ${other.textContent?.trim().slice(0, 40) || other.tagName}`,
					);
			}
			for (
				let parent = el.parentElement;
				parent;
				parent = parent.parentElement
			) {
				const css = getComputedStyle(parent);
				const clipX = /auto|scroll|hidden|clip/.test(css.overflowX);
				const clipY = /auto|scroll|hidden|clip/.test(css.overflowY);
				if (!clipX && !clipY) continue;
				const b = parent.getBoundingClientRect();
				const left = b.left + parent.clientLeft * scale;
				const top = b.top + parent.clientTop * scale;
				if (
					(clipX &&
						(ring.left < left - 0.5 ||
							ring.right > left + parent.clientWidth * scale + 0.5)) ||
					(clipY &&
						(ring.top < top - 0.5 ||
							ring.bottom > top + parent.clientHeight * scale + 0.5))
				)
					issues.push(
						`${name}: outline clipped by ${parent.className || parent.tagName} (${Math.round(ring.left - left)}, ${Math.round(left + parent.clientWidth * scale - ring.right)}, ${Math.round(ring.top - top)}, ${Math.round(top + parent.clientHeight * scale - ring.bottom)})`,
					);
			}
		}
		return [...new Set(issues)].slice(0, 12);
	});
	expect.soft(problems, state).toEqual([]);
}

for (const [width, forcedColors, zoom] of [
	[320, "none", 1],
	[1280, "none", 1],
	[320, "active", 1],
	[1280, "none", 2],
] as const)
	test(`focus highlights stay clear at ${width}px, forced colors ${forcedColors}, zoom ${zoom}`, async ({
		page,
	}) => {
		test.setTimeout(120_000);
		const days = week(today(), initial.start);
		const entries = [0, 1, 2].map((i) => ({
			id: `focus-${i}`,
			date: days[3],
			weekOnly: i !== 0,
			slot: "Dinner",
			servings: 4,
			recipe: starters[0],
		}));
		await page.setViewportSize({ width, height: 900 });
		await page.emulateMedia({ forcedColors });
		await restoreProfile(page, JSON.stringify({ ...initial, entries }));
		await page.addStyleTag({ content: `:root { zoom: ${zoom} }` });
		await checkHighlights(page, "Settings and backup");
		await page.getByRole("link", { name: "Recipes", exact: true }).click();
		await page.getByRole("button", { name: "Dinner", exact: true }).click();
		await checkHighlights(page, "Selected meal type and recipe cards");
		await page.getByText("Filters", { exact: true }).click();
		await checkHighlights(page, "Expanded filters");
		const ingredientFilter = page.getByRole("group", {
			name: "Include ingredients",
			exact: true,
		});
		await ingredientFilter.locator("summary").click();
		await checkHighlights(page, "Ingredient filter multiselect");
		await ingredientFilter.locator("summary").click();
		await page.getByRole("button", { name: "Import", exact: true }).click();
		await checkHighlights(page, "Import dialog");
		await page.keyboard.press("Escape");
		await page.locator(".recipe-card").first().getByText("View recipe").click();
		await checkHighlights(page, "Recipe details and serving control");
		await page.getByText("Back to recipes", { exact: true }).click();
		await page.getByRole("button", { name: "New recipe" }).click();
		await checkHighlights(page, "Recipe editor");
		const editorMethods = page.getByRole("group", {
			name: "Cooking methods",
			exact: true,
		});
		await editorMethods.locator("summary").click();
		await checkHighlights(page, "Recipe method multiselect");
		await editorMethods.locator("summary").click();
		const editorEquipment = page.getByRole("group", {
			name: "Equipment",
			exact: true,
		});
		await editorEquipment.locator("summary").click();
		await editorEquipment.getByLabel("Find equipment").fill("blender");
		await checkHighlights(page, "Recipe equipment multiselect");
		await editorEquipment.locator("summary").click();
		await page.getByRole("button", { name: "Cancel", exact: true }).click();
		await page.getByRole("link", { name: "Shopping", exact: true }).click();
		await expect(
			page.getByRole("heading", { name: "Shopping list" }),
		).toBeVisible();
		await checkHighlights(page, "Shopping quantities and checkboxes");
		await page.getByRole("link", { name: "Planner", exact: true }).click();
		await expect(
			page.getByRole("heading", { name: "Meal planner" }),
		).toBeVisible();
		await checkHighlights(page, "Planner overview and calendar");
		await page.locator(".week-title").first().click();
		await page.getByText("Edit meal", { exact: true }).first().click();
		await checkHighlights(page, "Planned meal editor");
		await page
			.getByRole("link", { name: "Cooking instructions", exact: true })
			.first()
			.click();
		await checkHighlights(page, "Cooking instructions");
		await page.getByRole("link", { name: /Back to week/ }).click();
		await page
			.getByRole("button", { name: /Add Breakfast on/ })
			.first()
			.click();
		await checkHighlights(page, "Meal picker and scrolling options");
	});

test("guided filters combine meal types, ingredient selections and no-cook limits", async ({
	page,
}) => {
	await page.setViewportSize({ width: 320, height: 800 });
	await page.goto("./");
	const cards = page.locator(".recipe-card");
	const caesar = cards.filter({ hasText: "Chicken Caesar Salad" });
	await page.getByRole("button", { name: "Breakfast", exact: true }).click();
	await expect(caesar).toHaveCount(0);
	for (const meal of ["Lunch", "Dinner"]) {
		await page.getByRole("button", { name: meal, exact: true }).click();
		await expect(caesar).toBeVisible();
	}
	await page.getByText("Filters", { exact: true }).click();
	const include = page.getByRole("group", {
		name: "Include ingredients",
		exact: true,
	});
	await include.locator("summary").click();
	await include.getByRole("checkbox", { name: "chicken", exact: true }).check();
	await include.locator("summary").click();
	await expect(caesar).toBeVisible();
	await expect(cards.filter({ hasText: "Margherita Pizza" })).toHaveCount(0);
	await page.getByRole("button", { name: "No cook", exact: true }).click();
	await expect(caesar).toHaveCount(0);
	expect(
		await page.evaluate(() => document.documentElement.scrollWidth),
	).toBeLessThanOrEqual(320);
	await page.getByText("Reset filters").click();
	await expect(cards).toHaveCount(starters.length);
});

for (const width of [320, 1280])
	test(`shopping journey ${width}`, async ({ page, browser, baseURL }) => {
		await page.setViewportSize({ width, height: 800 });
		await eggRecipes(page);
		const cards = page.locator(".recipe-card");
		await expect(cards.first()).toBeVisible();
		await expect(cards.first()).toContainText(/\d+ min prep · \d+ min cook/);
		const equipment = cards.getByText(/Requires .*immersion blender/i).first();
		await expect(equipment).toBeVisible();
		const warningBackground = await equipment.evaluate(
			(el) => getComputedStyle(el).backgroundColor,
		);
		const surfaces = await cards.evaluateAll((items) =>
			items.map((item) => {
				const style = getComputedStyle(item);
				return [style.backgroundColor, style.borderTopColor].join();
			}),
		);
		expect(new Set(surfaces).size).toBe(1);
		expect(
			await page.evaluate(() => document.documentElement.scrollWidth),
		).toBeLessThanOrEqual(width);
		await page.getByText("Filters", { exact: true }).click();
		await page.getByLabel("Max cook minutes").fill("30");
		const excludedMethods = page.getByRole("group", {
			name: "Exclude methods",
			exact: true,
		});
		await excludedMethods.locator("summary").click();
		await excludedMethods
			.getByRole("checkbox", { name: "bake", exact: true })
			.check();
		await excludedMethods.locator("summary").click();
		for (const title of ["Oatmeal Pancakes", "Shakshouka"]) {
			const card = page.locator("article").filter({ hasText: title });
			if (title === "Shakshouka") {
				const reuse = card.getByText(
					"Reuses 1 ingredient from other meals this week",
				);
				await expect(reuse).toBeVisible();
				await expect(reuse).not.toHaveCSS(
					"background-color",
					warningBackground,
				);
			}
			await card.getByText("View recipe").click();
			if (title === "Oatmeal Pancakes")
				await page.getByLabel("Servings", { exact: true }).fill("4");
			await page.getByText("Add to week").click();
		}
		await page.getByText("Shopping", { exact: true }).click();
		await page.getByLabel("eggs 1 pack").check();
		const eggs = page.locator(".grocery").filter({ hasText: "Needed: 6 eggs" });
		await expect(eggs).toContainText("1 pack (12 eggs each)");
		await expect(eggs).toContainText("Needed: 6 eggs");
		await expect(eggs).toContainText("Oatmeal Pancakes · Shakshouka");
		await expect(eggs.locator("details, input[type=number]")).toHaveCount(0);
		await page.getByLabel("Extra item").fill("Dish soap");
		await page.getByText("Add item").click();
		await page.getByText("Planner", { exact: true }).click();
		await expect(page.locator(".week-block")).toHaveCount(4);
		if (width === 320) {
			const calendar = page.locator(".week-calendar").first();
			await expect(calendar.getByRole("link")).toHaveCount(7);
			expect(
				await calendar.evaluate((el) => el.scrollWidth <= el.clientWidth),
			).toBe(true);
			expect(
				await page.evaluate(() => document.documentElement.scrollWidth),
			).toBeLessThanOrEqual(width);
		}
		const weeks = page.getByRole("link", { name: /View week/ });
		await expect(weeks).toHaveCount(4);
		await weeks.filter({ hasText: "2 meals" }).getByText("View week").click();
		await expect(page.locator(".plan-day")).toHaveCount(7);
		const fullWidth = await page
			.locator(".plan-day")
			.evaluateAll((days) =>
				days.every((day) =>
					Array.from(day.querySelectorAll("[data-meal-slot]")).every(
						(slot) => slot.clientWidth === day.clientWidth,
					),
				),
			);
		expect(fullWidth).toBe(true);
		await page
			.getByRole("link", { name: "Cooking instructions" })
			.first()
			.click();
		await expect(page.getByText("1 eggs")).toBeVisible();
		await page.reload();
		await page.getByText("Back to week", { exact: false }).click();
		await expect(page.getByText("Any day (2)")).toBeVisible();
		await expect(page.getByText("Export calendar")).toHaveCount(0);
		const shakshouka = page
			.locator("article")
			.filter({ hasText: "Shakshouka" });
		await shakshouka.getByText("Edit meal").click();
		await shakshouka
			.getByLabel("Date (optional)", { exact: true })
			.filter({ visible: true })
			.fill(shift(today(), 7));
		await shakshouka.getByText("Save changes").click();
		await expect(page.getByText("Export calendar")).toBeVisible();
		await page.locator(".plan-day").getByText("Cooking instructions").click();
		await expect(
			page.getByRole("heading", { name: /Shakshouka/ }),
		).toBeVisible();
		await page.goBack();
		await page.getByText("Shopping", { exact: true }).click();
		await expect(page.getByLabel("eggs 1 pack")).toBeVisible();
		await expect(page.locator(".grocery")).toContainText("Needed: 5 eggs");
		await page.getByText("Previous week").click();
		await expect(page.getByLabel("eggs 1 pack")).toBeChecked();
		await expect(page.locator(".grocery")).toContainText("Needed: 1 egg");
		await expect(page.getByLabel("Dish soap")).toBeVisible();
		expect(
			await page.evaluate(() => document.documentElement.scrollWidth),
		).toBeLessThanOrEqual(width);
		await page.getByText("Settings", { exact: true }).click();
		const download = page.waitForEvent("download");
		await page.getByText("Export backup").click();
		const fresh = await browser.newPage();
		await fresh.goto(`${baseURL}#settings`);
		fresh.on("dialog", (d) => d.accept());
		await fresh
			.getByLabel("Restore backup")
			.setInputFiles(await (await download).path());
		await fresh.getByText("Shopping", { exact: true }).click();
		await expect(fresh.getByLabel("eggs 1 pack")).toBeChecked();
		await fresh.close();
	});
test("quick-add keeps repeated recipes compact and lets shoppers reveal extra meals", async ({
	page,
}) => {
	await eggRecipes(page);
	for (const name of [
		"Oatmeal Pancakes",
		"Shakshouka",
		"French Toast",
		"Oatmeal Pancakes",
	]) {
		await page
			.locator("article")
			.filter({ has: page.getByRole("heading", { name, exact: true }) })
			.getByText("Add to week")
			.click();
	}
	await page.getByRole("link", { name: "Shopping" }).click();
	const row = page.locator(".grocery").filter({ hasText: "Needed: 11 eggs" });
	await expect(row).not.toContainText("French Toast");
	await row.getByText("+1 more").click();
	await expect(row).toContainText("French Toast");
	await row.getByText("Show less").click();
	await expect(row.getByText("+1 more")).toBeVisible();
});
test("shopping rounds up whole packages and preserves required amounts after reload", async ({
	page,
}) => {
	await page.setViewportSize({ width: 320, height: 800 });
	await eggRecipes(page);
	for (const name of ["Shakshouka", "French Toast", "French Toast"])
		await page
			.locator("article")
			.filter({ has: page.getByRole("heading", { name, exact: true }) })
			.getByText("Add to week")
			.click();
	await page.getByRole("link", { name: "Shopping", exact: true }).click();
	const eggs = page.locator(".grocery").filter({ hasText: "Needed: 13 eggs" });
	await expect(eggs).toContainText("2 packs (12 eggs each)");
	await expect(eggs).not.toContainText("Buy");
	await expect(eggs).toContainText("Needed: 13 eggs");
	await eggs.getByRole("checkbox").check();
	await expect(page.getByRole("status")).toContainText("Local only");
	await page.reload();
	await expect(eggs.getByRole("checkbox")).toBeChecked();
	await expect(eggs).toContainText("Needed: 13 eggs");
	expect(
		await page.evaluate(() => document.documentElement.scrollWidth),
	).toBeLessThanOrEqual(320);
});
test("one checkbox covers every amount of an ingredient across recipes", async ({
	page,
}) => {
	await eggRecipes(page, "\n1 cup spinach\n100 g spinach\nSalt\nSalt to taste");
	await page
		.locator("article")
		.filter({ hasText: "Shakshouka" })
		.getByText("Add to week")
		.click();
	await page.getByRole("link", { name: "Shopping", exact: true }).click();
	const spinach = page.getByRole("checkbox", { name: /spinach/ });
	await expect(spinach).toHaveCount(1);
	await expect(page.getByRole("checkbox", { name: /salt/ })).toHaveCount(1);
	await spinach.check();
	await expect(page.getByRole("status")).toContainText("Local only");
	await page.reload();
	await expect(spinach).toBeChecked();
	await spinach.uncheck();
	await expect(spinach).not.toBeChecked();
});
test("shopping always separates recipe needs from purchase counts", async ({
	page,
}) => {
	await page.setViewportSize({ width: 320, height: 800 });
	await eggRecipes(
		page,
		"\n1 cup corn kernels\n1/2 jalapeno\n1 jalapeño\n1 cup shredded cheddar\n50 g cheddar\nParsley\n2 tsp mystery spice",
	);
	await page
		.locator("article")
		.filter({ hasText: "Shakshouka" })
		.getByText("Add to week")
		.click();
	await page.getByRole("link", { name: "Shopping", exact: true }).click();
	const rows = page.locator(".grocery");
	await expect(rows).toHaveCount(6);
	await expect(rows.locator(".grocery-required")).toHaveCount(6);
	await expect(rows.filter({ hasText: "jalapeños" })).toContainText(
		"Needed: 1 1/2 jalapeños",
	);
	await expect(rows.filter({ hasText: "cheddar" })).toContainText(
		"Needed: ≈ 163 g",
	);
	await expect(
		rows.filter({ hasText: "corn kernels" }).locator("label strong"),
	).toHaveText("1 bag (340 g each)");
	await expect(
		rows.filter({ hasText: "mystery spice" }).locator("label strong"),
	).toHaveCount(0);
	await expect(rows.filter({ hasText: "parsley" })).toContainText(
		"Needed: As needed",
	);
	expect(
		await page.evaluate(() => document.documentElement.scrollWidth),
	).toBeLessThanOrEqual(320);
});
test("shopping shows protein and rice purchase quantities without a Buy prefix", async ({
	page,
}) => {
	await page.setViewportSize({ width: 320, height: 800 });
	await eggRecipes(
		page,
		"\n3 cups basmati rice\n3 cups hot cooked jasmine rice\n720 g skinless salmon fillets\n5 large boneless skinless chicken breasts",
	);
	await page
		.locator("article")
		.filter({ hasText: "Shakshouka" })
		.getByText("Add to week")
		.click();
	await page.getByRole("link", { name: "Shopping", exact: true }).click();
	await expect(page.getByText(/Recommended purchase amounts/)).toBeVisible();
	for (const name of [
		"basmati rice 2 bags (500 g each)",
		"hot cooked jasmine rice 3 pouches (250 g each)",
		"skinless salmon fillets 2 packs (400 g each)",
		"large boneless skinless chicken breasts 3 packs (2 pieces each)",
	]) {
		const checkbox = page.getByRole("checkbox", { name, exact: true });
		await expect(checkbox).toBeVisible();
		await checkbox.check();
	}
	await expect(page.locator(".grocery").filter({ hasText: "Buy" })).toHaveCount(
		0,
	);
	expect(
		await page.evaluate(() => document.documentElement.scrollWidth),
	).toBeLessThanOrEqual(320);
});
test("planner shows meals in cooking order before undated meals", async ({
	page,
}) => {
	const days = week(today(), initial.start);
	const entries = [
		{ date: days[3], slot: "Lunch", weekOnly: true },
		{ date: days[6], slot: "Breakfast" },
		{ date: days[0], slot: "Dinner" },
		{ date: days[0], slot: "Lunch" },
		{ date: days[0], slot: "Breakfast" },
	].map((meal, i) => ({
		...meal,
		id: String(i),
		recipe: starters[i],
		servings: 2,
	}));
	await restoreProfile(page, JSON.stringify({ ...initial, entries }));
	await page.getByRole("link", { name: "Planner" }).click();
	const block = page.locator(".week-block").first();
	await expect(block).toContainText("4 of 21 slots filled · 1 unassigned");
	await block.getByText("Meal list").click();
	await expect(block.locator(".week-menu strong")).toHaveText(
		[4, 3, 2, 1, 0].map((i) => starters[i].name),
	);
	await block.locator(".week-calendar a").last().press("Enter");
	await expect(page.locator(".plan-day h2").last()).toBeFocused();
	await expect(page.locator(".plan-day").last()).toContainText(
		starters[1].name,
	);
});

test("crowded week counts slots separately from dishes and respects enabled meals", async ({
	page,
}) => {
	await page.setViewportSize({ width: 320, height: 800 });
	const days = week(today(), 4);
	const entries = days.flatMap((date) =>
		["Lunch", "Dinner", "Dinner"].map((slot, i) => ({
			id: `${date}-${i}`,
			date,
			slot,
			recipe: starters[i],
			servings: 2,
		})),
	);
	await restoreProfile(
		page,
		JSON.stringify({
			...initial,
			slots: ["Lunch", "Dinner"],
			start: 4,
			entries,
		}),
	);
	await page.getByRole("link", { name: "Planner" }).click();
	const block = page.locator(".week-block").first();
	await expect(block).toContainText("14 of 14 slots filled");
	await expect(block.locator(".week-calendar a").first()).toHaveAttribute(
		"href",
		`#week/${days[0]}/day`,
	);
	await expect(block.locator(".slot-count")).toHaveCount(14);
	await expect(block.locator('[data-slot="Dinner"]')).toHaveText(
		days.map(() => "2"),
	);
	await expect(block.locator(".week-calendar a[aria-current]")).toHaveCount(1);
	await block.getByText("Meal list").click();
	await expect(block.locator(".week-menu a")).toHaveCount(21);
	expect(
		await page.evaluate(() => document.documentElement.scrollWidth),
	).toBeLessThanOrEqual(320);
});

test("meal slots assign flexible meals and accept additional recipes", async ({
	page,
}) => {
	await page.goto("./");
	await page.getByText("Add to week").first().click();
	await page.getByText("View plan").click();
	const days = page.locator(".plan-day");
	for (const slot of ["Breakfast", "Lunch", "Dinner"]) {
		await expect(
			days.getByRole("button", { name: new RegExp(`Add ${slot} on`) }),
		).toHaveCount(7);
	}
	const lunch = days.first().locator('[data-meal-slot="Lunch"]');
	await lunch.getByRole("button").click();
	const dialog = page.getByRole("dialog");
	await dialog.getByRole("button").first().click();
	await expect(page.getByText("Any day (0)")).toBeVisible();
	await expect(lunch.locator("article")).toHaveCount(1);
	await lunch.getByText("+ Add another").click();
	await dialog.getByRole("searchbox").fill("Margherita");
	await dialog
		.getByRole("button", { name: /Margherita Pizza/ })
		.first()
		.click();
	await expect(lunch.locator("article")).toHaveCount(2);
	expect(
		await lunch.evaluate((slot) => {
			const box = slot.getBoundingClientRect();
			return Array.from(slot.querySelectorAll("article")).every((dish) => {
				const rect = dish.getBoundingClientRect();
				return (
					rect.left > box.left &&
					rect.right < box.right &&
					rect.bottom < box.bottom
				);
			});
		}),
	).toBe(true);
	await expect(page.getByRole("status")).toContainText("Local only");
	await page.reload();
	await expect(lunch.locator("article")).toHaveCount(2);
	await page.setViewportSize({ width: 320, height: 800 });
	await expect(lunch.getByLabel("Date (optional)").first()).toBeHidden();
	await lunch.getByText("Edit meal").first().click();
	await expect(lunch.getByRole("combobox", { name: "Meal" })).toHaveValue(
		"Lunch",
	);
	expect(
		await page.evaluate(() => document.documentElement.scrollWidth),
	).toBeLessThanOrEqual(320);
	const dish = await lunch.getByRole("heading").first().textContent();
	if (!dish) throw new Error("Missing scheduled dish");
	const dinner = days.first().locator('[data-meal-slot="Dinner"]');
	await lunch.getByRole("combobox", { name: "Meal" }).selectOption("Dinner");
	await expect(lunch.locator("article")).toHaveCount(1);
	await expect(dinner.getByRole("heading")).toHaveText(dish);
	await expect(page.getByRole("status")).toContainText("Local only");
	await page.reload();
	await expect(dinner.getByRole("heading")).toHaveText(dish);
});

test("opt-in drag assigns a meal and persists across New Year", async ({
	page,
}) => {
	await page.clock.setFixedTime(new Date(2026, 11, 15, 12));
	await page.setViewportSize({ width: 375, height: 820 });
	await page.goto("./#week/2026-12-28");
	await expect(page.locator("h1")).toHaveText(/Sun.*2026.*Sat.*2027/);
	await page.getByText("Add meals").click();
	await page
		.locator(".recipe-card")
		.filter({
			has: page.getByRole("heading", { name: "Margherita Pizza", exact: true }),
		})
		.getByRole("button", { name: "Add to week", exact: true })
		.click();
	await page.getByText("View plan").click();
	const card = page
		.locator(".planned-meal")
		.filter({ hasText: "Margherita Pizza" });
	await expect(card).toHaveCSS("cursor", "auto");
	await page.getByLabel("Enable drag and drop").check();
	await expect(card).toHaveCSS("cursor", "grab");
	await card.getByText("Edit meal").click();
	await expect(card.getByLabel("Date (optional)")).toBeVisible();
	await card.getByText("Edit meal").click();
	await card.getByRole("heading").hover();
	await page.mouse.down();
	await page.mouse.move(120, 450, { steps: 4 });
	await page.locator('.drop-tray [data-drop="2027-01-01"]').hover();
	await page.mouse.up();
	const date = page
		.locator('.plan-day[data-drop="2027-01-01"]')
		.getByLabel("Date (optional)");
	await expect(date).toHaveValue("2027-01-01");
	await expect(page.getByRole("status")).toContainText("Local only");
	await page.reload();
	await expect(date).toHaveValue("2027-01-01");
	await expect(card).not.toHaveCSS("cursor", "grab");
});
test("subpath, reload and write failure", async ({ page }) => {
	await page.goto("./#settings");
	const start = page.getByRole("combobox", { name: "Week starts on" });
	await expect(start).toHaveValue("0");
	await expect(start.locator("option")).toHaveCount(7);
	await start.selectOption({ label: "Thursday" });
	await expect(page.getByRole("status")).toHaveText(/Local only/);
	await page.reload();
	await expect(start).toHaveValue("4");
	await page.evaluate(() => {
		IDBObjectStore.prototype.put = () => {
			throw new DOMException("Quota exceeded");
		};
	});
	await start.selectOption({ label: "Sunday" });
	await expect(page.getByText(/Not saved/)).toBeVisible();
	await page.reload();
	await expect(start).toHaveValue("4");
	await page.goto("./#week/2026-12-15");
	await expect(page.locator(".plan-day").first()).toHaveAttribute(
		"data-drop",
		"2026-12-10",
	);
});

for (const width of [320, 1280])
	test(`planner browses explicit four-week ranges at ${width}px`, async ({
		page,
	}) => {
		await page.clock.setFixedTime(new Date("2026-12-30T12:00:00"));
		await page.setViewportSize({ width, height: 900 });
		await restoreProfile(page, JSON.stringify({ ...initial, start: 1 }));
		await page.getByRole("link", { name: "Planner", exact: true }).click();
		const browse = page.getByRole("region", { name: "Browse planned weeks" });
		const dates = browse.locator(".planner-range");
		const weeks = page.locator(".week-title");
		const reset = page.getByRole("button", { name: "Back to this week" });
		await expect(weeks).toHaveCount(4);
		await expect(weeks.first()).toHaveAttribute("href", "#week/2026-12-28");
		await expect(weeks.first()).toHaveAttribute("aria-current", "date");
		await expect(dates).toContainText("Dec 28");
		await expect(dates).toContainText("Jan 24");
		await expect(reset).toHaveCount(0);
		await expect(
			browse.getByRole("button", { name: "Earlier weeks" }),
		).toHaveAttribute("title", /Nov 30.*Dec 27/);
		await expect(
			browse.getByRole("button", { name: "Later weeks" }),
		).toHaveAttribute("title", /Jan 25.*Feb 21/);
		await browse.getByRole("button", { name: "Later weeks" }).click();
		await expect(weeks.first()).toHaveAttribute("href", "#week/2027-01-25");
		await expect(dates).toContainText("Jan 25");
		await expect(dates).toContainText("Feb 21");
		await expect(page.locator(".week-title[aria-current]")).toHaveCount(0);
		await expect(reset).toBeVisible();
		await expect(
			browse.getByRole("button", { name: "Later weeks" }),
		).toHaveAttribute("title", /Feb 22.*Mar 21/);
		await expect(
			browse.getByRole("button", { name: "Earlier weeks" }),
		).toHaveAttribute("title", /Dec 28.*Jan 24/);
		await browse.getByRole("button", { name: "Later weeks" }).click();
		await expect(weeks.first()).toHaveAttribute("href", "#week/2027-02-22");
		await browse.getByRole("button", { name: "Earlier weeks" }).click();
		await expect(weeks.first()).toHaveAttribute("href", "#week/2027-01-25");
		await reset.click();
		await expect(weeks.first()).toHaveAttribute("href", "#week/2026-12-28");
		await expect(reset).toHaveCount(0);
		await browse.getByRole("button", { name: "Earlier weeks" }).click();
		await expect(weeks.first()).toHaveAttribute("href", "#week/2026-11-30");
		await expect(dates).toContainText("Nov 30");
		await expect(dates).toContainText("Dec 27");
		await expect(page.locator(".add-tile")).toHaveCount(0);
		await reset.press("Enter");
		await expect(weeks.first()).toHaveAttribute("aria-current", "date");
		await expect(page.locator(".add-tile")).toHaveCount(4);
		expect(
			await page.evaluate(() => document.documentElement.scrollWidth),
		).toBeLessThanOrEqual(width);
	});

test("past weeks are read-only and copy to current or future weeks", async ({
	page,
}) => {
	await page.setViewportSize({ width: 320, height: 800 });
	const start = week(today(), 4)[0];
	const date = shift(start, -1);
	const entry = {
		id: "history",
		date,
		slot: "Lunch",
		servings: 7,
		recipe: starters[0],
	};
	await restoreProfile(
		page,
		JSON.stringify({
			...initial,
			start: 4,
			entries: [entry],
		}),
	);
	await page.getByRole("link", { name: "Planner" }).click();
	await page.getByRole("button", { name: "Earlier weeks" }).click();
	await expect(page.locator(".add-tile")).toHaveCount(0);
	await expect(
		page.locator('.week-calendar [data-slot="Lunch"][data-filled="true"]'),
	).toHaveText("1");
	await page.locator(".week-calendar a").last().click();
	await expect(page.getByText(/Past week · Read-only/)).toBeVisible();
	await expect(
		page.locator(".slot-add,.planned-meal details,[data-movable]"),
	).toHaveCount(0);
	await expect(page.getByLabel("Enable drag and drop")).toHaveCount(0);
	await page.getByRole("link", { name: "Recipes", exact: true }).click();
	await expect(page.getByText("Add to week")).toHaveCount(0);
	for (const offset of [0, 35]) {
		await page.goto(`./#week/${date}`);
		await page.getByRole("button", { name: "Copy to week" }).click();
		const dialog = page.getByRole("dialog");
		const input = dialog.locator("input");
		await expect(input).toHaveAttribute("min", start);
		await input.fill(date);
		await dialog.getByText("Copy to week").click();
		await expect(dialog).toBeVisible();
		await input.fill(shift(start, offset + 2));
		await dialog.getByText("Copy to week").click();
		await expect(page).toHaveURL(new RegExp(`#week/${shift(start, offset)}$`));
		await expect(page.getByText("Any day (1)")).toBeVisible();
		await expect(page.locator(".planned-meal")).toContainText("7 servings");
		await page.getByText("Edit meal").click();
		await expect(page.getByLabel("Date (optional)")).toHaveAttribute(
			"min",
			start,
		);
		await expect(
			page.getByRole("combobox", { name: "Meal", exact: true }),
		).toHaveValue("Lunch");
		await page.getByRole("button", { name: "Remove", exact: true }).click();
		await expect(page.locator(".planned-meal")).toHaveCount(0);
	}
	await page.goto(`./#week/${date}`);
	await page.reload();
	await expect(
		page.locator(`.plan-day[data-drop="${date}"] .planned-meal`),
	).toContainText(starters[0].name);
});

test("disable a meal slot only after confirming removal from editable weeks", async ({
	page,
}) => {
	await page.goto("./#settings");
	const entries = [-14, 0, 14, 0, 0].map((offset, i) => ({
		id: String(i),
		date: shift(today(), offset),
		recipe: starters[0],
		servings: 2,
		weekOnly: i === 3,
		slot: i === 4 ? "Lunch" : "Dinner",
	}));
	await restoreProfile(page, JSON.stringify({ ...initial, entries }));
	const dinner = page.getByRole("checkbox", { name: "Dinner" });
	const start = page.getByRole("combobox", { name: "Week starts on" });
	page.once("dialog", (dialog) => dialog.dismiss());
	await start.selectOption("5");
	await expect(start).toHaveValue("0");
	for (const accept of [false, true]) {
		let prompt = "";
		page.once("dialog", async (dialog) => {
			prompt = dialog.message();
			if (accept) await dialog.accept();
			else await dialog.dismiss();
		});
		await dinner.click();
		expect(prompt).toContain("3 planned meals");
		await expect(dinner).toBeChecked({ checked: !accept });
	}
	await expect(page.getByRole("status")).toContainText("Local only");
	await page.reload();
	await expect(dinner).not.toBeChecked();
	await page.getByRole("checkbox", { name: "Breakfast" }).uncheck();
	await expect(page.getByRole("checkbox", { name: "Lunch" })).toBeDisabled();
	await page.getByRole("link", { name: "Recipes", exact: true }).click();
	await page.getByText("Add to week").first().click();
	await page.getByText("View plan").click();
	await expect(page.locator("[data-meal-slot]")).toHaveCount(7);
	await expect(page.locator('[data-meal-slot="Dinner"]')).toHaveCount(0);
	await expect(page.locator(".planned-meal")).toHaveCount(2);
	await page.getByText("Edit meal").first().click();
	const meal = page.getByRole("combobox", { name: "Meal", exact: true });
	await expect(meal).toHaveValue("Lunch");
	await expect(meal.locator("option:enabled")).toHaveText(["Lunch"]);
	await page.getByRole("link", { name: "Planner" }).click();
	await page.getByRole("button", { name: "Earlier weeks" }).click();
	await expect(
		page.locator('.week-calendar [data-slot="Dinner"][data-filled="true"]'),
	).toHaveText("1");
	for (const offset of [-14, 14]) {
		await page.goto(`./#week/${shift(today(), offset)}`);
		await expect(page.locator(".planned-meal")).toHaveCount(offset < 0 ? 1 : 0);
	}
});
