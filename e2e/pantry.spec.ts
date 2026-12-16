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

test("Today respects local dates, saved defaults and bottom navigation", async ({
	page,
}) => {
	await page.setViewportSize({ width: 320, height: 740 });
	const recipe = {
		...blank,
		id: "test",
		name: "Garden salad",
		ingredients: "1 cucumber",
		steps: "Slice.",
	};
	const entries = ["main", "side", "flex"].map((id) => ({
		id,
		date: today(),
		recipe: { ...recipe, name: id },
		slot: "Lunch",
		weekOnly: id === "flex",
		servings: 2,
	}));
	await restoreProfile(page, JSON.stringify({ ...initial, entries }));
	await page.getByLabel("Household size").fill("3");
	await page.getByLabel("No pork by default").check();
	await expect(page.getByLabel("Start page")).toHaveValue("today");
	await page.getByText("Save preferences").click();
	await expect(page.getByText("Preferences saved")).toBeVisible();
	await page.goto("./");
	await page.reload();
	await expect(
		page.getByRole("heading", { name: "Today's menu" }),
	).toBeVisible();
	await expect(page.locator(".today-dish strong")).toHaveText(["main", "side"]);
	await expect(page.getByRole("navigation")).toHaveCSS("position", "fixed");
	await page.getByText("Start cooking").click();
	await expect(page.locator(".cook-dish")).toHaveCount(2);
	await page.getByRole("link", { name: "Recipes", exact: true }).click();
	await expect(
		page
			.locator(".recipe-card")
			.filter({ hasText: "Chicken and Bacon Tagliatelle" }),
	).toHaveCount(0);
	const original = starters.find((r) => r.name === "Margherita Pizza");
	if (!original || original.servings === 3)
		throw Error("Expected a different yield");
	const pizza = page.locator(".recipe-card").filter({ hasText: original.name });
	await expect(pizza.locator(".recipe-stats")).toContainText(
		`${original.servings} servings`,
	);
	await pizza.getByText("View recipe").click();
	const servings = page.getByLabel("Servings", { exact: true });
	await expect(servings).toHaveValue(String(original.servings));
	await servings.fill("2");
	await page.getByText("Add to plan").click();
	await expect(page.getByRole("dialog").getByRole("spinbutton")).toHaveValue(
		"2",
	);
});

test("Today previews the next week and respects a saved Recipes start page", async ({
	page,
}) => {
	await page.clock.setFixedTime(new Date(2026, 11, 19, 12));
	await page.goto("./");
	await expect(
		page.getByRole("heading", { name: "Today's menu" }),
	).toBeVisible();
	const entries = ["Soup", "Toast", "Salad", "Later"].map((name, i) => ({
		id: name,
		date: i === 3 ? "2026-12-26" : "2026-12-20",
		slot: i === 1 ? "Breakfast" : "Lunch",
		servings: 2,
		recipe: {
			...blank,
			id: name,
			name,
			ingredients: "1 carrot",
			steps: "Slice.",
		},
	}));
	await restoreProfile(page, JSON.stringify({ ...initial, entries }));
	await page.goto("./");
	const preview = page.getByRole("complementary", { name: "Coming up" });
	await expect(preview.locator(".upcoming-slot")).toHaveText([
		/Breakfast.*Toast/,
		/Lunch.*Soup.*Salad/,
	]);
	for (const width of [320, 1280]) {
		await page.setViewportSize({ width, height: 850 });
		expect(
			await page.evaluate(() => document.documentElement.scrollWidth),
		).toBeLessThanOrEqual(width);
	}
	await preview.getByRole("link", { name: "Tomorrow" }).click();
	await expect(page).toHaveURL(/#week\/2026-12-20\/day$/);
	await page.goto("./#settings");
	await page.getByLabel("Start page").selectOption("recipes");
	await page.getByText("Save preferences").click();
	await expect(page.getByText("Preferences saved")).toBeVisible();
	await page.goto("./");
	await page.reload();
	await expect(
		page.getByRole("heading", { name: "Recipe book" }),
	).toBeVisible();
	await page.goto("./#today");
	await expect(preview).toBeVisible();
});

test("Today keeps an empty shopping list visible as its own section", async ({
	page,
}) => {
	await page.goto("./#today");
	const shopping = page.getByRole("region", {
		name: "This week's shopping",
		exact: true,
	});
	await expect(shopping).toContainText("Your list is empty");
	await expect(shopping).not.toContainText("All done!");
	await expect(shopping.getByRole("progressbar")).toHaveCount(0);
	const comingUp = page.getByRole("complementary", { name: "Coming up" });
	await expect(
		comingUp.getByRole("heading", { name: "This week's shopping" }),
	).toHaveCount(0);
	for (const width of [320, 1280]) {
		await page.setViewportSize({ width, height: 900 });
		const shoppingBounds = await shopping.boundingBox();
		const upcomingBounds = await comingUp.boundingBox();
		const mealBounds = await page
			.getByRole("region", { name: "Today's meals", exact: true })
			.boundingBox();
		if (!shoppingBounds || !upcomingBounds || !mealBounds)
			throw new Error("Missing Today summary cards");
		expect(shoppingBounds.y + shoppingBounds.height).toBeLessThanOrEqual(
			upcomingBounds.y,
		);
		expect(mealBounds.y + mealBounds.height).toBeLessThanOrEqual(
			upcomingBounds.y,
		);
		expect(
			await page.evaluate(() => document.documentElement.scrollWidth),
		).toBeLessThanOrEqual(width);
	}
	await shopping
		.getByRole("button", { name: "Open shopping list", exact: true })
		.click();
	await expect(
		page.getByRole("heading", { name: "Shopping list", exact: true }),
	).toBeVisible();
});

for (const width of [320, 1280])
	test(`Today prioritizes meals, upcoming days and concise shopping status at ${width}px`, async ({
		page,
	}) => {
		await page.clock.setFixedTime(new Date(2026, 11, 19, 12));
		await page.setViewportSize({ width, height: 900 });
		const recipe = {
			...blank,
			id: "shopping-preview",
			name: "Pantry lunch",
			servings: 1,
			ingredients:
				"1 egg\n1 tbsp olive oil\n1 cup olive oil\n1 carrot\n1 onion",
			steps: "Cook.",
		};
		await restoreProfile(
			page,
			JSON.stringify({
				...initial,
				entries: [
					{
						id: "current",
						date: "2026-12-19",
						slot: "Lunch",
						servings: 1,
						recipe,
					},
					{
						id: "breakfast",
						date: "2026-12-19",
						slot: "Breakfast",
						servings: 1,
						recipe: {
							...recipe,
							id: "breakfast",
							name: "Breakfast eggs",
							ingredients: "1 egg",
						},
					},
					{
						id: "dinner",
						date: "2026-12-19",
						slot: "Dinner",
						servings: 1,
						recipe: {
							...recipe,
							id: "dinner",
							name: "Dinner onions",
							ingredients: "1 onion",
						},
					},
					{
						id: "future",
						date: "2026-12-20",
						slot: "Lunch",
						servings: 1,
						recipe: {
							...recipe,
							id: "future",
							name: "Next week's meal",
							ingredients: "1 banana",
						},
					},
				],
				extras: [
					{ id: "soap", date: "2026-12-19", name: "Soap", done: false },
					{ id: "sponges", date: "2026-12-19", name: "Sponges", done: true },
					{
						id: "next",
						date: "2026-12-20",
						name: "Next week treats",
						done: false,
					},
				],
			}),
		);
		await page.goto("./#shop");
		await page.getByRole("button", { name: "Next week", exact: true }).click();
		await expect(
			page.getByRole("checkbox", { name: /Next week treats/ }),
		).toBeVisible();
		await page.getByRole("link", { name: "Today", exact: true }).click();
		const shopping = page.getByRole("region", {
			name: "This week's shopping",
			exact: true,
		});
		await expect(shopping).toContainText("5 items left");
		await expect(shopping.getByRole("list")).toHaveCount(0);
		await expect(shopping.getByRole("progressbar")).toHaveCount(0);
		await expect(shopping).not.toContainText("olive oil");
		await expect(shopping).not.toContainText("Sponges");
		await expect(shopping).not.toContainText("Next week treats");
		const meals = page.getByRole("region", {
			name: "Today's meals",
			exact: true,
		});
		const cards = meals.locator("article");
		await expect(cards).toHaveCount(3);
		await page.evaluate(() => document.fonts.ready);
		const mealBounds = await meals.boundingBox();
		const upcomingBounds = await page
			.getByRole("complementary", { name: "Coming up" })
			.boundingBox();
		const boxes = await cards.evaluateAll((cards) =>
			cards.map((card) => {
				const { x, y, bottom } = card.getBoundingClientRect();
				return { x, y, bottom };
			}),
		);
		if (!mealBounds || !upcomingBounds)
			throw new Error("Missing Today sections");
		expect(mealBounds.y + mealBounds.height).toBeLessThanOrEqual(
			upcomingBounds.y,
		);
		if (width === 320) {
			expect(boxes[0].x).toBe(boxes[1].x);
			expect(boxes[0].bottom).toBeLessThanOrEqual(boxes[1].y);
		} else {
			expect(boxes[0].y).toBe(boxes[1].y);
			expect(boxes[1].x).toBeGreaterThan(boxes[0].x);
		}
		await shopping
			.getByRole("button", { name: "Open shopping list", exact: true })
			.click();
		await expect(
			page.getByRole("checkbox", { name: /Soap/, exact: true }),
		).toBeVisible();
		await expect(
			page.getByRole("checkbox", { name: /Next week treats/ }),
		).toHaveCount(0);
		const pending = page.locator(
			".grocery input:not(:checked), .shopping-extra input:not(:checked)",
		);
		for (let remaining = 5; remaining > 0; remaining--) {
			await expect(pending).toHaveCount(remaining);
			await pending.first().check();
		}
		await page.getByRole("link", { name: "Today", exact: true }).click();
		await expect(shopping).toContainText("All done!");
		await expect(shopping.getByRole("list")).toHaveCount(0);
		await page.reload();
		await expect(shopping).toContainText("All done!");
		await shopping
			.getByRole("button", { name: "Open shopping list", exact: true })
			.click();
		await page.locator(".grocery input:checked").first().uncheck();
		await page.getByRole("link", { name: "Today", exact: true }).click();
		await expect(shopping).toContainText("1 item left");
		await expect(shopping).not.toContainText("All done!");
		expect(
			await page.evaluate(() => document.documentElement.scrollWidth),
		).toBeLessThanOrEqual(width);
	});

test("recommendations stay in place until the view changes while badges update", async ({
	page,
}) => {
	const recipes = ["Sample A", "Sample B", "Sample C", "Sample D"].map(
		(name, i) => ({
			...blank,
			id: name,
			name,
			servings: i === 0 ? 8 : 2,
			ingredients: i === 2 ? "1 cucumber" : "1 carrot",
			steps: "Slice.",
		}),
	);
	await restoreProfile(
		page,
		JSON.stringify({ ...initial, household: 2, recipes }),
	);
	await page.goto("./#recipes");
	await page.getByRole("searchbox").fill("Sample");
	const cards = page.locator(".recipe-card");
	const titles = cards.locator("h2");
	const order = ["Sample B", "Sample C", "Sample D", "Sample A"];
	await expect(titles).toHaveText(order);
	await cards.first().getByText("Add to plan").click();
	await page.getByText("Add to week").click();
	await expect(cards.first()).toContainText("Already planned");
	await expect(cards.nth(2)).toContainText("Reuses 1 ingredient");
	await expect(titles).toHaveText(order);
	await page.getByRole("link", { name: "Planner", exact: true }).click();
	await page.getByRole("link", { name: "Recipes", exact: true }).click();
	await expect(titles).toHaveText([
		"Sample D",
		"Sample C",
		"Sample A",
		"Sample B",
	]);
});

test("undo restores a removed planned meal and its checked groceries", async ({
	page,
}) => {
	const recipe = {
		...blank,
		id: "test",
		name: "Garden salad",
		ingredients: "1 cucumber",
		steps: "Slice.",
	};
	await restoreProfile(
		page,
		JSON.stringify({
			...initial,
			entries: [
				{ id: "lunch", date: today(), recipe, slot: "Lunch", servings: 4 },
			],
		}),
	);
	await page.goto("./#shop");
	await page.locator(".grocery input[type=checkbox]").first().check();
	await expect(page.getByRole("status")).toContainText("Local only");
	await page.goto(`./#week/${today()}`);
	await page.getByText("Edit meal", { exact: true }).click();
	await page.getByRole("button", { name: "Remove", exact: true }).click();
	await expect(page.getByText("Garden salad")).toHaveCount(0);
	await page.getByRole("button", { name: "Undo", exact: true }).click();
	await expect(page.getByText("Change undone")).toBeVisible();
	await page.reload();
	await expect(page.getByText("Garden salad")).toBeVisible();
	await page.goto("./#shop");
	await expect(
		page.locator(".grocery input[type=checkbox]").first(),
	).toBeChecked();
});

test("store mode moves purchases into Completed and saves the list", async ({
	page,
}) => {
	await page.setViewportSize({ width: 320, height: 800 });
	await page.goto("./#shop");
	await page.getByLabel("Extra item").fill("Napkins");
	await page.getByText("Add item", { exact: true }).click();
	await page.getByText("Start shopping").click();
	await page.getByLabel("Extra item").fill("Soap");
	await page.getByText("Quick add").click();
	await page.getByRole("checkbox", { name: /Soap/ }).click();
	await page.getByText("Completed (1)").click();
	await expect(page.locator(".shopping-completed")).toContainText("Soap");
	await page.getByText("Finish shopping").click();
	await page.reload();
	await expect(page.getByRole("checkbox", { name: /Soap/ })).toBeChecked();
});

test("save personal notes then schedule a meal for today directly from recipes", async ({
	page,
}) => {
	await page.goto("./#recipes");
	await page.getByRole("searchbox").fill("Margherita Pizza");
	await page.getByText("View recipe").first().click();
	await page.getByLabel("Personal notes").fill("More basil");
	await page.getByRole("combobox", { name: "My rating" }).selectOption("4");
	await page.getByText("Save notes and rating").click();
	await expect(page.getByText("Recipe notes and rating saved")).toBeVisible();
	await page.getByText("Back to recipes").click();
	await expect(page.getByRole("searchbox")).toHaveValue("Margherita Pizza");
	await page.getByText("Add to plan").first().click();
	await page
		.getByRole("combobox", { name: "Day", exact: true })
		.selectOption(today());
	await page.getByText("Add to day").click();
	await page.getByRole("link", { name: "Today", exact: true }).click();
	await expect(page.locator(".today-dish")).toContainText("Margherita Pizza");
	await page.reload();
	await page.getByRole("link", { name: "Recipes", exact: true }).click();
	await page
		.locator(".recipe-card")
		.filter({ hasText: "Margherita Pizza" })
		.first()
		.getByText("View recipe")
		.click();
	await expect(page.getByLabel("Personal notes")).toHaveValue("More basil");
	await expect(page.getByRole("combobox", { name: "My rating" })).toHaveValue(
		"4",
	);
});

test("timer choices are alphabetized and render distinct gentle sounds without clipping", async ({
	page,
}) => {
	await page.addInitScript(() => {
		// Render real audio samples offline instead of playing through device speakers.
		class PreviewContext extends OfflineAudioContext {
			constructor() {
				super(1, 48000 * 4, 48000);
				document.addEventListener(
					"render-preview",
					() => {
						void this.startRendering().then(
							(buffer) => {
								const samples = buffer.getChannelData(0);
								let peak = 0;
								let largestStep = 0;
								let tailPeak = 0;
								const signature: number[] = [];
								for (let index = 0; index < samples.length; index++) {
									peak = Math.max(peak, Math.abs(samples[index]));
									if (index > 0)
										largestStep = Math.max(
											largestStep,
											Math.abs(samples[index] - samples[index - 1]),
										);
									if (index >= samples.length - 2400)
										tailPeak = Math.max(tailPeak, Math.abs(samples[index]));
									if (index % 480 === 0)
										signature.push(Math.round(samples[index] * 100000));
								}
								document.documentElement.dataset.rendered = JSON.stringify({
									peak,
									largestStep,
									tailPeak,
									first: samples[0],
									signature,
								});
							},
							(error) => {
								document.documentElement.dataset.rendered = JSON.stringify({
									error: String(error),
								});
							},
						);
					},
					{ once: true },
				);
			}
			resume() {
				return Promise.resolve();
			}
		}
		Object.defineProperty(window, "AudioContext", { value: PreviewContext });
	});
	await page.goto("./#settings");
	const select = page.getByRole("combobox", {
		name: "Timer sound",
		exact: true,
	});
	await expect(select).toBeVisible();
	const options = await select.locator("option").allTextContents();
	expect(options).toEqual([...options].sort((a, b) => a.localeCompare(b)));
	expect(options).toEqual(
		expect.arrayContaining([
			"Beep",
			"Bell",
			"Chime",
			"Harp",
			"Kalimba",
			"Kitchen timer",
			"Marimba",
			"Music box",
			"Wind chimes",
		]),
	);
	const signatures = new Set<string>();
	expect(options).not.toContain("Mute");
	for (const sound of options) {
		await page.reload();
		await select.selectOption(sound);
		await page.getByLabel(/Timer volume/).fill("100");
		await page
			.getByRole("button", { name: "Preview sound", exact: true })
			.click();
		await page.evaluate(() =>
			document.dispatchEvent(new Event("render-preview")),
		);
		await expect
			.poll(() => page.locator("html").getAttribute("data-rendered"))
			.toBeTruthy();
		const result = JSON.parse(
			(await page.locator("html").getAttribute("data-rendered")) ?? "{}",
		);
		expect(result.error, sound).toBeUndefined();
		expect(result.peak, sound).toBeGreaterThan(0.04);
		expect(result.peak, sound).toBeLessThan(0.3);
		expect(result.largestStep, sound).toBeLessThan(0.04);
		expect(result.first, sound).toBe(0);
		expect(result.tailPeak, sound).toBe(0);
		if (sound === "Kitchen timer") {
			const samples: number[] = result.signature;
			expect(samples.slice(80, 120).every((sample) => sample === 0)).toBe(true);
			for (const start of [0, 20, 40, 60, 120, 140, 160, 180])
				expect(
					samples
						.slice(start, start + 12)
						.some((sample) => Math.abs(sample) > 500),
				).toBe(true);
		}
		signatures.add(JSON.stringify(result.signature));
	}
	expect(signatures.size).toBe(options.length);
	await select.selectOption("Music box");
	await page.getByLabel(/Timer volume/).fill("40");
	await page
		.getByRole("button", { name: "Save preferences", exact: true })
		.click();
	await expect(page.getByText("Preferences saved")).toBeVisible();
	await page.reload();
	await expect(select).toHaveValue("Music box");
	await expect(page.getByLabel(/Timer volume/)).toHaveValue("40");
	const mute = page.getByRole("checkbox", { name: "Mute timer sounds" });
	await mute.check();
	await expect(page.getByLabel(/Timer volume/)).toBeDisabled();
	await expect(page.getByLabel(/Timer volume/)).toHaveCSS(
		"filter",
		"grayscale(1)",
	);
	await expect(page.getByLabel(/Timer volume/)).toHaveCSS("opacity", "0.5");
	await expect(
		page.getByRole("button", { name: "Preview sound", exact: true }),
	).toBeDisabled();
	await page
		.getByRole("button", { name: "Save preferences", exact: true })
		.click();
	await expect(page.getByText("Preferences saved")).toBeVisible();
	await page.reload();
	await expect(mute).toBeChecked();
	await expect(select).toHaveValue("Music box");
	await expect(page.getByLabel(/Timer volume/)).toHaveValue("40");
	await expect(page.getByLabel(/Timer volume/)).toBeDisabled();
	await expect(
		page.getByRole("button", { name: "Preview sound", exact: true }),
	).toBeDisabled();
	await mute.uncheck();
	await expect(page.getByLabel(/Timer volume/)).toBeEnabled();
	await expect(
		page.getByRole("button", { name: "Preview sound", exact: true }),
	).toBeEnabled();
	await page
		.getByRole("button", { name: "Save preferences", exact: true })
		.click();
	await expect(page.getByText("Preferences saved")).toBeVisible();
	await page.reload();
	await expect(mute).not.toBeChecked();
	await expect(select).toHaveValue("Music box");
	await expect(page.getByLabel(/Timer volume/)).toHaveValue("40");
	await expect(page.getByLabel(/Timer volume/)).toBeEnabled();
});

test("legacy muted timer preferences stay silent with a separate mobile volume control", async ({
	page,
}) => {
	await page.setViewportSize({ width: 320, height: 800 });
	await restoreProfile(
		page,
		JSON.stringify({
			...initial,
			timerSound: "Mute",
			timerVolume: 55,
		}),
	);
	await page.goto("./#settings");
	const sound = page.getByRole("combobox", {
		name: "Timer sound",
		exact: true,
	});
	const mute = page.getByRole("checkbox", { name: "Mute timer sounds" });
	const volume = page.getByLabel(/Timer volume/);
	const preview = page.getByRole("button", {
		name: "Preview sound",
		exact: true,
	});
	await expect(mute).toBeChecked();
	await expect(sound).toHaveValue("Kitchen timer");
	await expect(volume).toHaveValue("55");
	await expect(volume).toBeDisabled();
	await expect(preview).toBeDisabled();
	await sound.selectOption("Kitchen timer");
	await mute.uncheck();
	await expect(volume).toBeEnabled();
	await volume.fill("35");
	await mute.check();
	await expect(mute).toBeChecked();
	await expect(preview).toBeDisabled();
	await page
		.getByRole("button", { name: "Save preferences", exact: true })
		.click();
	await expect(page.getByText("Preferences saved")).toBeVisible();
	await page.reload();
	await expect(mute).toBeChecked();
	await expect(sound).toHaveValue("Kitchen timer");
	await expect(volume).toHaveValue("35");
	await expect(volume).toBeDisabled();
	await expect(preview).toBeDisabled();
	await mute.uncheck();
	await expect(volume).toBeEnabled();
	await expect(preview).toBeEnabled();
	await volume.fill("0");
	await expect(preview).toBeDisabled();
	expect(
		await page.evaluate(() => document.documentElement.scrollWidth),
	).toBeLessThanOrEqual(320);
	const separated = await page
		.locator(".timer-volume-control")
		.evaluate((control) => {
			const mute = control.querySelector(".timer-mute");
			const slider = control.querySelector('input[type="range"]');
			if (!mute || !slider) throw new Error("Missing volume controls");
			return (
				mute.getBoundingClientRect().bottom <=
				slider.getBoundingClientRect().top
			);
		});
	expect(separated).toBe(true);
});

test("kitchen timer plays the previewed sound once and respects separate mute", async ({
	page,
}) => {
	await page.addInitScript(() => {
		const start = OscillatorNode.prototype.start;
		OscillatorNode.prototype.start = function (when) {
			sessionStorage.setItem(
				"tones",
				`${sessionStorage.getItem("tones") ?? ""}:${this.frequency.value}`,
			);
			start.call(this, when);
		};
	});
	const recipe = {
		...blank,
		id: "tea",
		name: "Tea",
		ingredients: "1 cup water",
		steps: "Wait 1 second.",
	};
	await restoreProfile(
		page,
		JSON.stringify({
			...initial,
			entries: [
				{ id: "brew", date: "2026-12-14", slot: "Lunch", servings: 1, recipe },
			],
		}),
	);
	await page.goto("./#settings");
	const sound = page.getByRole("combobox", {
		name: "Timer sound",
		exact: true,
	});
	await expect(sound).toHaveValue("Kitchen timer");
	await page.getByLabel(/Timer volume/).fill("40");
	await page.getByText("Preview sound").click();
	const tones = () => page.evaluate(() => sessionStorage.getItem("tones"));
	await expect.poll(tones).toBeTruthy();
	const preview = await tones();
	await page.goto("./#cook/brew");
	await page.getByText(/Start timer/).click();
	await expect(page.getByText(/Time’s up/)).toBeVisible();
	await expect.poll(tones).toBe(`${preview}${preview}`);
	await page.getByText("Dismiss timer").click();
	await page.goto("./#settings");
	await page.getByLabel(/Timer volume/).fill("40");
	for (const muted of [false, true]) {
		await page
			.getByRole("checkbox", { name: "Mute timer sounds" })
			.setChecked(muted);
		await page.getByText("Save preferences").click();
		await expect(page.getByText("Preferences saved")).toBeVisible();
		await page.reload();
		await expect(sound).toHaveValue("Kitchen timer");
		await expect(
			page.getByRole("checkbox", { name: "Mute timer sounds" }),
		).toBeChecked({ checked: muted });
		await expect(page.getByLabel(/Timer volume/)).toHaveValue("40");
		await page.goto("./#cook/brew");
		await page.getByText(/Start timer/).click();
		await expect(page.getByText(/Time’s up/)).toBeVisible();
		await expect.poll(tones).toBe(`${preview}${preview}${preview}`);
		await page.getByText("Dismiss timer").click();
		await page.goto("./#settings");
	}
});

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
				steps: "Slice.\nBake for 10 minutes.",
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
	await dishes
		.first()
		.getByText(/Start timer/)
		.click();
	await page.reload();
	await expect(dishes.first().getByRole("timer")).toBeVisible();
	await expect(dishes.last().getByRole("timer")).toHaveCount(0);
	await expect(dishes.first()).toContainText("1 of 2 done");
	await expect(dishes.last()).toContainText("0 of 2 done");
	await dishes.last().getByLabel("Slice.").check();
	const finish = dishes.first().getByRole("button", { name: "Finish cooking" });
	page.once("dialog", (dialog) => dialog.dismiss());
	await finish.click();
	await expect(dishes.first().getByRole("timer")).toBeVisible();
	await expect(dishes.first().getByLabel("Slice.")).toBeChecked();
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
	page.once("dialog", (dialog) => dialog.accept());
	await finish.click();
	await page.reload();
	await expect(dishes.first().getByRole("timer")).toHaveCount(0);
	await expect(dishes.first().getByLabel("Slice.")).not.toBeChecked();
	await expect(dishes.last().getByLabel("Slice.")).toBeChecked();
	await page.goto("./#cook/Flexible");
	await expect(dishes.locator("h2")).toHaveText(["Flexible"]);
});

/** Measure the painted outline against neighboring controls and clipping containers. */
async function checkHighlights(page: Page, state: string) {
	await expect(page.locator(".save-toast")).toBeHidden({ timeout: 11000 });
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
				// A fixed bar paints over scrolled content, not alongside it.
				if (
					el.closest("nav") &&
					!other.closest("nav") &&
					getComputedStyle(el.closest("nav") as HTMLElement).position ===
						"fixed"
				)
					continue;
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
		await expect(page.locator(".save-toast")).toHaveText(/Backup restored/);
		await page.addStyleTag({ content: `:root { zoom: ${zoom} }` });
		await checkHighlights(page, "Settings and backup");
		await page.getByRole("link", { name: "Recipes", exact: true }).click();
		if (width === 320) await page.locator(".filter-toggle").click();
		await page.getByRole("button", { name: "Dinner", exact: true }).click();
		if (width === 320) await page.keyboard.press("Escape");
		await checkHighlights(page, "Selected meal type and recipe cards");
		await page.locator(".filter-toggle").click();
		await checkHighlights(page, "Expanded filters");
		const ingredientFilter = page.getByRole("group", {
			name: "Include ingredients",
			exact: true,
		});
		await ingredientFilter.locator("summary").click();
		await checkHighlights(page, "Ingredient filter multiselect");
		await ingredientFilter.locator("summary").click();
		if (width === 320) await page.keyboard.press("Escape");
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
	await page.goto("./#recipes");
	const cards = page.locator(".recipe-card");
	const caesar = cards.filter({ hasText: "Chicken Caesar Salad" });
	await page.locator(".filter-toggle").click();
	await page.getByRole("button", { name: "Breakfast", exact: true }).click();
	await expect(caesar).toHaveCount(0);
	for (const meal of ["Lunch", "Dinner"]) {
		await page.getByRole("button", { name: meal, exact: true }).click();
		await expect(caesar).toBeVisible();
	}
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
	await page.keyboard.press("Escape");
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
		await page.locator(".filter-toggle").click();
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
		if (width === 320) await page.keyboard.press("Escape");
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
			await page.getByText("Add to plan").click();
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
		if (width === 320) {
			await expect(page.getByText("1 eggs")).toBeHidden();
			await page.locator(".cook-ingredients summary").click();
		}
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
			.getByText("Add to plan")
			.click();
		await page.getByText("Add to week").click();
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
	for (const name of ["Shakshouka", "French Toast", "French Toast"]) {
		await page
			.locator("article")
			.filter({ has: page.getByRole("heading", { name, exact: true }) })
			.getByText("Add to plan")
			.click();
		await page.getByText("Add to week").click();
	}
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
		.getByText("Add to plan")
		.click();
	await page.getByText("Add to week").click();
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
		.getByText("Add to plan")
		.click();
	await page.getByText("Add to week").click();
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
		.getByText("Add to plan")
		.click();
	await page.getByText("Add to week").click();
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
	await page.goto("./#recipes");
	await page.getByText("Add to plan").first().click();
	await page.getByText("Add to week").click();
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
		.getByRole("button", { name: "Add to plan", exact: true })
		.click();
	await page.getByText("Add to week").click();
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
	test(`planner browses four-week windows with standard week controls at ${width}px`, async ({
		page,
	}) => {
		await page.clock.setFixedTime(new Date("2026-12-30T12:00:00"));
		await page.setViewportSize({ width, height: 900 });
		await restoreProfile(page, JSON.stringify({ ...initial, start: 1 }));
		await page.getByRole("link", { name: "Planner", exact: true }).click();
		const browse = page.getByRole("region", { name: "Browse planned weeks" });
		const heading = page.getByRole("heading", { name: "Meal planner" });
		const bottom = await browse.evaluate(
			(el) => el.getBoundingClientRect().bottom,
		);
		expect(
			await heading.evaluate((el) => el.getBoundingClientRect().top),
		).toBeGreaterThanOrEqual(bottom);
		const dates = browse.locator("strong");
		const weeks = page.locator(".week-title");
		const reset = browse.getByRole("button", {
			name: "This week",
			exact: true,
		});
		await expect(weeks).toHaveCount(4);
		await expect(weeks.first()).toHaveAttribute("href", "#week/2026-12-28");
		await expect(weeks.first()).toHaveAttribute("aria-current", "date");
		await expect(dates).toContainText("Dec 28");
		await expect(dates).toContainText("Jan 24");
		await expect(reset).toHaveCount(0);
		await page.evaluate(() => document.fonts.ready);
		const next = browse.getByRole("button", { name: "Next week" });
		const previous = browse.getByRole("button", { name: "Previous week" });
		const position = await next.boundingBox();
		if (!position) throw new Error("Missing next-week button");
		expect(position.width).toBeGreaterThanOrEqual(44);
		expect(position.height).toBeGreaterThanOrEqual(44);
		await next.click();
		await expect(weeks.first()).toHaveAttribute("href", "#week/2027-01-04");
		await expect(dates).toContainText("Jan 4");
		await expect(dates).toContainText("Jan 31");
		await expect(page.locator(".week-title[aria-current]")).toHaveCount(0);
		await expect(reset).toBeVisible();
		const awayPosition = await next.boundingBox();
		if (!awayPosition) throw new Error("Missing next-week button");
		expect(Math.abs(awayPosition.y - position.y)).toBeLessThan(1);
		expect(awayPosition.x).toBe(position.x);
		await next.click();
		await expect(weeks.first()).toHaveAttribute("href", "#week/2027-01-11");
		await previous.click();
		await expect(weeks.first()).toHaveAttribute("href", "#week/2027-01-04");
		await reset.click();
		await expect(weeks.first()).toHaveAttribute("href", "#week/2026-12-28");
		await expect(reset).toHaveCount(0);
		const resetPosition = await next.boundingBox();
		if (!resetPosition) throw new Error("Missing next-week button");
		expect(Math.abs(resetPosition.y - position.y)).toBeLessThan(1);
		expect(resetPosition.x).toBe(position.x);
		await previous.click();
		await expect(weeks.first()).toHaveAttribute("href", "#week/2026-12-21");
		await expect(dates).toContainText("Dec 21");
		await expect(dates).toContainText("Jan 17");
		await expect(
			page.locator(".week-block").first().locator(".add-tile"),
		).toHaveCount(0);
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
	await page.getByRole("button", { name: "Previous week" }).click();
	const pastWeek = page.locator(".week-block").first();
	await expect(pastWeek.locator(".add-tile")).toHaveCount(0);
	await expect(
		pastWeek.locator('.week-calendar [data-slot="Lunch"][data-filled="true"]'),
	).toHaveText("1");
	await pastWeek.locator(".week-calendar a").last().click();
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
	await page.getByText("Add to plan").first().click();
	await page.getByText("Add to week").click();
	await page.getByText("View plan").click();
	await expect(page.locator("[data-meal-slot]")).toHaveCount(7);
	await expect(page.locator('[data-meal-slot="Dinner"]')).toHaveCount(0);
	await expect(page.locator(".planned-meal")).toHaveCount(2);
	await page.getByText("Edit meal").first().click();
	const meal = page.getByRole("combobox", { name: "Meal", exact: true });
	await expect(meal).toHaveValue("Lunch");
	await expect(meal.locator("option:enabled")).toHaveText(["Lunch"]);
	await page.getByRole("link", { name: "Planner" }).click();
	await page.getByRole("button", { name: "Previous week" }).click();
	await page.getByRole("button", { name: "Previous week" }).click();
	await expect(
		page.locator('.week-calendar [data-slot="Dinner"][data-filled="true"]'),
	).toHaveText("1");
	for (const offset of [-14, 14]) {
		await page.goto(`./#week/${shift(today(), offset)}`);
		await expect(page.locator(".planned-meal")).toHaveCount(offset < 0 ? 1 : 0);
	}
});
