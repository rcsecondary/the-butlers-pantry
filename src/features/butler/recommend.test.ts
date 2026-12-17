import { expect, test } from "vitest";
import { initial, type Recipe, schema } from "../../domain/model";
import { blank, portions, starters } from "../../domain/recipes";
import { shift, today } from "../../domain/week";
import {
	available,
	entry,
	options,
	presets,
	replacements,
	shortcuts,
} from "./recommend";

const place = { date: today(), slot: "Dinner" };
test("planned lentils replace simmering but keep parallel prep and scale once", () => {
	const recipe = starters.find((r) =>
		r.ingredients.includes("1.5 cups black lentils"),
	);
	if (!recipe) throw new Error("Missing black lentil salad");
	const servings = recipe.servings * 2;
	const change = shortcuts(initial, recipe, servings).find((i) =>
		i.product.startsWith("Canned"),
	)?.change;
	if (!change) throw new Error("Missing canned option");
	const planned = entry(
		{
			...place,
			recipe,
			servings,
			changes: [change],
			locked: false,
			reasons: [],
		},
		"planned",
	);
	expect(portions(planned.recipe, servings)[0]).toMatchObject({
		amount: 7.5,
		name: "canned black lentils (drained)",
	});
	expect(planned.recipe.steps).toContain("shred the kale");
	expect(planned.recipe.steps).not.toContain("simmer lentils");
	expect(recipe.steps).toContain("simmer lentils");
	expect(schema.parse({ ...initial, entries: [planned] }).entries[0]).toEqual(
		planned,
	);
});
const rice: Recipe = {
	...blank,
	id: "rice",
	name: "Rice",
	ingredients: "1 cup rice",
	steps: "Cook.",
	mealTypes: ["Dinner"],
	prep: 5,
	cook: 20,
};
const family = {
	...rice,
	name: "Stew",
	id: "stew",
	servings: 10,
	ingredients: "2 carrots",
};
const traveler = { name: "Traveler", goals: presets.Traveler, tips: true };
test("styles change the order but never override exclusions, slot or time limits", () => {
	const recipes = [
		rice,
		family,
		{ ...family, id: "bacon", ingredients: "1 bacon" },
		{ ...family, id: "ham", ingredients: "1 onion" },
		{ ...family, id: "slow", cook: 60 },
		{ ...family, id: "side", mealTypes: [] },
	];
	const pantry = { ...initial, noPork: true, exclusions: "onion" };
	expect(
		options(pantry, recipes, traveler, place, [], 30).map((m) => m.recipe.id),
	).toEqual(["rice", "stew"]);
	expect(
		options(
			pantry,
			recipes,
			{ ...traveler, goals: presets["Full house"] },
			place,
			[],
			30,
		)[0].recipe.id,
	).toBe("stew");
	expect(shortcuts(pantry, rice).map((s) => s.product)).toContain(
		"Instant rice",
	);
	expect(
		shortcuts({ ...pantry, exclusions: "instant rice" }, rice).map(
			(s) => s.product,
		),
	).toEqual(["Microwavable rice"]);
});

test("ready-made alternatives scale with servings and skip incompatible dishes", () => {
	const bowl = {
		...rice,
		ingredients:
			"2 cloves garlic\n500 g cooked brown rice\n3 cups cooked chickpeas",
	};
	const ideas = shortcuts(initial, bowl, 2);
	expect(ideas.map((i) => i.product)).toEqual([
		"Microwavable brown rice",
		"Canned chickpeas",
	]);
	expect(ideas[0].tip).toContain("1 × 250 g pouch");
	expect(ideas[1].tip).toContain("1 1/2 cups");
	const salad = {
		...rice,
		name: "Lentil salad",
		ingredients: "1 cup dry French green lentils",
	};
	expect(shortcuts(initial, salad).map((i) => i.product)).toEqual([
		"Canned French green lentils",
		"Microwavable French green lentils",
	]);
	expect(
		shortcuts(initial, {
			...rice,
			name: "Soup",
			ingredients:
				"1 cup rice\n1 cup split red lentils\n400 g canned beans\n1 tsp rice vinegar",
		}),
	).toEqual([]);
});
test("occupied slots replace all matching dishes but not other meals or flexible entries", () => {
	const meal = options(initial, [rice], traveler, place, [], 0)[0];
	const accepted = entry(meal, "one");
	const data = { ...initial, entries: [accepted] };
	expect(schema.parse(data)).toEqual(data);
	expect(available(data, place)).toBe(true);
	const side = { ...accepted, id: "side" };
	expect(
		replacements(
			[
				accepted,
				side,
				{ ...accepted, id: "lunch", slot: "Lunch" },
				{ ...accepted, id: "other", date: shift(place.date, 1) },
				{ ...accepted, id: "flex", weekOnly: true },
			],
			[place],
		),
	).toEqual([accepted, side]);
	expect(
		available({ ...data, entries: [{ ...accepted, weekOnly: true }] }, place),
	).toBe(true);
	expect(available(initial, { ...place, date: shift(today(), -1) })).toBe(
		false,
	);
	expect(available({ ...initial, slots: ["Lunch"] }, place)).toBe(false);
});
