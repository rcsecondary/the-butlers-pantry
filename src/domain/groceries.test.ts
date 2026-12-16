import { expect, test } from "vitest";
import {
	cookingMeasure,
	groceries,
	purchase,
	reconcile,
	shoppingList,
} from "./groceries";
import { initial } from "./model";
import { blank } from "./recipes";
import { week } from "./week";

test("cooking uses kitchen fractions and measurable quantities after scaling", () => {
	expect(cookingMeasure(1 / 3, "cup")).toBe("1/3 cup");
	expect(cookingMeasure(1.75, "cup")).toBe("1 3/4 cups");
	expect(cookingMeasure(0.5, "")).toBe("1/2");
	expect(cookingMeasure(1 / 16, "cup")).toBe("1 tbsp");
	expect(cookingMeasure(1 / 12, "tbsp")).toBe("1/4 tsp");
	expect(cookingMeasure(0.01, "tsp")).toBe("< 1/8 tsp");
	expect(cookingMeasure(1 / 3, "kg")).toBe("≈ 333 g");
	expect(cookingMeasure(1 / 3, "g")).toBe("≈ 0.33 g");
	expect(cookingMeasure(0.001, "ml")).toBe("< 0.01 ml");
});

test("shop by product form before flavor, including aliases and unfamiliar products", () => {
	const days = week("2026-12-14", initial.start);
	const ingredients = [
		"2 red bell peppers",
		"1 yellow capsicum",
		"1 clove garlic",
		"1 tsp garlic powder",
		"1 tsp black pepper",
		"1 cup frozen bell peppers",
		"1 cup chicken broth",
		"1 eggplant",
		"1 tbsp dragonfruit powder",
		"1 mystery root",
	].join("\n");
	const recipe = { ...blank, servings: 1, ingredients };
	const rows = shoppingList(
		{
			...initial,
			entries: [{ id: "1", date: days[0], slot: "Lunch", recipe, servings: 1 }],
		},
		days,
	);
	expect(Object.fromEntries(rows.map((row) => [row.name, row.aisle]))).toEqual({
		"red bell peppers": "Produce",
		"yellow capsicum": "Produce",
		"garlic cloves": "Produce",
		"garlic powder": "Pantry",
		"black pepper": "Pantry",
		"frozen bell peppers": "Frozen",
		"chicken broth": "Pantry",
		eggplant: "Produce",
		"dragonfruit powder": "Pantry",
		"mystery root": "Other",
	});
});

test("group aliases, mixed units and unmeasured items once per weekly purchase", () => {
	const days = week("2026-12-14", initial.start);
	const entries = [
		"1 clove garlic\n1 scallion\n1 lb ground beef\n1 tbsp olive oil\nsalt to taste\n100 g spinach",
		"2 garlic cloves, minced\n2 sliced green onions\n100 g ground beef\n490 ml olive oil\nsalt\n1 cup spinach",
	].map((ingredients, i) => ({
		id: String(i),
		date: days[i],
		slot: "Dinner",
		servings: 1,
		recipe: { ...blank, name: i ? "Soup" : "Stew", servings: 1, ingredients },
	}));
	const rows = shoppingList({ ...initial, entries }, days);
	expect(rows).toHaveLength(6);
	expect(rows.every((r) => r.meals.length === 2)).toBe(true);
	const byName = Object.fromEntries(rows.map((r) => [r.name, r]));
	expect(byName["garlic cloves"].required).toBe("3 garlic cloves");
	expect(byName["green onions"].required).toBe("3 green onions");
	expect(byName["ground beef"].buy).toBe("2 packs (500 g each)");
	expect(byName["olive oil"].required).toBe("505 ml");
	expect(byName.salt.required).toContain("As needed");
	expect(byName.spinach.required).toBe("≈ 130 g");
	expect(byName.spinach.buy).toBe("1 bag (200 g each)");
});

test("round only after combining corn, cheddar and whole peppers", () => {
	const days = week("2026-12-14", initial.start);
	const recipe = {
		...blank,
		servings: 1,
		ingredients:
			"2 cups corn kernels\n40 g corn kernels\n1 cup shredded cheddar cheese\n70 g cheddar\n1 slice cheddar cheese\n1 jalapeño\n1/2 jalapeno",
	};
	const rows = shoppingList(
		{
			...initial,
			entries: [{ id: "1", date: days[0], slot: "Lunch", recipe, servings: 1 }],
		},
		days,
	);
	expect(rows).toHaveLength(3);
	expect(rows).toEqual(
		expect.arrayContaining([
			expect.objectContaining({
				name: "corn kernels",
				required: "≈ 360 g",
				buy: "2 bags (340 g each)",
			}),
			expect.objectContaining({
				name: "cheddar",
				required: "≈ 203 g",
				buy: "2 packs (200 g each)",
			}),
			expect.objectContaining({
				name: "jalapeños",
				required: "1 1/2 jalapeños",
				buy: "2 whole",
			}),
		]),
	);
});

test("combine whole eggs across recipes before rounding to cartons", () => {
	const days = week("2026-12-14", initial.start);
	const entries = ["1 egg", "8 large eggs"].map((ingredients, i) => ({
		id: String(i),
		date: days[i],
		slot: "Breakfast",
		servings: 1,
		recipe: {
			...blank,
			name: i ? "Omelet" : "Pancakes",
			servings: 1,
			ingredients,
		},
	}));
	const rows = groceries({ ...initial, entries }, days);
	expect(rows).toMatchObject([
		{ name: "eggs", total: 9, meals: ["Pancakes", "Omelet"] },
	]);
	expect(purchase(rows[0])).toBe("1 pack (12 eggs each)");
});

test("show kitchen measures without rounding the purchase calculation", () => {
	const days = week("2026-12-14", initial.start);
	const recipe = {
		...blank,
		servings: 1,
		ingredients:
			"2/3 avocado\n2.9167 ml new spice\n1 tbsp salt\n1/2 cup frozen corn\n500.1 g ground beef\n0.01 tsp extract",
	};
	const rows = shoppingList(
		{
			...initial,
			entries: [{ id: "1", date: days[0], slot: "Lunch", recipe, servings: 1 }],
		},
		days,
	);
	expect(rows.map((r) => r.required)).toEqual(
		expect.arrayContaining([
			"2/3 avocado",
			"≈ 5/8 tsp",
			"1 tbsp",
			"1/2 cup",
			"≈ 500 g",
			"< 1/8 tsp",
		]),
	);
	expect(rows.find((r) => r.name === "ground beef")?.buy).toBe(
		"2 packs (500 g each)",
	);
});

test("combine singular and plural produce but keep different products separate", () => {
	const days = week("2026-12-14", initial.start);
	const recipe = {
		...blank,
		servings: 1,
		ingredients: "1 tomato\n2 tomatoes\n3 cherry tomatoes\n1 egg white\n2 eggs",
	};
	const entries = [
		{ id: "1", date: days[0], slot: "Lunch", servings: 1, recipe },
	];
	const rows = groceries({ ...initial, entries }, days);
	expect(Object.fromEntries(rows.map((r) => [r.name, r.total]))).toEqual({
		tomatoes: 3,
		"cherry tomatoes": 3,
		"egg white": 1,
		eggs: 2,
	});
});

test("recommend whole dozen-packs and bottles without changing required amounts", () => {
	expect(purchase({ name: "eggs", total: 13, unit: "" })).toBe(
		"2 packs (12 eggs each)",
	);
	expect(purchase({ name: "eggs", total: 12, unit: "" })).toBe(
		"1 pack (12 eggs each)",
	);
	expect(purchase({ name: "olive oil", total: 12, unit: "tbsp" })).toBe(
		"1 bottle (500 ml each)",
	);
	expect(purchase({ name: "olive oil", total: 0.6, unit: "l" })).toBe(
		"2 bottles (500 ml each)",
	);
	expect(purchase({ name: "bread flour", total: 1.5, unit: "kg" })).toBe(
		"2 bags (1000 g each)",
	);
	expect(purchase({ name: "butter", total: 1, unit: "lb" })).toBe(
		"2 packs (250 g each)",
	);
	expect(purchase({ name: "carrots", total: 1.5, unit: "" })).toBe("2 whole");
});

test("do not guess density, unknown packages, or ambiguous quantities", () => {
	for (const row of [
		{ name: "flour", total: 2, unit: "cup" },
		{ name: "olive oil", total: 100, unit: "g" },
		{ name: "egg whites", total: 13, unit: "" },
		{ name: "handful basil", total: 1, unit: "" },
		{ name: "salt to taste", total: 0, unit: "" },
		{ name: "eggs", total: Number.NaN, unit: "" },
		{ name: "rice vinegar", total: 2, unit: "cup" },
		{ name: "rice noodles", total: 500, unit: "g" },
		{ name: "chicken stock", total: 500, unit: "ml" },
		{ name: "chicken bouillon", total: 1, unit: "" },
		{ name: "cooked rice", total: 2, unit: "" },
	])
		expect(purchase(row)).toBeUndefined();
});

test.each([
	["boneless skinless chicken thighs", 1, "kg", "2 packs (500 g each)"],
	["large boneless skinless chicken breasts", 5, "", "3 packs (2 pieces each)"],
	["skinless salmon fillets", 720, "g", "2 packs (400 g each)"],
	["skinless salmon fillets", 3, "", "2 packs (2 fillets each)"],
	["ground chicken", 1, "lb", "1 pack (500 g each)"],
	["sirloin steak", 750, "g", "2 packs (500 g each)"],
	["peeled deveined shrimp", 1, "lb", "1 pack (500 g each)"],
	["thin pork sausages", 8, "", "2 packs (6 sausages each)"],
	["extra-firm tofu", 14, "oz", "1 pack (400 g each)"],
	["diced firm tofu", 0.5, "cup", "1 pack (400 g each)"],
	["shredded cooked chicken", 2, "cup", "2 packs (250 g each)"],
	["dry French green lentils", 3, "cup", "2 bags (500 g each)"],
	["short-grain white rice", 2 / 3, "cup", "1 bag (500 g each)"],
	["basmati rice", 3, "cup", "2 bags (500 g each)"],
	["brown basmati rice", 750, "g", "2 bags (500 g each)"],
	["cooked brown basmati rice", 500, "g", "2 pouches (250 g each)"],
	["hot cooked jasmine rice", 3, "cup", "3 pouches (250 g each)"],
	["cold cooked rice", 2, "cup", "2 pouches (250 g each)"],
])("recommend packages for %s (%s %s)", (name, total, unit, expected) => {
	expect(purchase({ name, total, unit })).toBe(expected);
});

test("rice cup estimates work after grocery normalization without changing required totals", () => {
	const days = week("2026-12-14", initial.start);
	const recipe = {
		...blank,
		id: "rice",
		name: "Rice",
		servings: 4,
		ingredients: "3 cups basmati rice\n3 cups hot cooked jasmine rice",
	};
	const data = {
		...initial,
		entries: [{ id: "1", date: days[0], slot: "Dinner", servings: 4, recipe }],
	};
	const rows = groceries(data, days);
	expect(rows.map((row) => row.total)).toEqual([144, 144]);
	expect(rows.map(purchase)).toEqual([
		"2 bags (500 g each)",
		"3 pouches (250 g each)",
	]);
});

test("estimate after combining scaled meals and preserve quantity-based checkmarks", () => {
	const days = week("2026-12-14", initial.start);
	const recipe = {
		...blank,
		id: "eggs",
		name: "Eggs",
		servings: 2,
		ingredients: "12 eggs\n12 tbsp olive oil",
	};
	const first = { id: "1", date: days[0], slot: "Dinner", servings: 1, recipe };
	const data = {
		...initial,
		checks: { ...initial.checks },
		entries: [first, { ...first, id: "2", servings: 7 / 6 }],
	};
	const rows = groceries(data, days);
	const eggs = rows.find((row) => row.name === "eggs");
	const oil = rows.find((row) => row.name === "olive oil");
	if (!eggs || !oil) throw new Error("Missing groceries");
	expect(eggs.total).toBe(13);
	expect(purchase(eggs)).toBe("2 packs (12 eggs each)");
	expect(oil.total).toBe(39);
	expect(purchase(oil)).toBe("1 bottle (500 ml each)");
	data.checks[eggs.check] = eggs.total;
	expect(reconcile(data)[eggs.check]).toBe(13);
	data.entries.push({ ...first, id: "3" });
	expect(groceries(data, days).find((row) => row.name === "eggs")?.total).toBe(
		19,
	);
	expect(reconcile(data)[eggs.check]).toBe(13);
});
