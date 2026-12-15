import type { MealType, Recipe } from "./model";
import { publication } from "./recipes";

export const filters = {
	search: "",
	include: "",
	exclude: "",
	methods: "",
	avoid: "",
	minutes: "",
	minServings: "",
	rating: "",
	meal: "" as MealType | "",
	favorites: false,
	quick: false,
	bigBatch: false,
	noSpecial: false,
	noPork: false,
};

const aliases = new Map([
	["crockpot", "slow cooker"],
	["crock pot", "slow cooker"],
	["slow cooking", "slow cooker"],
	["scallion", "green onion"],
	["spring onion", "green onion"],
	["garbanzo bean", "chickpea"],
	["garbanzo", "chickpea"],
	["aubergine", "eggplant"],
	["courgette", "zucchini"],
	["capsicum", "bell pepper"],
	["coriander leaf", "cilantro"],
	["fresh coriander", "cilantro"],
	["rocket", "arugula"],
	["prawn", "shrimp"],
	["beef mince", "ground beef"],
	["minced beef", "ground beef"],
	["chilli", "chili"],
	["chile", "chili"],
	["yoghurt", "yogurt"],
	["caster sugar", "superfine sugar"],
	["air frying", "air fry"],
	["pan frying", "pan fry"],
	["deep frying", "deep fry"],
	["baking", "bake"],
	["roasting", "roast"],
	["grilling", "grill"],
	["sauteing", "saute"],
]);
const aliasPattern = new RegExp(
	`\\b(?:${[...aliases.keys()].join("|")})\\b`,
	"g",
);

/** Normalize spelling, plurals and aliases for matching, not display or storage. */
export function normalize(text: string) {
	return text
		.toLowerCase()
		.normalize("NFD")
		.replace(/\p{M}/gu, "")
		.replace(/[^\p{L}\d]+/gu, " ")
		.trim()
		.replace(/\bleaves\b/g, "leaf")
		.replace(/\bfries\b/g, "fry")
		.replace(/ies\b/g, "y")
		.replace(/oes\b/g, "o")
		.replace(/([^sui])s\b/g, "$1")
		.replace(aliasPattern, (word) => aliases.get(word) ?? word);
}

const terms = (text: string) => text.split(",").map(normalize).filter(Boolean);

/** Classify by the saved recipe yield, independent of planner portions. */
export function isBigBatch(recipe: Recipe) {
	return recipe.servings >= 8;
}

/** Treat unspecified sausage and cured meats as potential pork unless explicitly substituted. */
function listsPork(ingredients: string) {
	const meat =
		/\b(?:pork|porcine|pig|lard|gammon|guanciale|pancetta|prosciutto|bacon|ham|chorizo|pepperoni|salami|sausage|bratwurst|kielbasa|andouille|lardon)s?\b/i;
	const alternatives =
		/\b(?:turkey|chicken|beef|lamb|duck|vegan|vegetarian|plant-based|soy|tofu|tempeh|mushroom|coconut)[ -]+(?:(?:italian|smoked|breakfast|ground|spicy)[ -]+)*(?:bacon|ham|chorizo|pepperoni|salami|sausage|bratwurst|kielbasa|andouille)s?\b/gi;
	return meat.test(ingredients.replace(alternatives, ""));
}

/** Match whole words within one ingredient, never across lines or inside unrelated foods. */
export function matches(r: Recipe, f: typeof filters) {
	if (f.rating) {
		const score = publication(r)?.rating;
		if (
			f.rating === "unrated"
				? score !== undefined
				: score === undefined || score < Number(f.rating)
		)
			return false;
	}
	if (
		(f.minServings && r.servings < Number(f.minServings)) ||
		(f.quick && !r.quick) ||
		(f.bigBatch && !isBigBatch(r)) ||
		(f.noSpecial && r.special) ||
		(f.noPork && listsPork(r.ingredients)) ||
		(f.meal && !r.mealTypes?.includes(f.meal)) ||
		(f.minutes && (r.cook === null || r.cook > Number(f.minutes)))
	)
		return false;
	if (!f.include && !f.exclude && !f.search && !f.avoid && !f.methods)
		return true;
	const ingredients = r.ingredients
		.split("\n")
		.map((line) => ` ${normalize(line)} `);
	const food = (term: string) =>
		ingredients.some((line) => line.includes(` ${term} `));
	const method = normalize(r.method);
	const styles = terms(f.methods);
	const query = normalize(f.search);
	return (
		(!query ||
			normalize(r.name).includes(query) ||
			method.includes(query) ||
			ingredients.some((line) => line.includes(` ${query}`))) &&
		terms(f.include).every(food) &&
		!terms(f.exclude).some(food) &&
		(!styles.length || styles.some((style) => method.includes(style))) &&
		!terms(f.avoid).some((style) => method.includes(style))
	);
}

/** Count distinct recipes rather than letting repeated ingredients dominate the suggestions. */
export function choices(groups: string[][], ingredients = false) {
	const counts = new Map<string, number>();
	for (const group of groups) {
		const names = new Set<string>();
		for (const line of group) {
			if (!ingredients) {
				for (const part of line.split(/[,/;+]/)) names.add(normalize(part));
				continue;
			}
			const name = normalize(line.split(/[,;(]/)[0]).replace(
				/^(?:(?:large|medium|small|fresh|chopped|diced|handful|bunch|clove|sprig|slice|can|pinch|of|boneless|skinless) )+/,
				"",
			);
			if (!name || /^\d/.test(name)) continue;
			names.add(name);
			for (const word of name.split(" ")) {
				if (
					word.length >= 3 &&
					!/^(and|for|the|with|optional|taste|ground|dried|cooked|red|green|white|black|brown|baby|bell|frozen|canned|chopped|fresh|finely|grated|extra|virgin|clove|breast|thigh|fillet|sliced|cut|into|juice|from|plus|more|serve|serving)$/.test(
						word,
					)
				)
					names.add(word);
			}
		}
		for (const name of names)
			if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
	}
	return [...counts.keys()].sort(
		(a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0),
	);
}

// Only suggest near matches. Never silently apply a typo correction to an exclusion.
function near(a: string, b: string) {
	if (a.length < 4 || Math.abs(a.length - b.length) > 1) return false;
	let i = 0;
	while (i < a.length && a[i] === b[i]) i++;
	if (a.length !== b.length)
		return (
			a.slice(i + Number(a.length > b.length)) ===
			b.slice(i + Number(b.length > a.length))
		);
	return (
		a.slice(i + 1) === b.slice(i + 1) ||
		(a[i] === b[i + 1] &&
			a[i + 1] === b[i] &&
			a.slice(i + 2) === b.slice(i + 2))
	);
}

/** Offer a small, ranked list, including partial regional names and common typos. */
export function suggest(
	options: string[],
	text: string,
	selected: string[] = [],
) {
	const query = normalize(text);
	const available = options.filter((name) => !selected.includes(name));
	if (!query) return available.slice(0, 5);
	const alternatives = [...aliases]
		.filter(([alias]) => alias.startsWith(query) || near(query, alias))
		.map(([, target]) => target);
	const rank = (name: string) => {
		if (name === query) return 0;
		if (name.startsWith(query)) return 1;
		if (name.includes(query) || alternatives.includes(name)) return 2;
		if (near(query, name)) return 3;
		return 4;
	};
	return available
		.filter((name) => rank(name) < 4)
		.sort((a, b) => rank(a) - rank(b))
		.slice(0, 5);
}
