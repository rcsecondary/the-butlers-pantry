import { expect, test } from "@playwright/test";
import { choices, filters, matches } from "../src/domain/discovery";
import { portions, publication, starters } from "../src/domain/recipes";
import { recipeSharePath } from "../src/domain/sharing";

test("Settings links to the current release and back without a week picker", async ({
	page,
}) => {
	await page.setViewportSize({ width: 320, height: 700 });
	await page.goto("./#settings");
	const version = await page
		.locator("dt:text-is('Version') + dd")
		.textContent();
	await page.getByRole("link", { name: /View changelog/ }).click();
	await expect(page).toHaveURL(/#changelog$/);
	await page.reload();
	await expect(page.locator("main h2").first()).toHaveText(
		`Version ${version}`,
	);
	await expect(page.locator("main li").first()).toBeVisible();
	await expect(page.locator(".week-switch")).toHaveCount(0);
	await page.getByRole("link", { name: /Back to settings/ }).click();
	await expect(
		page.getByRole("link", { name: /View changelog/ }),
	).toBeVisible();
});

test("phone headers reserve safe-area breathing room without changing desktop spacing", async ({
	page,
}) => {
	await page.goto("./");
	await expect(page.locator('meta[name="viewport"]')).toHaveAttribute(
		"content",
		/viewport-fit=cover/,
	);
	for (const width of [320, 390, 1280]) {
		await page.setViewportSize({ width, height: 900 });
		const geometry = await page.locator("header").evaluate((header) => {
			const brand = header.querySelector(".brand");
			if (!brand) throw new Error("Missing brand");
			return {
				padding: Number.parseFloat(getComputedStyle(header).paddingTop),
				clearance:
					brand.getBoundingClientRect().top -
					header.getBoundingClientRect().top,
			};
		});
		if (width < 840) {
			expect(geometry.padding).toBeGreaterThanOrEqual(29);
			expect(geometry.clearance).toBeGreaterThanOrEqual(29);
		} else expect(geometry.padding).toBe(16);
		expect(
			await page.evaluate(() => document.documentElement.scrollWidth),
		).toBeLessThanOrEqual(width);
	}
});

test("shared recipe pages provide initial preview metadata and open a fresh recipient's planner", async ({
	page,
	request,
	baseURL,
}) => {
	const recipe = starters[0];
	if (!baseURL) throw new Error("Missing base URL");
	const link = new URL(recipeSharePath(recipe), baseURL).href;
	const response = await request.get(link);
	expect(response.ok()).toBe(true);
	const html = await response.text();
	const metadata = await page.evaluate((source) => {
		const document = new DOMParser().parseFromString(source, "text/html");
		return Object.fromEntries(
			Array.from(document.querySelectorAll("meta[property]"), (element) => [
				element.getAttribute("property"),
				element.getAttribute("content"),
			]),
		);
	}, html);
	expect(metadata["og:title"]).toBe(recipe.name);
	expect(metadata["og:image"]).toBe(publication(recipe)?.photo);
	expect(metadata["og:description"]).toContain(`Serves ${recipe.servings}`);
	expect(metadata["og:url"]).toBe(
		`https://rcsecondary.github.io/the-butlers-pantry/${recipeSharePath(recipe)}`,
	);
	await page.goto(link);
	await expect(page).toHaveURL(new RegExp(`#recipe/${recipe.id}$`));
	await expect(
		page.getByRole("heading", { name: recipe.name, exact: true }),
	).toBeVisible();
	await expect(page.getByLabel("Servings", { exact: true })).toHaveValue(
		String(recipe.servings),
	);
	await page.reload();
	await expect(
		page.getByRole("heading", { name: recipe.name, exact: true }),
	).toBeVisible();
	await page.getByRole("button", { name: "Add to plan", exact: true }).click();
	await page.getByRole("button", { name: "Add to week", exact: true }).click();
	await expect(page).toHaveURL(/#recipes$/);
	await expect(
		page.getByRole("heading", { name: "Recipe book" }),
	).toBeVisible();
	await page.reload();
	await expect(
		page.getByRole("heading", { name: recipe.name, exact: true, level: 1 }),
	).toHaveCount(0);
	await page.getByRole("link", { name: "Planner", exact: true }).click();
	await expect(page.locator(".week-block").first()).toContainText(recipe.name);
	await expect(page.getByRole("status")).toContainText("Ready offline", {
		timeout: 15000,
	});
	await page.goto(link);
	await expect(
		page.getByRole("heading", { name: recipe.name, exact: true, level: 1 }),
	).toBeVisible();
	await page
		.getByRole("button", { name: "Back to recipes", exact: true })
		.click();
	await expect(page).toHaveURL(/#recipes$/);
});

test("Share stays in the top corner and cooking columns adapt to available space", async ({
	page,
}) => {
	await page.goto("./#recipes");
	const card = page.locator(".recipe-card").first();
	for (const panel of [card, page.locator(".recipe-detail")]) {
		const share = panel.getByRole("button", { name: /^Share / });
		await expect(share).toBeVisible();
		await expect(share).toHaveText("");
		const box = await panel.boundingBox();
		const icon = await share.boundingBox();
		if (!box || !icon) throw new Error("Missing share geometry");
		expect(icon.width).toBe(icon.height);
		expect(icon.y - box.y).toBeLessThan(40);
		expect(box.x + box.width - icon.x - icon.width).toBeLessThan(40);
		if (panel === card) await card.getByText("View recipe").click();
	}
	for (const width of [1280, 320]) {
		await page.setViewportSize({ width, height: 850 });
		const ingredients = await page.locator(".cook-ingredients").boundingBox();
		const steps = await page.locator(".cook-directions").boundingBox();
		if (!ingredients || !steps) throw new Error("Missing cooking panels");
		if (width === 1280)
			expect(steps.x).toBeGreaterThan(ingredients.x + ingredients.width);
		else expect(steps.y).toBeGreaterThan(ingredients.y + ingredients.height);
		expect(
			await page.evaluate(() => document.documentElement.scrollWidth),
		).toBeLessThanOrEqual(width);
	}
});

test("recipe sharing copies a canonical link and exposes a selectable link when clipboard access fails", async ({
	page,
}) => {
	const recipe = starters[0];
	await page.addInitScript(() => {
		Object.defineProperty(navigator, "share", {
			configurable: true,
			value: undefined,
		});
		Object.defineProperty(navigator, "clipboard", {
			configurable: true,
			value: {
				writeText: async (url: string) => {
					sessionStorage.setItem("copied", url);
				},
			},
		});
	});
	await page.goto("./#recipes");
	const card = page.locator(".recipe-card").filter({
		has: page.getByRole("heading", { name: recipe.name, exact: true }),
	});
	await card
		.getByRole("button", { name: `Share ${recipe.name}`, exact: true })
		.click();
	await expect(page.locator(".save-toast")).toContainText(
		"Recipe link copied.",
	);
	await expect(card.getByText("Recipe link copied.")).toHaveCount(0);
	const toast = await page.locator(".save-toast").boundingBox();
	expect(toast?.height).toBeLessThanOrEqual(44);
	expect(toast?.width).toBeLessThan(200);
	const copied = await page.evaluate(() => sessionStorage.getItem("copied"));
	expect(copied).toBe(new URL(recipeSharePath(recipe), page.url()).href);
	await page.evaluate(() => {
		Object.defineProperty(navigator, "clipboard", {
			configurable: true,
			value: {
				writeText: async () => {
					throw new DOMException("Denied", "NotAllowedError");
				},
			},
		});
	});
	await card
		.getByRole("button", { name: `Share ${recipe.name}`, exact: true })
		.click();
	await expect(card.getByRole("alert")).toContainText("Could not share");
	const fallback = card.getByRole("textbox", {
		name: `Share link for ${recipe.name}`,
	});
	await expect(fallback).toHaveValue(copied ?? "");
	await expect(fallback).toHaveAttribute("readonly", "");
	await fallback.focus();
	expect(
		await fallback.evaluate(
			(input) =>
				input instanceof HTMLInputElement &&
				input.selectionEnd === input.value.length &&
				input.selectionStart === 0,
		),
	).toBe(true);
});

test("phone instructions prioritize directions and keep navigation labels on one line", async ({
	page,
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto(`./#recipe/${starters[0].id}`);
	await expect(page.locator(".week-switch")).toBeHidden();
	const ingredients = page.locator(".cook-ingredients");
	await expect(ingredients.locator("ul")).toBeHidden();
	await expect(page.locator(".cook-directions ol li").first()).toBeInViewport();
	await ingredients.locator("summary").click();
	await expect(ingredients.locator("ul")).toBeVisible();
	await page.evaluate(() => document.fonts.ready);
	for (const width of [320, 360, 375, 390, 430, 568, 760]) {
		await page.setViewportSize({ width, height: 844 });
		expect(
			await page.locator("header nav a").evaluateAll(
				(links) =>
					links.length === 5 &&
					links.every((link) => {
						const range = document.createRange();
						if (!link.lastChild) return false;
						range.selectNodeContents(link.lastChild);
						const text = range.getBoundingClientRect();
						const box = link.getBoundingClientRect();
						return (
							range.getClientRects().length === 1 &&
							text.left >= box.left &&
							text.right <= box.right
						);
					}),
			),
			`Navigation at ${width}px`,
		).toBe(true);
	}
});

test("step timers have space below the instruction", async ({ page }) => {
	const recipe = starters.find((r) => /\b\d+ minutes\b/.test(r.steps));
	if (!recipe) throw new Error("No timed recipe");
	await page.goto(`./#recipe/${recipe.id}`);
	const timer = page.locator(".cook-directions li label + button").first();
	await expect(timer).toBeVisible();
	for (const width of [320, 390, 768, 1440]) {
		await page.setViewportSize({ width, height: 800 });
		expect(
			await timer.evaluate(
				(b) =>
					b.getBoundingClientRect().top -
					(b.previousElementSibling?.getBoundingClientRect().bottom ??
						Infinity),
			),
		).toBeGreaterThanOrEqual(7);
	}
});

test("screen awake feedback leaves cooking controls and servings intact", async ({
	page,
}) => {
	await page.addInitScript(() => {
		let deny = false;
		Object.defineProperty(navigator, "wakeLock", {
			value: {
				request: async () => {
					deny = !deny;
					if (!deny) throw new DOMException("Denied", "NotAllowedError");
					return Object.assign(new EventTarget(), { release: async () => {} });
				},
			},
		});
	});
	await page.goto(`./#recipe/${starters[0].id}`);
	const awake = page.getByRole("button", { name: "Keep screen awake" });
	await expect(awake).toBeVisible();
	await page.evaluate(() => document.fonts.ready);
	const controls = () =>
		page.locator(".cook-tools button,.cook-workspace").evaluateAll((nodes) =>
			nodes.map((node) => {
				const { x, y, width, height } = node.getBoundingClientRect();
				return [x, Math.round(y + scrollY), width, height];
			}),
		);
	const toast = page.locator(".save-toast");
	for (const width of [
		320, 360, 375, 390, 430, 568, 640, 760, 761, 768, 820, 1024, 1280, 1440,
		1920,
	]) {
		await page.setViewportSize({ width, height: width === 568 ? 320 : 850 });
		const before = await controls();
		await awake.press("Enter");
		await expect(awake).toHaveAttribute("aria-pressed", "true");
		expect(await controls()).toEqual(before);
		await awake.press("Enter");
		await awake.press("Enter");
		await expect(toast).toContainText("could not keep");
		expect(await controls()).toEqual(before);
		expect(
			await page.locator(".portion-actions label").evaluate((label) => {
				const text = document.createRange();
				if (!label.firstChild) return false;
				text.selectNodeContents(label.firstChild);
				const input = label.querySelector("input");
				return (
					input &&
					text.getClientRects().length === 1 &&
					text.getBoundingClientRect().right <
						input.getBoundingClientRect().left &&
					document.documentElement.scrollWidth <= innerWidth
				);
			}),
		).toBe(true);
		expect(
			await toast.evaluate((el) => {
				const rect = el.getBoundingClientRect();
				const nav = document.querySelector("header nav");
				const limit =
					nav && getComputedStyle(nav).position === "fixed"
						? nav.getBoundingClientRect().top
						: innerHeight;
				return Math.min(
					rect.left,
					innerWidth - rect.right,
					rect.top,
					limit - rect.bottom,
				);
			}),
			`Notification clearance at ${width}px`,
		).toBeGreaterThanOrEqual(0);
		if (width === 320) {
			const bar = toast.locator(".toast-clock");
			const start = await bar.evaluate(
				(el) => el.getBoundingClientRect().width,
			);
			expect(start).toBeGreaterThan(0);
			await expect
				.poll(() => bar.evaluate((el) => el.getBoundingClientRect().width))
				.toBeLessThan(start);
		}
		await toast.getByRole("button").click();
	}
	await page.emulateMedia({ reducedMotion: "reduce" });
	await awake.press("Enter");
	await awake.press("Enter");
	await awake.press("Enter");
	await expect(toast.locator(".toast-clock")).toHaveCSS(
		"animation-name",
		"none",
	);
	await expect(toast).toBeHidden();
});

test("mobile sharing offers choices before copying without the native sheet", async ({
	page,
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.addInitScript(() => {
		Object.defineProperty(navigator, "share", { value: undefined });
		Object.defineProperty(navigator, "clipboard", {
			value: {
				writeText: async (text: string) =>
					sessionStorage.setItem("copied", text),
			},
		});
	});
	await page.goto(`./#recipe/${starters[0].id}`);
	await page.getByRole("button", { name: /^Share / }).click();
	const sheet = page.getByRole("dialog");
	await expect(sheet.getByRole("link", { name: "Messages" })).toHaveAttribute(
		"href",
		/^sms:/,
	);
	await expect(sheet.getByRole("link", { name: "Email" })).toHaveAttribute(
		"href",
		/^mailto:/,
	);
	expect(
		await page.evaluate(() => sessionStorage.getItem("copied")),
	).toBeNull();
	await sheet.getByText("Copy link").click();
	expect(await page.evaluate(() => sessionStorage.getItem("copied"))).toBe(
		new URL(recipeSharePath(starters[0]), page.url()).href,
	);
});

for (const outcome of ["shared", "cancelled", "failed"])
	test(`native recipe sharing handles ${outcome} outcomes`, async ({
		page,
	}) => {
		const recipe = starters[0];
		await page.addInitScript((result) => {
			Object.defineProperty(navigator, "share", {
				configurable: true,
				value: async (data: ShareData) => {
					sessionStorage.setItem("shared", JSON.stringify(data));
					if (result !== "shared")
						throw new DOMException(
							result,
							result === "cancelled" ? "AbortError" : "NotAllowedError",
						);
				},
			});
		}, outcome);
		await page.goto(`./#recipe/${recipe.id}`);
		const share = page.getByRole("button", {
			name: `Share ${recipe.name}`,
			exact: true,
		});
		await share.click();
		await expect(share).toBeEnabled();
		const payload = await page.evaluate(() =>
			JSON.parse(sessionStorage.getItem("shared") ?? "null"),
		);
		expect(payload).toEqual({
			title: recipe.name,
			url: new URL(recipeSharePath(recipe), page.url()).href,
		});
		if (outcome === "failed")
			await expect(
				page.getByRole("textbox", { name: `Share link for ${recipe.name}` }),
			).toHaveValue(payload.url);
		else {
			await expect(page.locator(".recipe-share [role='alert']")).toHaveCount(0);
			await expect(page.locator(".recipe-share input")).toHaveCount(0);
		}
	});

test("invalid shared links are explicit and personal recipe copies are not shareable", async ({
	page,
}) => {
	await page.goto("./#recipe/unknown-recipe");
	await expect(page.getByRole("alert")).toContainText(
		"shared recipe was not found",
	);
	await page.getByRole("link", { name: "Back to recipes" }).click();
	const recipe = starters[0];
	await page.goto(`./#recipe/${recipe.id}`);
	await expect(
		page.getByRole("heading", { name: recipe.name, exact: true, level: 1 }),
	).toBeVisible();
	await page.getByRole("button", { name: "Make a copy", exact: true }).click();
	await page.getByRole("button", { name: "Save recipe", exact: true }).click();
	const card = page.locator(".recipe-card").filter({
		has: page.getByRole("heading", {
			name: `${recipe.name} copy`,
			exact: true,
		}),
	});
	await expect(card).toBeVisible();
	await expect(card.getByRole("button", { name: /^Share / })).toHaveCount(0);
	await card.getByRole("button", { name: "View recipe", exact: true }).click();
	await expect(
		page.getByRole("heading", {
			name: `${recipe.name} copy`,
			exact: true,
			level: 1,
		}),
	).toBeVisible();
	await expect(page.getByRole("button", { name: /^Share / })).toHaveCount(0);
});

test("tab favicons and transparent header logo load without duplicated base paths", async ({
	page,
	request,
}) => {
	await page.goto("./");
	for (const link of await page.locator('link[rel*="icon"]').all()) {
		const href = await link.getAttribute("href");
		if (!href) throw new Error("Missing icon URL");
		const url = new URL(href, page.url());
		expect(url.pathname).toMatch(/^\/the-butlers-pantry\/[^/]+\.(png|ico)$/);
		const response = await request.get(url.href);
		expect(response.ok()).toBe(true);
		expect(response.headers()["content-type"]).toMatch(/^image\//);
	}
	const brand = page.getByRole("link", {
		name: "The Butler's Pantry",
		exact: true,
	});
	await expect(brand).toHaveAttribute("href", "#today");
	const logo = brand.locator("img");
	await expect(logo).toHaveAttribute(
		"src",
		"/the-butlers-pantry/logo-header.png",
	);
	await expect(logo).toHaveAttribute("alt", "");
	const artwork = await logo.evaluate(async (element) => {
		if (!(element instanceof HTMLImageElement)) throw new Error("Missing logo");
		await element.decode();
		const canvas = document.createElement("canvas");
		canvas.width = element.naturalWidth;
		canvas.height = element.naturalHeight;
		const context = canvas.getContext("2d");
		if (!context) throw new Error("Canvas unavailable");
		context.drawImage(element, 0, 0);
		const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
		let left = canvas.width,
			top = canvas.height,
			right = 0,
			bottom = 0;
		let wrongColor = 0;
		for (let y = 0; y < canvas.height; y++) {
			for (let x = 0; x < canvas.width; x++) {
				const i = (y * canvas.width + x) * 4;
				if (pixels[i + 3] < 250) continue;
				left = Math.min(left, x);
				right = Math.max(right, x);
				top = Math.min(top, y);
				bottom = Math.max(bottom, y);
				if (
					Math.abs(pixels[i] - 18) > 2 ||
					Math.abs(pixels[i + 1] - 74) > 2 ||
					Math.abs(pixels[i + 2] - 45) > 2
				)
					wrongColor++;
			}
		}
		return {
			cornerAlpha: pixels[3],
			width: (right - left) / canvas.width,
			height: (bottom - top) / canvas.height,
			inkBottom: (bottom + 1) / canvas.height,
			wrongColor,
		};
	});
	expect(artwork.cornerAlpha).toBe(0);
	expect(artwork.width).toBeGreaterThan(0.9);
	expect(artwork.height).toBeGreaterThan(0.9);
	expect(artwork.wrongColor).toBe(0);
	for (const width of [320, 1280]) {
		await page.setViewportSize({ width, height: 900 });
		await expect(logo).toBeVisible();
		expect(
			await logo.evaluate(
				(image) =>
					image instanceof HTMLImageElement &&
					image.complete &&
					image.naturalWidth === 256,
			),
		).toBe(true);
		expect(
			await page.evaluate(() => document.documentElement.scrollWidth),
		).toBeLessThanOrEqual(width);
		await page.evaluate(() => document.fonts.ready);
		const alignment = await brand.evaluate((element) => {
			const image = element.querySelector("img");
			const title = element.querySelector("span");
			if (!image || !title) throw new Error("Missing brand image or title");
			const marker = document.createElement("span");
			marker.style.cssText =
				"display:inline-block;width:0;height:0;vertical-align:baseline";
			title.append(marker);
			const baseline = marker.getBoundingClientRect().top;
			marker.remove();
			const style = getComputedStyle(title);
			const context = document.createElement("canvas").getContext("2d");
			if (!context) throw new Error("Canvas unavailable");
			context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
			const capHeight = context.measureText("H").actualBoundingBoxAscent;
			const rect = image.getBoundingClientRect();
			return { baseline, capHeight, top: rect.top, height: rect.height };
		});
		const inkBottom = alignment.top + alignment.height * artwork.inkBottom;
		// The dome meets the handle 39% down the cropped artwork.
		const handleJunction = alignment.top + alignment.height * 0.39;
		expect(Math.abs(inkBottom - alignment.baseline)).toBeLessThan(1);
		expect(
			Math.abs(handleJunction - (alignment.baseline - alignment.capHeight)),
		).toBeLessThan(1.5);
	}
	const backup = await request.get(
		new URL("logo-original.svg", page.url()).href,
	);
	expect(backup.ok()).toBe(true);
	expect(backup.headers()["content-type"]).toContain("image/svg+xml");
});

test("bookmarks and home-screen installs load correctly sized icons under the app base path", async ({
	page,
	request,
}) => {
	await page.goto("./");
	const icons = [
		{ selector: 'link[rel="icon"][type="image/png"]', size: 32 },
		{ selector: 'link[rel="apple-touch-icon"]', size: 180 },
	];
	const manifestURL = await page
		.locator('link[rel="manifest"]')
		.getAttribute("href");
	if (!manifestURL) throw new Error("Missing install manifest");
	const manifestResponse = await request.get(
		new URL(manifestURL, page.url()).href,
	);
	expect(manifestResponse.ok()).toBe(true);
	const manifest = await manifestResponse.json();
	expect(manifest.icons).toEqual([
		{ src: "icon-192.png", type: "image/png", sizes: "192x192" },
		{
			src: "icon-512.png",
			type: "image/png",
			sizes: "512x512",
			purpose: "any maskable",
		},
	]);
	const images = [];
	for (const { selector, size } of icons) {
		const href = await page.locator(selector).getAttribute("href");
		if (!href) throw new Error(`Missing icon: ${selector}`);
		images.push({ url: new URL(href, page.url()).href, size });
	}
	for (const icon of manifest.icons)
		images.push({
			url: new URL(icon.src, manifestResponse.url()).href,
			size: Number(icon.sizes.split("x")[0]),
		});
	for (const { url, size } of images) {
		expect(new URL(url).pathname).toMatch(/^\/the-butlers-pantry\/[^/]+\.png$/);
		const response = await request.get(url);
		expect(response.ok()).toBe(true);
		expect(response.headers()["content-type"]).toContain("image/png");
		const dimensions = await page.evaluate(async (src) => {
			const image = new Image();
			image.src = src;
			await image.decode();
			return [image.naturalWidth, image.naturalHeight];
		}, url);
		expect(dimensions).toEqual([size, size]);
	}
	const favicon = await page
		.locator('link[rel="icon"]:not([type])')
		.getAttribute("href");
	if (!favicon) throw new Error("Missing legacy favicon");
	const response = await request.get(new URL(favicon, page.url()).href);
	expect(response.ok()).toBe(true);
	const bytes = await response.body();
	expect([...bytes.subarray(0, 6)]).toEqual([0, 0, 1, 0, 3, 0]);
	const serviceWorker = await request.get(new URL("sw.js", page.url()).href);
	expect(serviceWorker.ok()).toBe(true);
	const precache = await serviceWorker.text();
	for (const { url } of images)
		expect(precache).toContain(new URL(url).pathname.split("/").pop());
	expect(precache).toContain("favicon.ico");
});

test("an empty week lists recipes alphabetically and combines rating and servings", async ({
	page,
}) => {
	await page.goto("./#recipes");
	const titles = page.locator(".recipe-card h2");
	await expect(titles).toHaveText(
		starters.map((r) => r.name).sort((a, b) => a.localeCompare(b)),
	);
	await page.getByRole("button", { name: "Filters", exact: true }).click();
	await page
		.getByRole("combobox", { name: "Publisher rating", exact: true })
		.selectOption("4.9");
	await page.getByLabel("Serves at least").selectOption("4");
	const matching = starters.filter(
		(r) => r.servings >= 4 && (publication(r)?.rating ?? 0) >= 4.9,
	);
	await expect(titles).toHaveText(
		matching.map((r) => r.name).sort((a, b) => a.localeCompare(b)),
	);
	await page.getByRole("button", { name: "Clear advanced filters" }).click();
	await expect(titles).toHaveCount(starters.length);
});

test("week label and return action stay distinct", async ({ page }) => {
	await page.goto("./#recipes");
	const bar = page.locator(".week-switch");
	const dates = bar.locator("strong");
	const current = await dates.textContent();
	if (!current) throw new Error("Missing week range");
	const reset = bar.getByRole("button", { name: "This week", exact: true });
	const badge = bar.locator(".tag");
	await expect(reset).toBeHidden();
	for (const direction of ["Next week", "Previous week"]) {
		await page.evaluate(() => document.fonts.ready);
		const height = await bar.evaluate(
			(el) => el.getBoundingClientRect().height,
		);
		await bar.getByRole("button", { name: direction }).click();
		await expect(dates).not.toHaveText(current);
		await expect(badge).toBeHidden();
		await dates.click();
		await expect(reset).toBeVisible();
		const offset = await reset.evaluate((button) => {
			const bounds = button.getBoundingClientRect();
			const label = button.querySelector("span")?.getBoundingClientRect();
			if (!label) throw new Error("Missing week button label");
			return label.top + label.height / 2 - (bounds.top + bounds.height / 2);
		});
		expect(Math.abs(offset)).toBeLessThan(1);
		expect(await bar.evaluate((el) => el.getBoundingClientRect().height)).toBe(
			height,
		);
		await reset.click();
		await expect(dates).toHaveText(current);
		await expect(badge).toHaveText("This week");
		await page.setViewportSize({ width: 320, height: 800 });
	}
});

test("select a side with tacos and plan both at the chosen serving size", async ({
	page,
}) => {
	await page.setViewportSize({ width: 320, height: 800 });
	await page.goto("./#recipes");
	await page.locator(".filter-toggle").click();
	await page.getByRole("button", { name: "Sides", exact: true }).click();
	await page.keyboard.press("Escape");
	const cards = page.locator(".recipe-card");
	for (const name of ["Mashed Potatoes", "Butter-Crisped Smashed Potatoes"]) {
		await expect(cards.getByRole("heading", { name, exact: true })).toHaveCount(
			1,
		);
	}
	await expect(cards.filter({ hasText: "Ground Beef Tacos" })).toHaveCount(0);
	await page.locator(".filter-toggle").click();
	await page.getByRole("button", { name: "Dinner", exact: true }).click();
	await page.keyboard.press("Escape");
	await cards
		.filter({ hasText: "Ground Beef Tacos" })
		.getByText("View recipe")
		.click();
	await page.getByLabel("Servings", { exact: true }).fill("6");
	await page.getByText("Add to plan").click();
	await page.getByRole("checkbox", { name: /Cilantro Lime Rice/ }).check();
	await page.getByText("Add to week", { exact: true }).click();
	await page.getByText("View plan").click();
	await page.reload();
	await expect(page.getByText("Any day (2)")).toBeVisible();
	await expect(page.locator(".planned-meal")).toHaveText([
		/Ground Beef Tacos.*Dinner.*6 servings/,
		/Cilantro Lime Rice.*Dinner.*6 servings/,
	]);
	await page.getByRole("link", { name: "Shopping", exact: true }).click();
	await expect(
		page.locator(".grocery").filter({ hasText: "Cilantro Lime Rice" }).first(),
	).toBeVisible();
});

for (const width of [320, 1280])
	test(`Quick filters stay separate and combine with lunch at ${width}px`, async ({
		page,
	}) => {
		await page.setViewportSize({ width, height: 800 });
		await page.goto("./#recipes");
		const cards = page.locator(".recipe-card");
		const meals = page.getByRole("group", { name: "Meal type", exact: true });
		if (width === 320) await page.locator(".filter-toggle").click();
		const shortcuts = page.getByRole("group", {
			name: "Quick filters",
			exact: true,
		});
		await expect(meals.getByRole("button")).toHaveText([
			"All meals",
			"Breakfast",
			"Lunch",
			"Dinner",
			"Sides",
		]);
		await expect(shortcuts.getByRole("button")).toHaveText([
			"Favorites",
			"30 min or less",
			"No specialty equipment",
			"No cook",
			"Big Batch · 8+",
			"No pork",
		]);
		const noPork = shortcuts.getByRole("button", { name: "No pork" });
		const bacon = cards.filter({ hasText: "Chicken and Bacon Tagliatelle" });
		await expect(bacon).toHaveCount(1);
		await noPork.click();
		await expect(bacon).toHaveCount(0);
		await expect(cards.first()).toBeVisible();
		await noPork.click();
		await expect(bacon).toHaveCount(1);
		const batch = shortcuts.getByRole("button", { name: /Big Batch/ });
		const inactive = await shortcuts
			.getByRole("button", { name: "No cook" })
			.evaluate((button) => getComputedStyle(button).backgroundColor);
		await expect(batch).toHaveCSS("background-color", inactive);
		await batch.click();
		await expect(batch).toHaveAttribute("aria-pressed", "true");
		await expect(batch).not.toHaveCSS("background-color", inactive);
		await expect(cards).toHaveCount(
			starters.filter((r) => r.servings >= 8).length,
		);
		await expect(
			cards.filter({ hasText: "Classic Beef Lasagna" }),
		).toContainText("Big Batch");
		await expect(cards.filter({ hasText: "Mushroom Ravioli" })).toHaveCount(0);
		await meals.getByRole("button", { name: "Breakfast" }).click();
		await expect(cards).toHaveCount(
			starters.filter(
				(r) => r.servings >= 8 && r.mealTypes?.includes("Breakfast"),
			).length,
		);
		await meals.getByRole("button", { name: "All meals" }).click();
		await batch.click();
		await page.mouse.move(0, 0);
		await expect(batch).toHaveCSS("background-color", inactive);
		await expect(cards).toHaveCount(starters.length);
		await expect(shortcuts).not.toContainText(
			"30-minute limit includes prep and cooking.",
		);
		await expect(meals.locator("legend")).toHaveText("Meal type");
		const mealLabelsFit = await meals
			.getByRole("button")
			.evaluateAll((buttons) =>
				buttons.every((button) => {
					const range = document.createRange();
					range.selectNodeContents(button);
					return range.getClientRects().length === 1;
				}),
			);
		expect(mealLabelsFit).toBe(true);
		const divider = page
			.locator(".recipe-filter-groups")
			.getByRole("separator");
		await expect(divider).toBeVisible();
		await expect(divider).toHaveCSS("border-top-style", "solid");
		await expect(divider).toHaveCSS("border-top-width", "1px");
		await expect(
			page.getByRole("button", { name: "Favorites", exact: true }),
		).toHaveCount(1);
		if (width === 320) {
			await meals.getByRole("button", { name: "Lunch" }).click();
			await shortcuts.getByRole("button", { name: "30 min or less" }).click();
			await page.getByRole("button", { name: /Show \d+ recipes/ }).click();
			await expect(page.getByRole("dialog")).toBeHidden();
			await expect(cards).toHaveCount(
				starters.filter((r) => r.quick && r.mealTypes?.includes("Lunch"))
					.length,
			);
			return;
		}
		const panel = page.getByRole("region", {
			name: "Advanced recipe filters",
			includeHidden: true,
		});
		const toggle = page.getByRole("button", { name: "Filters", exact: true });
		await expect(toggle).toHaveAttribute("aria-expanded", "false");
		await expect(panel).toBeHidden();
		const searchBounds = await page.getByRole("searchbox").boundingBox();
		const toggleBounds = await toggle.boundingBox();
		if (!searchBounds || !toggleBounds)
			throw new Error("Missing filter toolbar");
		expect(Math.abs(searchBounds.y - toggleBounds.y)).toBeLessThan(3);
		const mealBounds = await meals.boundingBox();
		const shortcutBounds = await shortcuts.boundingBox();
		const dividerBounds = await divider.boundingBox();
		if (!mealBounds || !shortcutBounds || !dividerBounds)
			throw new Error("Missing filter groups");
		const filterHeight =
			shortcutBounds.y + shortcutBounds.height - mealBounds.y;
		expect(filterHeight).toBeLessThan(100);
		expect(dividerBounds.y).toBeGreaterThanOrEqual(
			mealBounds.y + mealBounds.height,
		);
		expect(shortcutBounds.y).toBeGreaterThan(
			dividerBounds.y + dividerBounds.height,
		);
		await meals.getByRole("button", { name: "Lunch", exact: true }).click();
		const quick = shortcuts.getByRole("button", { name: "30 min or less" });
		await expect(quick).toHaveAccessibleDescription(
			"Includes prep and cooking",
		);
		await quick.press("Enter");
		await expect(quick).toHaveAttribute("aria-pressed", "true");
		await expect(cards).toHaveCount(
			starters.filter((r) => r.quick && r.mealTypes?.includes("Lunch")).length,
		);
		await expect(cards.filter({ hasNotText: "Quick" })).toHaveCount(0);
		const equipment = shortcuts.getByRole("button", {
			name: "No specialty equipment",
		});
		await equipment.click();
		await expect(cards).toHaveCount(
			starters.filter(
				(r) => r.quick && !r.special && r.mealTypes?.includes("Lunch"),
			).length,
		);
		const noCook = shortcuts.getByRole("button", { name: "No cook" });
		await noCook.click();
		const eligible = starters.filter(
			(r) =>
				r.quick && !r.special && r.cook === 0 && r.mealTypes?.includes("Lunch"),
		);
		await expect(cards).toHaveCount(eligible.length);
		const favorite = eligible[0];
		if (!favorite) throw new Error("Expected an eligible no-cook lunch");
		await page
			.getByRole("button", { name: `Favorite ${favorite.name}`, exact: true })
			.click();
		const favorites = shortcuts.getByRole("button", {
			name: "Favorites",
			exact: true,
		});
		await favorites.click();
		await expect(cards).toHaveCount(1);
		await expect(cards).toContainText(favorite.name);
		for (const button of [quick, favorites, equipment, noCook])
			await expect(button).toHaveAttribute("aria-pressed", "true");
		const filtersButton = page.getByRole("button", { name: /^Filters/ });
		const closedColor = await filtersButton.evaluate(
			(el) => getComputedStyle(el).backgroundColor,
		);
		await filtersButton.press("Enter");
		await expect(filtersButton).not.toHaveCSS("background-color", closedColor);
		await expect(
			page.getByRole("button", { name: /^Filters/ }),
		).toHaveAttribute("aria-expanded", "true");
		await expect(panel).toBeVisible();
		const openToolbar = await page.locator(".filter-toolbar").boundingBox();
		const panelBounds = await panel.boundingBox();
		const openMeals = await meals.boundingBox();
		if (!openToolbar || !panelBounds || !openMeals)
			throw new Error("Missing expanded filters");
		expect(panelBounds.y).toBeGreaterThanOrEqual(
			openToolbar.y + openToolbar.height,
		);
		expect(panelBounds.y + panelBounds.height).toBeLessThanOrEqual(openMeals.y);
		const minutes = panel.getByLabel("Max cook minutes");
		await expect(minutes).toHaveValue("0");
		await minutes.fill("15");
		await expect(noCook).toHaveAttribute("aria-pressed", "false");
		await minutes.fill("0");
		await expect(noCook).toHaveAttribute("aria-pressed", "true");
		await noCook.click();
		await expect(minutes).toHaveValue("");
		await expect(favorites).toHaveAttribute("aria-pressed", "true");
		await minutes.fill("15");
		await panel.getByRole("button", { name: "Done", exact: true }).click();
		const activeToggle = page.getByRole("button", {
			name: "Filters, 1 active advanced filter",
			exact: true,
		});
		await expect(panel).toBeHidden();
		await expect(activeToggle).toBeFocused();
		await expect(activeToggle).toHaveAttribute("aria-expanded", "false");
		await expect(activeToggle).toHaveCSS("background-color", closedColor);
		await expect(activeToggle.locator(".filter-count")).toHaveText("1");
		await activeToggle.press("Enter");
		await expect(minutes).toHaveValue("15");
		await panel.getByRole("button", { name: "Clear advanced filters" }).click();
		await expect(filtersButton.locator(".filter-count")).toHaveCount(0);
		await expect(minutes).toHaveValue("");
		await expect(favorites).toHaveAttribute("aria-pressed", "true");
		await expect(quick).toHaveAttribute("aria-pressed", "true");
		await expect(meals.getByRole("button", { name: "Lunch" })).toHaveAttribute(
			"aria-pressed",
			"true",
		);
		expect(
			await page.evaluate(() => document.documentElement.scrollWidth),
		).toBeLessThanOrEqual(width);
		await page.getByText("Reset filters").click();
		await expect(cards).toHaveCount(starters.length);
		for (const button of [quick, favorites, equipment, noCook])
			await expect(button).toHaveAttribute("aria-pressed", "false");
	});

for (const width of [320, 1280])
	test(`advanced filters offer all alphabetized multiselect options at ${width}px`, async ({
		page,
	}) => {
		await page.setViewportSize({ width, height: 900 });
		await page.goto("./#recipes");
		await page
			.getByRole("button", { name: "Filters", exact: true })
			.press("Enter");
		const panel = page.getByRole("region", { name: "Advanced recipe filters" });
		await expect(
			panel.getByRole("group", { name: "Ingredients", exact: true }),
		).toBeVisible();
		await expect(
			panel.getByRole("group", { name: "Cooking methods" }),
		).toBeVisible();
		const doneLabel = width === 320 ? /Show \d+ recipes/ : /Done/;
		await expect(panel.getByRole("button")).toHaveText(["Clear", doneLabel]);
		await page.evaluate(() => document.fonts.ready);
		const bounds = await panel.boundingBox();
		if (!bounds) throw new Error("Missing advanced filter panel");
		expect(bounds.height).toBeLessThan(width === 320 ? 680 : 440);
		for (const name of ["Ingredients", "Cooking methods"]) {
			const group = panel.getByRole("group", { name, exact: true });
			const heading = group.locator(":scope > legend");
			const bottom = await heading.evaluate(
				(el) => el.getBoundingClientRect().bottom,
			);
			const size = await heading.evaluate((el) =>
				parseFloat(getComputedStyle(el).fontSize),
			);
			const labels = group.locator(".editor-category > legend");
			await expect(labels).toHaveCount(2);
			for (const label of await labels.all()) {
				expect(
					await label.evaluate((el) => el.getBoundingClientRect().top),
				).toBeGreaterThan(bottom);
				expect(
					await label.evaluate((el) =>
						parseFloat(getComputedStyle(el).fontSize),
					),
				).toBeLessThan(size);
			}
		}

		await expect(panel.getByRole("textbox")).toHaveCount(0);
		const ingredients = choices(
			starters.map((r) => portions(r, r.servings).map((p) => p.name)),
			true,
		).sort((a, b) => a.localeCompare(b));
		const methodOptions = choices(starters.map((r) => [r.method])).sort(
			(a, b) => a.localeCompare(b),
		);
		for (const [name, options] of [
			["Include ingredients", ingredients],
			["Exclude ingredients", ingredients],
			["Include methods", methodOptions],
			["Exclude methods", methodOptions],
		] as const) {
			const picker = panel.getByRole("group", { name, exact: true });
			await picker.locator("summary").press("Enter");
			await expect(picker.locator(".editor-category-options label")).toHaveText(
				options,
			);
			await expect(picker.getByRole("checkbox").first()).toBeVisible();
			await picker.getByRole("checkbox").last().focus();
			await expect(picker.getByRole("checkbox").last()).toBeInViewport();
			await picker.locator("summary").press("Enter");
		}
		const include = panel.getByRole("group", {
			name: "Include ingredients",
			exact: true,
		});
		await include.locator("summary").click();
		await include
			.getByRole("checkbox", { name: "chicken", exact: true })
			.check();
		await include.getByRole("checkbox", { name: "salt", exact: true }).check();
		await include.locator("summary").click();
		await expect(include.locator("summary")).toHaveText("chicken, salt");
		const methods = panel.getByRole("group", {
			name: "Include methods",
			exact: true,
		});
		await methods.locator("summary").click();
		await methods.getByRole("checkbox", { name: "bake", exact: true }).check();
		await methods
			.getByRole("checkbox", { name: "pan fry", exact: true })
			.check();
		await methods.locator("summary").click();
		const exclude = panel.getByRole("group", {
			name: "Exclude ingredients",
			exact: true,
		});
		await exclude.locator("summary").click();
		await exclude.getByRole("checkbox", { name: "beef", exact: true }).check();
		await exclude.locator("summary").click();
		const avoid = panel.getByRole("group", {
			name: "Exclude methods",
			exact: true,
		});
		await avoid.locator("summary").click();
		await avoid.getByRole("checkbox", { name: "boil", exact: true }).check();
		await avoid.locator("summary").click();
		await expect(page.locator(".recipe-card h2")).toHaveText(
			starters
				.filter((r) =>
					matches(r, {
						...filters,
						include: "chicken,salt",
						exclude: "beef",
						methods: "bake,pan fry",
						avoid: "boil",
					}),
				)
				.map((r) => r.name)
				.sort((a, b) => a.localeCompare(b)),
		);
		await panel.getByRole("button", { name: doneLabel }).click();
		await expect(panel).toBeHidden();
		const activeFilters = page.getByRole("button", {
			name: "Filters, 4 active advanced filters",
			exact: true,
		});
		await expect(activeFilters).toHaveAttribute("aria-expanded", "false");
		await activeFilters.press("Enter");
		await expect(panel).toBeVisible();
		await expect(include.locator("summary")).toHaveText("chicken, salt");
		await expect(methods.locator("summary")).toHaveText("bake, pan fry");
		await include.locator("summary").click();
		await expect(
			include.getByRole("checkbox", { name: "chicken", exact: true }),
		).toBeChecked();
		await include
			.getByRole("checkbox", { name: "chicken", exact: true })
			.uncheck();
		await expect(include.locator("summary")).toHaveText("salt");
		await include.locator("summary").click();
		await panel.getByRole("button", { name: "Clear advanced filters" }).click();
		for (const picker of [include, methods, exclude, avoid])
			await expect(picker.locator("summary")).toHaveText("Select one or more");
		await expect(page.locator(".recipe-card")).toHaveCount(starters.length);
		await expect(panel.getByRole("button")).toHaveText(["Clear", doneLabel]);
		expect(
			await page.evaluate(() => document.documentElement.scrollWidth),
		).toBeLessThanOrEqual(width);
	});

test("each card displays its own publisher image and fades into the card", async ({
	page,
}) => {
	await page.route("https://**/*", (route) =>
		route.fulfill({
			contentType: "image/svg+xml",
			body: '<svg xmlns="http://www.w3.org/2000/svg" width="440" height="400"/>',
		}),
	);
	await page.goto("./#recipes");
	const photos = page.locator(".recipe-card img");
	await expect(photos).toHaveCount(starters.length);
	expect(
		await photos.evaluateAll((nodes) =>
			nodes.map((node) => node.getAttribute("src")),
		),
	).toEqual(
		[...starters]
			.sort((a, b) => a.name.localeCompare(b.name))
			.map((recipe) => publication(recipe)?.photo),
	);
	await expect(photos.first()).toHaveCSS("mask-image", /85%/);
	await page.getByLabel("Search recipes").fill("Margherita Pizza");
	await expect(photos).toHaveCount(1);
	const photoSource = await photos.first().getAttribute("src");
	if (!photoSource) throw new Error("Missing publisher photo URL");
	expect(
		await photos.first().evaluate((img) => img.clientWidth),
	).toBeLessThanOrEqual(440);
	await page.getByText("View recipe").first().click();
	const thumbnail = page.locator(".recipe-intro img");
	await expect(thumbnail).toHaveCSS("object-fit", "cover");
	await expect(thumbnail).toHaveAttribute("src", photoSource);
});

test("Settings shows offline readiness and checks for updates", async ({
	page,
}) => {
	await page.setViewportSize({ width: 320, height: 800 });
	await page.goto("./#settings");
	const about = page.getByRole("region", { name: /About The Butler/ });
	await expect(page.locator('head meta[name="robots"]')).toHaveAttribute(
		"content",
		"noindex",
	);
	await expect(about.getByText(/Personal use only/)).toBeVisible();
	await expect(about.getByText("Ready offline")).toBeVisible({
		timeout: 12000,
	});
	await page.evaluate(async () => {
		await navigator.serviceWorker.ready;
	});
	await about.getByRole("button", { name: "Check for updates" }).click();
	await expect(about.getByText("No newer version found.")).toBeVisible();
	await expect(about.getByText(/^\d+\.\d+\.\d+$/)).toBeVisible();
	expect(
		await page.evaluate(() => document.documentElement.scrollWidth),
	).toBeLessThanOrEqual(320);
	await page.getByRole("link", { name: "Recipes", exact: true }).click();
	await expect(page.getByRole("status")).toHaveCSS("position", "absolute");
});

test("offline cards retain ratings and exact publisher links without substitute photos", async ({
	page,
	context,
}) => {
	await page.route("https://**/*", (route) => route.abort());
	await page.goto("./#recipes");
	await expect(page.getByRole("status")).toContainText("Ready offline", {
		timeout: 12000,
	});
	await context.setOffline(true);
	await page.reload();
	await expect(page.locator(".recipe-card").first()).toContainText(
		"Photo unavailable",
	);
	const links = page.locator(".recipe-card .recipe-source a");
	await expect(links).toHaveCount(starters.length);
	for (const width of [320, 1280]) {
		await page.setViewportSize({ width, height: 800 });
		const spaced = await page.locator(".recipe-card").evaluateAll((cards) =>
			cards.every((card) => {
				const sections = Array.from(
					card.querySelectorAll(
						"h2, .recipe-stats, .recipe-badges, .recipe-card-header ~ small, .recipe-source, .recipe-actions",
					),
				);
				const boxes = sections.map((section) =>
					section.getBoundingClientRect(),
				);
				return (
					sections[0].matches("h2") &&
					sections[1].matches(".recipe-stats") &&
					sections[2].matches(".recipe-badges") &&
					sections.at(-2)?.matches(".recipe-source") &&
					boxes.every(
						(box, i) =>
							box.right <= innerWidth &&
							(!i || box.top - boxes[i - 1].bottom >= 8),
					)
				);
			}),
		);
		expect(spaced).toBe(true);
	}
	const ratedCard = page
		.locator(".recipe-card")
		.filter({ hasText: "569 ratings" });
	await expect(ratedCard.getByRole("link")).toHaveAccessibleName(
		/Good Food.*4\.7\/5 \(569 ratings\)/,
	);
	expect(
		await links.evaluateAll((nodes) =>
			nodes.map((n) => n.getAttribute("href")),
		),
	).toEqual(
		[...starters]
			.sort((a, b) => a.name.localeCompare(b.name))
			.map((r) => r.source),
	);
	await ratedCard.getByText("View recipe").click();
	await expect(
		page.getByRole("link", { name: /Good Food.*4\.7\/5 \(569 ratings\)/ }),
	).toHaveAttribute(
		"href",
		"https://www.bbcgoodfood.com/recipes/pizza-margherita-4-easy-steps",
	);
	await expect(page.getByText(/4.7\/5 \(569 ratings\)/)).toBeVisible();
});

test("keyboard planning, offline reload and reconnect", async ({
	page,
	context,
}) => {
	await page.goto("./#recipes");
	await expect(page.getByRole("status")).toContainText("Ready offline", {
		timeout: 12000,
	});
	await page.evaluate(async () => {
		await navigator.serviceWorker.ready;
	});
	await page.getByText("View recipe").first().press("Enter");
	await page.getByText("Add to plan").press("Enter");
	await page.getByText("Add to week").press("Enter");
	await page.getByRole("link", { name: "Shopping" }).press("Enter");
	const item = page.getByRole("checkbox").first();
	await expect(item).toBeVisible();
	await context.setOffline(true);
	await page.reload();
	await page.getByRole("heading", { name: "Shopping list" }).waitFor();
	const loaded = await page.evaluate(async () => {
		await document.fonts.ready;
		return Array.from(document.fonts)
			.filter((face) => face.status === "loaded")
			.map((face) => face.family);
	});
	expect(loaded.join()).toContain("Fraunces");
	expect(loaded.join()).toContain("DM Sans");
	await item.press("Space");
	await expect(item).toBeChecked();
	await expect(page.getByRole("status")).toContainText("Local only");
	await page.reload();
	await expect(item).toBeChecked();
	await context.setOffline(false);
	await page.reload();
	await expect(item).toBeChecked();
});
test("dismiss import and start a blank recipe on mobile", async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.goto("./#recipes");
	const trigger = page.getByRole("button", { name: "Import", exact: true });
	const create = page.getByRole("button", { name: "New recipe" });
	await expect(trigger).toBeInViewport();
	await expect(create).toBeInViewport();
	expect((await trigger.boundingBox())?.y).toBe(
		(await create.boundingBox())?.y,
	);
	await trigger.click();
	const dialog = page.getByRole("dialog", { name: "Import recipe" });
	await expect(dialog.getByLabel("Recipe URL")).toBeFocused();
	await page.keyboard.press("Escape");
	await expect(trigger).toBeFocused();
	await trigger.click();
	await dialog.getByRole("button", { name: "Cancel" }).click();
	await expect(dialog).toBeHidden();
	await create.click();
	await expect(page.getByLabel("Recipe name")).toHaveValue("");
});
test("guided recipe rows preserve measurements and renumber steps without editing their text", async ({
	page,
}) => {
	await page.setViewportSize({ width: 320, height: 800 });
	await page.goto("./#recipes");
	await page.getByRole("button", { name: "New recipe" }).click();
	await page.getByLabel("Recipe name").fill("Pepper drizzle");
	await page.getByLabel("Ingredient 1").fill("HALAPENO");
	await page.getByLabel("Amount 1").fill("1/2");
	await expect(page.getByLabel("Ingredient 1")).toHaveValue("jalapeno");
	await expect(page.getByLabel("Unit 1")).toHaveValue("");
	await page.getByText("Add ingredient").click();
	await page.getByLabel("Ingredient 2", { exact: true }).fill("Olive Oi");
	await page.getByRole("button", { name: "olive oil", exact: true }).click();
	await expect(page.getByLabel("Unit 2")).toHaveValue("tbsp");
	await page.getByLabel("Unit 2").selectOption("ml");
	await page.getByLabel("Amount 2").fill("15");
	await page.getByText("Add ingredient").click();
	await page.getByRole("button", { name: "Remove ingredient 3" }).click();
	await page.getByLabel("Step 1", { exact: true }).fill("Chop finely.");
	await page.getByText("Add step").click();
	await page.getByText("Add step").click();
	await page.getByLabel("Step 3", { exact: true }).fill("Stir in oil.");
	await page.getByRole("button", { name: "Remove step 2" }).click();
	await expect(page.getByLabel("Step 2", { exact: true })).toHaveValue(
		"Stir in oil.",
	);
	expect(
		await page.evaluate(() => document.documentElement.scrollWidth),
	).toBeLessThanOrEqual(320);
	await page.getByText("Save recipe").click();
	await page.getByRole("button", { name: "Filters", exact: true }).click();
	await page
		.getByRole("combobox", { name: "Publisher rating", exact: true })
		.selectOption("unrated");
	await page.keyboard.press("Escape");
	await expect(page.locator(".recipe-card h2")).toHaveText(["Pepper drizzle"]);
	const card = page
		.locator(".recipe-card")
		.filter({ hasText: "Pepper drizzle" });
	await card.getByText("View recipe").click();
	await expect(page.locator("ol li")).toHaveText([
		"Chop finely.",
		"Stir in oil.",
	]);
	await page.getByRole("button", { name: "Edit", exact: true }).click();
	await expect(page.getByLabel("Amount 1")).toHaveValue("1/2");
	await expect(page.getByLabel("Ingredient 2", { exact: true })).toHaveValue(
		"olive oil",
	);
	await expect(page.getByLabel("Unit 2")).toHaveValue("ml");
});

for (const width of [320, 1280])
	test(`recipe editor stays compact and derives tags without requiring a source at ${width}px`, async ({
		page,
	}) => {
		await page.setViewportSize({ width, height: 900 });
		await page.goto("./#recipes");
		await page.getByRole("button", { name: "New recipe" }).click();
		const editor = page.locator(".recipe-editor");
		await page
			.getByLabel("Recipe name", { exact: true })
			.fill("Blended egg bake");
		await expect(
			editor.getByRole("checkbox", { name: /Quick meal|Specialty equipment/ }),
		).toHaveCount(0);
		await expect(
			editor.getByRole("textbox", { name: /Nutrition/ }),
		).toHaveCount(0);
		const emptyStep = await editor.locator(".step-row").boundingBox();
		if (!emptyStep) throw new Error("Missing empty step row");
		expect(emptyStep.height).toBeLessThan(65);
		await expect(editor.locator(".editor-nutrition")).toContainText(
			"Not available",
		);
		await expect(page.getByLabel("Source (optional)")).not.toHaveAttribute(
			"required",
		);
		await editor
			.getByRole("button", { name: "Save recipe", exact: true })
			.click();
		await expect(
			page.getByLabel("Ingredient 1", { exact: true }),
		).toBeFocused();
		await page.getByLabel("Ingredient 1", { exact: true }).fill("egg");
		await page.getByLabel("Amount 1", { exact: true }).fill("1");
		await page.getByLabel("Step 1", { exact: true }).fill("   ");
		await editor
			.getByRole("button", { name: "Save recipe", exact: true })
			.click();
		await expect(editor.getByRole("alert")).toContainText("step 1");
		await page
			.getByLabel("Step 1", { exact: true })
			.fill("Blend and bake the egg.");
		await page.getByLabel("Prep time (min)").fill("5");
		await page.getByLabel("Cook time (min)").fill("26");
		await expect(editor.locator(".editor-time-hint")).toHaveText(
			"31 min total",
		);
		await page.getByLabel("Cook time (min)").fill("25");
		await expect(editor.locator(".editor-time-hint")).toContainText(
			"30 min total · Quick meal",
		);
		const timing = await editor
			.locator(".editor-timing input")
			.evaluateAll((inputs) =>
				inputs.map((input) => {
					const r = input.getBoundingClientRect();
					return { y: r.y, width: r.width };
				}),
			);
		expect(
			Math.max(...timing.map((r) => r.y)) - Math.min(...timing.map((r) => r.y)),
		).toBeLessThan(1);
		expect(
			Math.max(...timing.map((r) => r.width)) -
				Math.min(...timing.map((r) => r.width)),
		).toBeLessThan(1);
		await expect(editor.locator("textarea")).toHaveCSS("resize", "vertical");
		await expect(editor.locator("textarea")).toHaveCSS("min-width", "100%");
		const row = await editor.locator(".ingredient-row").boundingBox();
		const step = await editor.locator(".step-row").boundingBox();
		if (!row || !step) throw new Error("Missing editor rows");
		expect(row.height).toBeLessThan(width === 320 ? 120 : 65);
		expect(step.height).toBeLessThan(width === 320 ? 90 : 65);
		const methods = editor.getByRole("group", {
			name: "Cooking methods",
			exact: true,
		});
		await methods.locator("summary").click();
		await methods.getByLabel("Find cooking methods").fill("bake");
		await methods.getByRole("checkbox", { name: "Bake", exact: true }).check();
		await methods.getByLabel("Find cooking methods").fill("boil");
		await methods.getByRole("checkbox", { name: "Boil", exact: true }).check();
		await methods.getByLabel("Find cooking methods").fill("");
		await expect(
			methods.getByRole("checkbox", { name: "Bake", exact: true }),
		).toBeChecked();
		await methods.locator("summary").click();
		const equipment = editor.getByRole("group", {
			name: "Equipment",
			exact: true,
		});
		await equipment.locator("summary").click();
		await equipment.getByLabel("Find equipment").fill("blender");
		await equipment
			.getByRole("checkbox", { name: "Blender", exact: true })
			.check();
		await equipment.getByLabel("Find equipment").fill("bowl");
		await equipment
			.getByRole("checkbox", { name: "Bowl", exact: true })
			.check();
		await equipment.locator("summary").click();
		await expect(editor).toContainText("Specialty equipment detected");
		expect(
			await page.evaluate(() => document.documentElement.scrollWidth),
		).toBeLessThanOrEqual(width);
		await editor
			.getByRole("button", { name: "Save recipe", exact: true })
			.click();
		const card = page
			.locator(".recipe-card")
			.filter({ hasText: "Blended egg bake" });
		await expect(card).toContainText("Quick");
		await expect(card).toContainText(/Requires .*blender/i);
		await card.getByRole("button", { name: "View recipe" }).click();
		await expect(page.locator(".panel")).toContainText("Bake, Boil");
		await expect(page.locator(".panel")).toContainText("Blender, Bowl");
		await expect(page.locator(".panel")).toContainText(
			"Nutrition per serving: Not available",
		);
		await page.getByRole("button", { name: "Edit", exact: true }).click();
		await expect(
			page
				.getByRole("group", { name: "Cooking methods", exact: true })
				.locator("summary"),
		).toHaveText("Bake, Boil");
		await expect(
			page
				.getByRole("group", { name: "Equipment", exact: true })
				.locator("summary"),
		).toHaveText("Blender, Bowl");
	});

test("nutrition is read-only and imported values are cleared after changing yield", async ({
	page,
}) => {
	await page.route("https://example.org/nutrition", (route) =>
		route.fulfill({
			body: `<script type="application/ld+json">{"@type":"Recipe","name":"Imported egg","recipeYield":"1","recipeIngredient":["1 egg"],"recipeInstructions":[{"text":"Cook the egg."}],"nutrition":{"calories":"200 kcal"}}</script>`,
			headers: { "Access-Control-Allow-Origin": "*" },
		}),
	);
	await page.goto("./#recipes");
	await page.getByRole("button", { name: "Import", exact: true }).click();
	await page.getByLabel("Recipe URL").fill("https://example.org/nutrition");
	await page.getByRole("button", { name: "Read recipe" }).click();
	await page.getByRole("button", { name: "Imported egg", exact: true }).click();
	await expect(page.locator(".editor-nutrition")).toContainText("200 kcal");
	await page.getByRole("button", { name: "Save recipe", exact: true }).click();
	const card = page.locator(".recipe-card").filter({ hasText: "Imported egg" });
	await card.getByRole("button", { name: "View recipe" }).click();
	await expect(page.locator(".panel")).toContainText(
		"Nutrition per serving: calories: 200 kcal",
	);
	await page.getByRole("button", { name: "Edit", exact: true }).click();
	await page.getByLabel("Servings", { exact: true }).fill("2");
	await page.getByRole("button", { name: "Save recipe", exact: true }).click();
	await card.getByRole("button", { name: "View recipe" }).click();
	await expect(page.locator(".panel")).toContainText(
		"Nutrition per serving: Not available",
	);
});

test("review import and recover blocked source", async ({ page }) => {
	await page.route("https://example.org/**", (route) =>
		route.request().url().endsWith("blocked")
			? route.abort()
			: route.fulfill({
					headers: { "Access-Control-Allow-Origin": "*" },
					body: `<script type="application/ld+json">{"@type":"Recipe","name":"Herb tea","recipeIngredient":["1 cup water","1 tea bag"],"recipeInstructions":[{"text":"Brew"}]}</script>`,
				}),
	);
	await page.goto("./#recipes");
	const trigger = page.getByRole("button", { name: "Import", exact: true });
	await trigger.click();
	await page.getByLabel("Recipe URL").fill("https://example.org/tea");
	await page.getByText("Read recipe").click();
	await page.getByText("Herb tea").click();
	await expect(page.getByLabel("Step 1")).toHaveValue("Brew");
	await page.getByText("Save recipe").click();
	await expect(page.getByRole("heading", { name: "Herb tea" })).toBeVisible();
	await trigger.click();
	await page.getByLabel("Recipe URL").fill("https://example.org/blocked");
	await page.getByText("Read recipe").click();
	await page.getByText("Paste manually").click();
	await expect(page.getByLabel("Source")).toHaveValue(
		"https://example.org/blocked",
	);
});
