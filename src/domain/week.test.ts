import { expect, test } from "vitest";
import { groceries, reconcile } from "./groceries";
import { initial, schema } from "./model";
import { starters } from "./recipes";
import { rank, shift, week } from "./week";

test("consolidate compatible quantities and reopen checks after a move", () => {
	const date = "2026-12-14",
		days = week(date, initial.start);
	const first = {
		id: "1",
		recipe: { ...starters[0], servings: 4, ingredients: "300 g spinach" },
		slot: "Dinner",
		date,
		servings: 2,
	};
	const second = {
		...first,
		id: "2",
		servings: 4,
		recipe: { ...first.recipe, ingredients: "0.2 kg spinach\n1 cup spinach" },
	};
	const data = schema.parse({ ...initial, entries: [first, second] });
	const totals = () =>
		groceries(data, days).find((x) => x.name === "spinach" && x.unit === "g");
	expect(totals()?.total).toBe(350);
	second.date = shift(date, 7);
	data.entries[1] = second;
	expect(totals()?.total).toBe(150);
	expect(
		groceries(data, week(second.date, data.start)).find((x) => x.unit === "g")
			?.total,
	).toBe(200);
	const key = totals()?.check ?? "";
	data.checks[key] = 150;
	first.servings = 4;
	data.entries[0] = first;
	expect(reconcile(data)[key]).toBeLessThan(300);
	expect(schema.safeParse({ ...data, entries: [{}] }).success).toBe(false);
});
test("snapshots and suggestions across New Year", () => {
	const recipe = { ...starters[0], ingredients: "2 eggs" };
	const [entry] = schema.parse({
		...initial,
		entries: [
			{ id: "1", date: "2026-12-31", slot: "Lunch", servings: 2, recipe },
		],
	}).entries;
	recipe.ingredients = "salt";
	expect(
		rank(
			[...starters, { ...recipe, id: "test", ingredients: "3 eggs" }],
			[entry],
		)[0].shared,
	).toContain("eggs");
	expect(week(shift(entry.date, 7), 1)[0]).toBe("2027-01-04");
});
