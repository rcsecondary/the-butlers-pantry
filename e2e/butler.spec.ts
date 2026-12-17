import { expect, test } from "@playwright/test";

test("Butler navigation sits below the planner heading and fits narrow screens", async ({
	page,
}) => {
	await page.goto("./#week");
	const title = page.getByRole("heading", { name: "Meal planner" });
	const launch = page.getByRole("link", { name: /Plan with The Butler/ });
	const back = page.getByRole("link", { name: "Back to planner" });
	for (const width of [320, 768, 1440]) {
		await page.setViewportSize({ width, height: 800 });
		await expect(title).toBeVisible();
		await page.evaluate(() => document.fonts.ready);
		const heading = await title.boundingBox();
		if (!heading) throw new Error("Missing planner title");
		expect((await launch.boundingBox())?.y).toBeGreaterThanOrEqual(
			heading.y + heading.height,
		);
		for (const link of [launch, back]) {
			await expect(link).toBeVisible();
			expect(
				await link.evaluate((el) => {
					const rect = el.getBoundingClientRect();
					const label = el.querySelector("span");
					const range = document.createRange();
					if (!label) return false;
					range.selectNodeContents(label);
					return (
						rect.height >= 44 &&
						rect.left >= 0 &&
						rect.right <= innerWidth &&
						el.scrollWidth <= el.clientWidth &&
						range.getClientRects().length === 1
					);
				}),
			).toBe(true);
			await link.click();
		}
		await expect(title).toBeVisible();
	}
});

test("Butler thumbnails stay beside the title when a swap loses its photo", async ({
	page,
}) => {
	let offline = false;
	await page.route(/^https:\/\//, (route) =>
		offline
			? route.abort()
			: route.fulfill({
					contentType: "image/svg+xml",
					body: '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200"/>',
				}),
	);
	await page.goto("./#butler");
	await page.getByLabel("Plan for").selectOption("next");
	await page.getByText("Suggest my week").click();
	const meal = page.locator(".butler section").first();
	const photo = meal.locator("img");
	await photo.scrollIntoViewIfNeeded();
	await photo.evaluate((img: HTMLImageElement) => img.decode());
	for (const width of [1440, 320]) {
		await page.setViewportSize({ width, height: 800 });
		const box = await photo.boundingBox();
		const title = await meal.locator("h2").boundingBox();
		if (!box || !title) throw new Error("Missing photo or title");
		expect(box.width).toBeLessThanOrEqual(80);
		expect(box.height).toBeCloseTo(box.width);
		expect(box.x + box.width).toBeLessThan(title.x);
		expect(box.y + box.height).toBeGreaterThan(title.y);
	}
	const size = await photo.evaluate((img) => img.clientWidth);
	offline = true;
	await meal.getByText("Swap", { exact: true }).click();
	await expect(meal.locator(".butler-photo svg")).toBeVisible();
	expect(
		await meal.locator(".butler-photo").evaluate((el) => el.clientWidth),
	).toBe(size);
});

test("Butler warns before replacing only accepted meals and supports Undo", async ({
	page,
}) => {
	await page.setViewportSize({ width: 320, height: 800 });
	await page.goto("./#butler");
	const next = page.getByLabel("Plan for");
	await next.selectOption("next");
	const style = page.locator(".butler-style select");
	await expect(style).toBeVisible();
	expect(
		await style.evaluate((el) => {
			const panel = el.closest(".butler-style")?.getBoundingClientRect();
			const rect = el.getBoundingClientRect();
			return panel
				? Math.min(rect.left - panel.left, panel.right - rect.right)
				: 0;
		}),
	).toBeGreaterThanOrEqual(10);
	expect(
		await page.evaluate(() => document.documentElement.scrollWidth),
	).toBeLessThanOrEqual(320);
	const suggest = page.getByText("Suggest my week");
	await suggest.click();
	const titles = await page.locator(".butler section h2").allTextContents();
	await page.getByText("Add 7 meals to next week").click();
	await expect(
		page.getByText(titles[0], { exact: true }).first(),
	).toBeVisible();
	await page.goto("./#butler");
	await next.selectOption("next");
	await expect(page.locator(".butler-warning")).toContainText(titles[0]);
	await suggest.click();
	await expect(
		page.locator(".butler section .butler-warning").first(),
	).toContainText(titles[0]);
	await page.getByText("Remove", { exact: true }).first().click();
	const review = page.getByText("Review replacements");
	page.once("dialog", (d) => d.dismiss());
	await review.click();
	await expect(review).toBeVisible();
	page.once("dialog", (d) => d.accept());
	await review.click();
	await expect(
		page.getByText(titles[0], { exact: true }).first(),
	).toBeVisible();
	await expect(page.getByText(titles[1], { exact: true })).toHaveCount(0);
	await page.getByRole("button", { name: "Undo", exact: true }).click();
	await expect(
		page.getByText(titles[1], { exact: true }).first(),
	).toBeVisible();
});

test("Butler keeps drafts private until acceptance and saves a reversible week", async ({
	page,
}) => {
	await page.setViewportSize({ width: 320, height: 800 });
	await page.goto("./#settings");
	await page.locator(".butler summary").click();
	const persona = page.getByRole("combobox", { name: "Cooking style" });
	await expect(persona).toHaveValue("Balanced cook");
	const names = await persona.locator("option").allTextContents();
	expect(names).toEqual([...names].sort());
	await page
		.getByRole("combobox", { name: "Cooking style" })
		.selectOption("Traveler");
	await page.getByText("Save cooking style").click();
	await page.reload();
	await page.getByRole("link", { name: "Planner", exact: true }).click();
	await page.getByText("Plan with The Butler").click();
	await expect(persona).toHaveValue("Traveler");
	await expect(persona.locator("option")).toHaveText(names);
	await expect(page.locator(".butler")).toContainText("Traveler");
	await page.getByLabel("Plan for").selectOption("next");
	await page
		.getByRole("group", { name: "Days at home" })
		.getByRole("checkbox")
		.first()
		.uncheck();
	await page.getByText("Suggest my week").click();
	const meals = page.locator(".butler section");
	await expect(meals).toHaveCount(6);
	await expect(
		meals
			.locator(".butler-tip strong")
			.filter({ hasText: /Microwavable|Canned/ })
			.first(),
	).toBeVisible();
	const first = meals.first();
	const option = meals.getByRole("checkbox").first();
	await option.check();
	const product = await option.evaluate((el) =>
		(el as HTMLInputElement).labels?.[0].textContent?.trim(),
	);
	if (!product) throw new Error("Missing shortcut label");
	await page.getByText("Groceries for these suggestions").click();
	await expect(page.locator(".butler ul")).toContainText(product, {
		ignoreCase: true,
	});
	const details = page.locator(".butler-tip summary").first();
	await details.press("Enter");
	await expect(page.locator(".butler-tip p").first()).toBeVisible();
	for (const width of [320, 360, 390, 480, 600, 768, 900, 1024, 1440]) {
		await page.setViewportSize({ width, height: 800 });
		const columns = await page
			.locator(".butler-groceries li")
			.evaluateAll(
				(rows) =>
					new Set(
						rows.map((row) => Math.round(row.getBoundingClientRect().left)),
					).size,
			);
		if (width === 320) expect(columns).toBe(1);
		if (width === 1440) expect(columns).toBeGreaterThan(1);
		const insets = await page
			.locator(".butler-prep, .butler-groceries")
			.evaluateAll((panels) =>
				panels.map((panel) => {
					const outer = panel.getBoundingClientRect();
					const inner = panel.querySelector("summary")?.getBoundingClientRect();
					return inner
						? Math.min(inner.left - outer.left, outer.right - inner.right)
						: 0;
				}),
			);
		expect(Math.min(...insets)).toBeGreaterThanOrEqual(10);
		const wrapped = await page
			.locator(".butler-actions button,.butler-toolbar button")
			.evaluateAll((buttons) =>
				buttons
					.filter((button) => {
						const range = document.createRange();
						range.selectNodeContents(button);
						return range.getClientRects().length > 1;
					})
					.map((button) => button.textContent),
			);
		expect(wrapped, `Wrapped actions at ${width}px`).toEqual([]);
		expect(
			await page.evaluate(() => document.documentElement.scrollWidth),
		).toBeLessThanOrEqual(width);
		expect(
			await page
				.locator(".butler-actions button,.butler-toolbar button,.butler-tip")
				.evaluateAll((nodes) =>
					nodes
						.filter((n) => n.scrollWidth > n.clientWidth + 1)
						.map((n) => n.textContent),
				),
		).toEqual([]);
	}
	await page.setViewportSize({ width: 320, height: 800 });
	await page.getByText("Groceries for these suggestions").click();
	await option.uncheck();
	const title = await first.locator("h2").textContent();
	if (!title) throw new Error("Expected a suggested recipe");
	await first.getByLabel("Servings").fill("3");
	await first.getByText("Lock", { exact: true }).click();
	await meals.last().getByText("Remove").click();
	await page.getByText("Regenerate unlocked").click();
	await expect(first.locator("h2")).toHaveText(title);
	await expect(first.getByLabel("Servings")).toHaveValue("3");
	await page.getByText("Groceries for these suggestions").click();
	await expect(page.locator(".butler li").first()).toBeVisible();
	expect(
		await page.evaluate(() => document.documentElement.scrollWidth),
	).toBeLessThanOrEqual(320);
	await page.getByText("Add 5 meals to next week").click();
	await expect(page.getByText(title, { exact: true }).first()).toBeVisible();
	await page.getByRole("button", { name: "Undo", exact: true }).click();
	await expect(page.getByText("Change undone")).toBeVisible();
	await page.reload();
	await expect(page.getByText(title, { exact: true })).toHaveCount(0);
});
