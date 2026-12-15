import ICAL from "ical.js";
import { expect, test } from "vitest";
import { calendar, candidates } from "./exchange";

test("graph drafts preserve missing steps for correction and export DST dates", () => {
	const recipes = candidates(
		{
			"@graph": [
				{
					"@type": "Recipe",
					name: "Soup, hot",
					recipeCategory: ["Lunch", "dinner"],
				},
				{ "@type": "Recipe", name: "Toast" },
			],
		},
		"https://example.org",
	);
	expect(recipes).toHaveLength(2);
	expect(recipes[0].mealTypes).toEqual(["Lunch", "Dinner"]);
	expect(recipes[0].steps).toBe("");
	const file = calendar(
		recipes.map((recipe, i) => ({
			id: String(i),
			slot: "Lunch",
			date: "2026-03-08",
			servings: 2,
			recipe,
		})),
	);
	expect(file.match(/BEGIN:VEVENT/g)).toHaveLength(2);
	expect(file).toContain(
		"DTSTART;VALUE=DATE:20260308\r\nDTEND;VALUE=DATE:20260309",
	);
	expect(file).toContain("Soup\\, hot");
	const events = new ICAL.Component(ICAL.parse(file))
		.getAllSubcomponents("vevent")
		.map((c) => new ICAL.Event(c));
	expect(events.map((e) => e.startDate.toString())).toEqual([
		"2026-03-08",
		"2026-03-08",
	]);
});
