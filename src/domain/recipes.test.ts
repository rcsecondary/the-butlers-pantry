import { expect, test } from "vitest";
import { choices, filters, matches, suggest } from "./discovery";
import { mealTypes, recipeSchema } from "./model";
import { suggestSides } from "./pairings";
import {
	blank,
	inferRecipeMetadata,
	portions,
	publication,
	recipeCategories,
	starters,
} from "./recipes";
import { recipeSharePage } from "./sharing";

test("static previews escape recipe text and target the app's recipe route under its base path", () => {
	const site = new URL("https://example.test/pantry/");
	const html = recipeSharePage(
		{
			...starters[0],
			id: "preview",
			name: 'Dinner <script>alert("name")</script> & "sides"',
		},
		site,
	);
	expect(html).toContain('href="/pantry/#recipe/preview"');
	expect(html).toContain('location.replace("/pantry/#recipe/preview")');
	expect(html).toContain('content="https://example.test/pantry/icon-512.png"');
	expect(html).toContain(
		"Dinner &lt;script&gt;alert(&quot;name&quot;)&lt;/script&gt; &amp; &quot;sides&quot;",
	);
	expect(html).not.toContain('<script>alert("name")</script>');
});

test("No pork screens individual ingredients without hiding explicit alternatives", () => {
	const visible = (ingredients: string) =>
		matches({ ...blank, ingredients }, { ...filters, noPork: true });
	expect(visible("1 Turkey bacon\n2 chicken sausages\n4 hamburger buns")).toBe(
		true,
	);
	for (const ingredient of [
		"PORK loin",
		"ham",
		"smoked bacon",
		"pancetta",
		"Italian sausage",
		"turkey bacon and chorizo",
	]) {
		expect(visible(`1 onion\n${ingredient}`), ingredient).toBe(false);
	}
});

test("editor categories deduplicate library choices without splitting compound equipment", () => {
	expect(
		recipeCategories(["Bake and toast", "bake; Sauté", "saute"], "method"),
	).toEqual(["Bake", "Sauté", "Toast"]);
	expect(
		recipeCategories(["mortar and pestle, Bowl", "bowls; Blender"], "tools"),
	).toEqual(["Blender", "Bowl", "Mortar and pestle"]);
});

test("saved editor recipes infer quick and specialty flags from inputs", () => {
	const original = {
		...blank,
		ingredients: "2 eggs",
		prep: 5,
		cook: 25,
		tools: "Bowl",
		special: true,
		quick: false,
	};
	expect(inferRecipeMetadata(original, original)).toMatchObject({
		quick: true,
		special: false,
	});
	expect(
		inferRecipeMetadata(
			{ ...original, cook: 26, tools: "Immersion blender, Bowl" },
			original,
		),
	).toMatchObject({
		quick: false,
		special: true,
	});
	for (const times of [
		{ prep: null, cook: 10 },
		{ prep: 10, cook: null },
	])
		expect(inferRecipeMetadata({ ...original, ...times }, original).quick).toBe(
			false,
		);
	expect(
		inferRecipeMetadata({ ...original, prep: 0, cook: 0 }, original).quick,
	).toBe(true);
});

test("source nutrition survives formatting and step edits but not composition or yield changes", () => {
	const original = {
		...blank,
		ingredients: "2 cups Rice\n1 egg",
		nutrition: "calories: 200 kcal (source)",
	};
	expect(
		inferRecipeMetadata(
			{
				...original,
				ingredients: "1 egg\n2 cup rice",
				steps: "Use a different bowl.",
			},
			original,
		).nutrition,
	).toBe(original.nutrition);
	for (const recipe of [
		{ ...original, servings: original.servings + 1 },
		{ ...original, ingredients: "3 cups rice\n1 egg" },
		{ ...original, ingredients: "2 cups rice\n1 egg\n1 tbsp oil" },
	])
		expect(inferRecipeMetadata(recipe, original).nutrition).toBe("");
	expect(
		inferRecipeMetadata(
			{ ...original, nutrition: "999 kcal" },
			{ ...original, nutrition: "" },
		).nutrition,
	).toBe("");
});

test("new catalog has distinct, plannable meals and counts crossovers only once", () => {
	expect(new Set(starters.map((r) => r.id)).size).toBe(starters.length);
	expect(new Set(starters.map((r) => r.name)).size).toBe(starters.length);
	for (const recipe of starters) {
		if (recipe.quick) {
			expect(
				(recipe.prep ?? Infinity) + (recipe.cook ?? Infinity),
			).toBeLessThanOrEqual(30);
		}
		expect(publication(recipe)?.rating).toBeGreaterThanOrEqual(4.5);
		expect(publication(recipe)?.votes).toBeGreaterThanOrEqual(100);
		expect(publication({ ...recipe, id: "copy" })).toBeUndefined();
		expect(recipeSchema.parse(recipe).mealTypes?.length).toBeGreaterThan(0);
	}
	for (const type of mealTypes)
		expect(starters.some((r) => r.mealTypes?.includes(type))).toBe(true);
	expect(
		starters.some(
			(r) =>
				matches(r, { ...filters, meal: "Lunch" }) &&
				matches(r, { ...filters, meal: "Dinner" }),
		),
	).toBe(true);
});

test("pairings favor complementary flavors, available equipment and shorter prep", () => {
	const main = {
		...blank,
		id: "tacos",
		name: "Beef tacos",
		tools: "Skillet",
		prep: 10,
		cook: 15,
	};
	const sides = ["Skillet", "Oven", "Pot", "Grill"].map((tools, i) => ({
		...blank,
		id: tools,
		name: i === 3 ? "Carrots" : "Lime rice",
		tools,
		mealTypes: ["Sides" as const],
		ingredients: i === 3 ? "carrots" : "rice",
		prep: i === 2 ? 60 : 5,
		cook: 10,
	}));
	expect(suggestSides(main, sides, filters)[0].side.tools).toBe("Oven");
	expect(
		suggestSides(main, sides, { ...filters, exclude: "rice" }).map(
			(x) => x.side.name,
		),
	).toEqual(["Carrots"]);
	expect(suggestSides(sides[0], sides, filters)).toEqual([]);
});

test("Crockpot aliases find slow cooker recipes and respect equipment exclusions", () => {
	const meals = starters.filter((r) => r.method === "Slow cooker");
	expect(meals.length).toBeGreaterThan(0);
	for (const r of meals) {
		expect(matches(r, { ...filters, search: "Crock-Pot" })).toBe(true);
		expect(matches(r, { ...filters, methods: "crockpot" })).toBe(true);
		expect(
			matches(r, { ...filters, search: "slow cooker", noSpecial: true }),
		).toBe(false);
	}
});

test("Quick requires an explicit tag, not just a short cook time", () => {
	const meal = { ...blank, prep: 10, cook: 20 };
	const quick = { ...filters, quick: true };
	expect(matches(meal, quick)).toBe(false);
	expect(matches({ ...meal, quick: true }, quick)).toBe(true);
	expect(matches({ ...meal, quick: true }, { ...quick, minutes: "15" })).toBe(
		false,
	);
});

test("no specialty equipment combines with quick and no-cook filters", () => {
	const meal = { ...blank, quick: true, prep: 10, cook: 0 };
	const f = { ...filters, noSpecial: true, quick: true, minutes: "0" };
	expect(matches(meal, f)).toBe(true);
	expect(matches({ ...meal, special: true }, f)).toBe(false);
	expect(matches({ ...meal, special: true }, { ...f, noSpecial: false })).toBe(
		true,
	);
	expect(matches({ ...meal, cook: 1 }, f)).toBe(false);
	expect(matches({ ...meal, cook: null }, f)).toBe(false);
	expect(matches({ ...meal, quick: false }, f)).toBe(false);
});

test("suggestions repair typos and exclusions recognize synonyms, not substrings", () => {
	const r = {
		...blank,
		ingredients: "1 aubergine\n3 scallions\n1 cup chickpeas\n1 chicken breast",
		method: "Sauté",
	};
	const options = choices([portions(r, 4).map((p) => p.name)], true);
	expect(suggest(options, "chikcen")[0]).toBe("chicken");
	expect(suggest(options, "spring on")).toContain("green onion");
	const f = {
		...filters,
		include: "eggplant, green onions, garbanzo beans",
		methods: "saute",
	};
	expect(matches(r, { ...f, exclude: "egg,pea" })).toBe(true);
	expect(matches(r, { ...f, exclude: "spring onion" })).toBe(false);
	expect(matches(r, { ...f, exclude: "chikcen" })).toBe(true);
});

test("combine filters and scale from base", () => {
	const f = {
		...filters,
		minutes: "15",
		include: "tomatoes,eggs",
		methods: "poach,pan fry",
		avoid: "pan fry",
	};
	const found = [
		{
			...blank,
			name: "Shakshouka",
			servings: 2,
			cook: 12,
			method: "Poach",
			ingredients: "5 eggs\n2 tomatoes",
		},
	].filter((r) => matches(r, f));
	expect(found.map((r) => r.name)).toEqual(["Shakshouka"]);
	expect(matches(found[0], { ...f, exclude: "eggs" })).toBe(false);
	expect([2, 1, 2].map((n) => portions(found[0], n)[0].amount)).toEqual([
		5, 2.5, 5,
	]);
});
