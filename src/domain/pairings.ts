import { type filters, matches } from "./discovery";
import type { Recipe } from "./model";

const flavors: [RegExp, RegExp, string][] = [
	[
		/taco|quesadilla|burrito|fajita/i,
		/cilantro|lime|corn|caviar/i,
		"Lime and fresh herbs brighten the filling",
	],
	[
		/burger|sloppy joe|sandwich|blt|grilled cheese/i,
		/slaw|cucumber/i,
		"Cool crunch balances a rich sandwich",
	],
	[
		/pasta|spaghetti|rigatoni|soup|lasagna/i,
		/garlic bread/i,
		"Toasted garlic complements the sauce or broth",
	],
	[
		/salmon|fish|shrimp|chicken/i,
		/green beans|broccoli|brussels/i,
		"Adds a green vegetable alongside the protein",
	],
	[
		/steak|meatball|roast|chop|stroganoff/i,
		/potato|brussels/i,
		"A hearty complement to savory meat",
	],
	[
		/curry|thai|teriyaki|stir.fry|spicy/i,
		/cucumber|rice|quinoa/i,
		"A mild counterpoint to bold seasoning",
	],
	[
		/salad|falafel|greek/i,
		/hummus|quinoa/i,
		"Adds substance to a lighter dish",
	],
];
const equipment = [
	/\boven\b/i,
	/\bgrill\b/i,
	/\b(?:skillet|frying pan|wok)\b/i,
	/\b(?:pot|saucepan)\b/i,
];

function duration(r: Recipe) {
	return r.prep === null || r.cook === null ? null : r.prep + r.cook;
}

/** Prefer complementary, practical sides without requiring the main's search terms. */
export function suggestSides(
	main: Recipe,
	recipes: Recipe[],
	f: typeof filters,
) {
	if (
		main.mealTypes?.includes("Sides") ||
		(main.mealTypes?.every((t) => t === "Breakfast") && main.mealTypes.length)
	)
		return [];
	const limit = duration(main);
	const restrictions = {
		...f,
		meal: "Sides" as const,
		search: "",
		include: "",
		methods: "",
	};
	return recipes
		.filter(
			(side) =>
				side.id !== main.id && !side.archived && matches(side, restrictions),
		)
		.map((side) => {
			const time = duration(side);
			const flavor = flavors.find(
				([dish, match]) => dish.test(main.name) && match.test(side.name),
			)?.[2];
			const conflict = equipment.some(
				(tool) => tool.test(main.tools) && tool.test(side.tools),
			);
			const timing = limit !== null && time !== null ? time - limit : null;
			const vegetable =
				/broccoli|brussels|green bean|slaw|salad|squash|caviar/i.test(
					side.name,
				);
			const score =
				(flavor ? 8 : 0) +
				(vegetable ? 2 : 0) +
				(side.cook === 0 ? 2 : 0) -
				(conflict ? 4 : 0) -
				(timing === null ? 3 : Math.max(0, timing) / 5) -
				(side.prep ?? 15) / 15;
			const reason = [
				flavor ?? (vegetable ? "Adds vegetables" : ""),
				side.cook === 0
					? "No cooking"
					: conflict
						? "Uses shared equipment"
						: side.method,
				timing !== null && timing > 0
					? `Start ${timing} min before the main`
					: "",
			]
				.filter(Boolean)
				.join(" · ");
			return { side, reason, score, time };
		})
		.sort((a, b) => b.score - a.score)
		.slice(0, 3);
}
