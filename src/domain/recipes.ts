import bonAppetit from "./bon-appetit.json" with { type: "json" };
import catalog from "./curated.json" with { type: "json" };
import { normalize } from "./discovery";
import loveLemons from "./love-lemons.json" with { type: "json" };
import { type Recipe, recipeSchema } from "./model";
import recipeTin from "./recipe-tin.json" with { type: "json" };
import sides from "./sides.json" with { type: "json" };
import slowCooker from "./slow-cooker.json" with { type: "json" };
import staples from "./staples.json" with { type: "json" };

export const blank: Recipe = {
	id: "",
	name: "",
	servings: 4,
	cook: null,
	prep: null,
	ingredients: "",
	steps: "",
	tools: "",
	method: "",
	special: false,
	nutrition: "",
	source: "",
	archived: false,
};
const collections = [
	{
		items: catalog,
		prefix: "gf",
		publisher: "Good Food",
		base: "https://www.bbcgoodfood.com/recipes/",
	},
	{
		items: bonAppetit,
		prefix: "ba",
		publisher: "Bon Appétit",
		base: "https://www.bonappetit.com/recipe/",
	},
	{
		items: recipeTin,
		prefix: "rte",
		publisher: "RecipeTin Eats",
		base: "https://www.recipetineats.com/",
	},
	{
		items: loveLemons,
		prefix: "ll",
		publisher: "Love & Lemons",
		base: "https://www.loveandlemons.com/",
	},
];
const published = [
	...collections.flatMap(({ items, prefix, publisher, base }) =>
		items.map((item) => ({
			...item,
			publisher,
			id: `${prefix}-${item.slug}`,
			source: `${base}${item.slug}${base.endsWith(".com/") ? "/" : ""}`,
		})),
	),
	...staples.map((item) => ({ ...item, id: `staple-${item.slug}` })),
	...sides.map((item) => ({ ...item, id: `side-${item.slug}` })),
	...slowCooker.map((item) => ({ ...item, id: `slow-${item.slug}` })),
];
const publications = new Map(published.map((item) => [item.id, item]));
/** Identify specialty tools without listing ordinary utensils on compact cards. */
export function specialtyTools(tools: string) {
	return tools.match(
		/(?:immersion )?blender|food processor|waffle iron|slow cooker/gi,
	);
}
/** Split saved category strings into deduplicated choices, preserving compound tool names. */
export function recipeCategories(
	values: readonly string[],
	kind: "method" | "tools",
) {
	const options = new Map<string, string>();
	for (const text of values) {
		for (const part of text.split(
			kind === "method" ? /[,/;+]|\s+and\s+/i : /[,/;+]/,
		)) {
			const value = part.trim().replace(/\s+/g, " ");
			const key = normalize(value);
			if (key && !options.has(key))
				options.set(key, value[0].toUpperCase() + value.slice(1));
		}
	}
	return [...options.values()].sort((a, b) => a.localeCompare(b));
}

/**
 * Derive timing and equipment flags; retain source nutrition only for unchanged ingredients and yield.
 * Nutrition is never estimated from recipe text.
 */
export function inferRecipeMetadata(recipe: Recipe, original: Recipe) {
	const signature = (value: Recipe) =>
		portions(value, value.servings)
			.map(({ amount, unit, name }) =>
				JSON.stringify([amount, unit, normalize(name)]),
			)
			.sort()
			.join("\n");
	return {
		quick:
			recipe.prep !== null &&
			recipe.cook !== null &&
			recipe.prep + recipe.cook <= 30,
		special: Boolean(specialtyTools(recipe.tools)),
		nutrition:
			recipe.servings === original.servings &&
			signature(recipe) === signature(original)
				? original.nutrition
				: "",
	};
}
export const starters: Recipe[] = published.map(
	({ ingredients, steps, ...details }) =>
		recipeSchema.parse({
			...blank,
			...details,
			special: Boolean(specialtyTools(details.tools)),
			ingredients: ingredients.join("\n"),
			steps: steps.join("\n"),
		}),
);
/** Only attribute the publisher's rating to the corresponding bundled meal. */
export function publication(recipe: Recipe) {
	const item = publications.get(recipe.id);
	return item?.source === recipe.source ? item : undefined;
}

/** Preserve ambiguous lines rather than guessing at units or quantities. */
export function portions(r: Recipe, n: number) {
	return r.ingredients
		.split("\n")
		.map((s) => s.trim())
		.filter(Boolean)
		.map((raw) => {
			const m = raw.match(
				/^(\d+(?:\.\d+)?)(?:\/([1-9]\d*))?\s+(?:(kg|g|oz|lb|ml|l|cups?|tbsp|tsp)\s+)?(.+)$/i,
			);
			if (!m || /^[\d/]/.test(m[4]) || /to taste/i.test(raw))
				return { raw, name: raw.toLowerCase(), amount: null, unit: "" };
			const amount = ((Number(m[1]) / Number(m[2] ?? 1)) * n) / r.servings;
			return {
				raw,
				name: m[4].toLowerCase().trim(),
				amount: Number.isFinite(amount) && amount > 0 ? amount : null,
				unit: m[3]?.toLowerCase().replace("cups", "cup") ?? "",
			};
		});
}
/** Round only at presentation time. */
export const fmt = (n: number) => Number(n.toPrecision(5)).toString();
