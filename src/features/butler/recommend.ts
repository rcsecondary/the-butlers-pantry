import { z } from "zod";
import { filters, matches, normalize } from "../../domain/discovery";
import { cookingMeasure } from "../../domain/groceries";
import {
	type Entry,
	enabledSlots,
	type Pantry,
	type Recipe,
} from "../../domain/model";
import { portions } from "../../domain/recipes";
import { rank, today } from "../../domain/week";

export const priorities = z.enum([
	"Pantry staples",
	"Frozen foods",
	"Extra portions",
	"Quick meals",
	"Few ingredients",
	"Ingredient reuse",
	"New recipes",
	"Simple equipment",
]);
type Priority = z.infer<typeof priorities>;
export const presets: Record<string, Priority[]> = {
	"Balanced cook": [],
	Traveler: ["Pantry staples", "Frozen foods"],
	"Full house": ["Extra portions", "Quick meals"],
	"Weeknight sprinter": ["Quick meals", "Simple equipment"],
	"Budget keeper": ["Pantry staples", "Ingredient reuse"],
	"Batch cook": ["Extra portions", "Ingredient reuse"],
	Minimalist: ["Few ingredients", "Simple equipment"],
	Adventurer: ["New recipes"],
	"Waste watcher": ["Ingredient reuse", "Few ingredients"],
	"Home chef": ["New recipes", "Ingredient reuse"],
};
export const styleSchema = z.object({
	name: z.string().refine((name) => Object.hasOwn(presets, name)),
	goals: z.array(priorities),
	tips: z.boolean(),
});
export type Style = z.infer<typeof styleSchema>;
export type Place = { date: string; slot: string };
export type PickMeal = Place & {
	changes?: Replacement[];
	recipe: Recipe;
	reasons: string[];
	locked: boolean;
	servings: number;
};

const staple =
	/^(?:(?:brown|white|basmati|jasmine|long grain) rice|rice|pasta|spaghetti|macaroni|rolled oat|oat|flour|sugar|salt|pepper|olive oil|vegetable oil|soy sauce|vinegar|honey|peanut butter|tomato paste|dry lentil|dried bean|canned .+|tinned .+)$/;
const swaps = [
	[
		/^(?:fresh )?broccoli(?: floret)?$/,
		"frozen broccoli",
		"Best for cooked dishes, not raw salads. Allow for extra moisture.",
	],
	[
		/^(?:garlic|garlic clove|clove garlic|fresh garlic)$/,
		"jarred minced garlic",
		"For minced garlic, not whole cloves. Check the jar for equivalents.",
	],
	[
		/^(?:fresh )?spinach$/,
		"frozen spinach",
		"For cooked fillings only. Cook as directed on the pack and drain well.",
	],
	[
		/^(?:yellow |white |red )?onion$/,
		"pre-diced onion",
		"Choose this when the recipe asks for chopped onion, not slices.",
	],
] as const;

function allowed(data: Pantry, r: Recipe) {
	return (
		!r.archived &&
		matches(r, {
			...filters,
			noPork: !!data.noPork,
			exclude: data.exclusions ?? "",
		})
	);
}

type Replacement = {
	raw: string;
	product: string;
	ingredient: string;
	direction: string;
	skip?: string;
};
const lentilStarts = [
	"Bring water to a boil and simmer lentils for 20-25 minutes until tender but intact. Meanwhile, ",
	"Simmer lentils in plenty of water until tender but intact, about 20 minutes. Drain well.",
];

/** Only offer edits at the original yield, so later serving changes scale once. */
export function shortcuts(data: Pantry, r: Recipe, servings = r.servings) {
	const ideas = new Map<
		string,
		{ product: string; tip: string; change?: Replacement }
	>();
	if (!allowed(data, r)) return [];
	const items = portions(r, servings);
	const context = `${r.name}\n${r.steps}`;
	for (const { name, amount, unit, raw } of items) {
		function offer(
			product: string,
			tip: string,
			direction?: string,
			skip?: string,
		) {
			if (!allowed(data, { ...r, ingredients: product })) return;
			let change: Replacement | undefined;
			if (
				direction &&
				amount &&
				unit &&
				items.filter((i) => i.raw === raw).length === 1
			) {
				const prefix = skip
					? `${Number.parseFloat(raw) * 2.5} cups `
					: raw.slice(0, -name.length);
				const ingredient = `${prefix}${product}${product.startsWith("Canned") ? " (drained)" : ""}`;
				if (allowed(data, { ...r, ingredients: ingredient }))
					change = { raw, product, ingredient, direction, skip };
			}
			ideas.set(product, { product, tip, change });
		}
		const food = normalize(name);
		const cooked = /\b(?:cooked|precooked)\b/.test(food);
		const measure =
			amount && unit ? cookingMeasure(amount, unit) : "the listed amount";
		const rice = food.match(
			/^(?:(?:hot|cold|cooked|precooked|dry|uncooked|steamed) )*((?:(?:white|brown|long grain|basmati|jasmine) )*rice)$/,
		);
		if (
			rice &&
			!/\b(?:risotto|paella|pilaf|rice pudding|sushi)\b/i.test(context)
		) {
			const variety = rice[1];
			if (cooked || food.includes("steamed")) {
				const cold =
					/\bcold\b/.test(food) || /fried rice|chilled rice/i.test(context);
				const count = amount && unit === "g" ? Math.ceil(amount / 250) : 0;
				const packs = count
					? ` Buy ${count} × 250 g ${count === 1 ? "pouch" : "pouches"}.`
					: "";
				const direction = cold
					? "Choose ready-to-eat rice suitable for cold use. Keep it chilled until needed; follow the packet instructions."
					: "Heat as directed on the pouch just before the recipe calls for cooked rice.";
				offer(
					`Microwavable ${variety}`,
					`Use ${measure} of prepared rice.${packs} ${direction}`,
					direction,
				);
			} else if (
				!/\b(?:soup|stew|casserole|one[- ]pot|absorb|broth|stock)\b/i.test(
					context,
				)
			) {
				offer(
					"Instant rice",
					"Only for rice cooked separately. Use the packet’s cooked yield, water and timing instead of the stovetop instructions.",
				);
				offer(
					`Microwavable ${variety}`,
					"If served separately, skip boiling the rice and heat the pouch as directed. Match the cooked yield, not the dry quantity.",
				);
			}
		}
		const pulse = food.match(
			/^(?:(?:dry|dried|cooked|precooked|uncooked|drained|rinsed|warm|cold) )*((?:(?:french|green|black|brown) )*lentil|chickpea|(?:black|white|kidney|pinto|cannellini|navy) bean)$/,
		);
		if (!pulse) continue;
		const lentils = pulse[1].endsWith("lentil");
		if (
			!cooked &&
			(!/\b(?:salad|drain(?:ed)?|separately)\b/i.test(context) ||
				/\b(?:soup|stew|dal|dhal|falafel|collapse|thicken)\b/i.test(context))
		)
			continue;
		const kind = `${pulse[1]}s`.replace(/^french /, "French ");
		const target = cooked
			? `Use ${measure}`
			: amount && unit === "cup"
				? `Aim for about ${cookingMeasure(amount * 2.5, "cup")}`
				: "Match the cooked yield, not the dry weight";
		const cans =
			cooked && amount && unit === "cup" ? Math.ceil(amount / 1.5) : 0;
		const estimate = cans
			? ` Allow about ${cans} × 15 oz ${cans === 1 ? "can" : "cans"}; check the drained yield.`
			: "";
		const step = cooked
			? "Add where the recipe calls for cooked legumes."
			: "Skip the separate soak or simmer, then continue with the remaining prep and seasoning.";
		const skip =
			!cooked && lentils && /^\d+(?:\.\d+)? cups? /i.test(raw)
				? lentilStarts.find((start) => r.steps.startsWith(start))
				: undefined;
		const canApply = cooked || skip;
		offer(
			`Canned ${kind}`,
			`${target} after draining and rinsing.${estimate} ${step}`,
			canApply
				? `Drain and rinse the ${kind} before measuring. Use the drained amount listed${skip ? " (approximate cooked yield)" : ""}.`
				: undefined,
			skip,
		);
		if (lentils)
			offer(
				`Microwavable ${kind}`,
				`${target} of plain cooked lentils. Follow the pouch directions. ${step}`,
				canApply
					? "Prepare plain lentils according to the pouch directions. Measure the cooked lentils before adding them."
					: undefined,
				skip,
			);
	}
	return [...ideas.values()];
}

/** Keep a small prep suggestion when no larger shortcut fits. */
export function prepTip(data: Pantry, r: Recipe) {
	const names = portions(r, r.servings).map((i) => normalize(i.name));
	for (const [pattern, alternative, tip] of swaps) {
		if (
			names.some((name) => pattern.test(name)) &&
			allowed(data, { ...r, ingredients: alternative })
		)
			return `Consider ${alternative}. ${tip}`;
	}
}

/** Rank eligible dishes against the rest of the proposed week, not the library's browsing state. */
export function options(
	data: Pantry,
	recipes: Recipe[],
	style: Style,
	place: Place,
	planned: Entry[],
	limit: number,
) {
	const seen = new Set(
		data.entries.filter((e) => e.date < today()).map((e) => e.recipe.id),
	);
	const eligible = recipes.filter(
		(r) =>
			allowed(data, r) &&
			r.mealTypes?.some((type) => type === place.slot) &&
			(!limit ||
				(r.prep !== null && r.cook !== null && r.prep + r.cook <= limit)),
	);
	return rank(eligible, planned)
		.filter((item) => !item.repeat)
		.map(({ r, shared }) => {
			const names = portions(r, r.servings).map((i) => normalize(i.name));
			const staples = names.filter((n) => staple.test(n)).length;
			const frozen = names.filter((n) => /^frozen /.test(n)).length;
			const minutes =
				r.prep !== null && r.cook !== null ? r.prep + r.cook : null;
			const rating = data.journal?.[r.id]?.rating || 3;
			const reasons: string[] = [];
			let score = (rating - 3) * 2 + Math.min(shared.length, 3);
			if (style.tips) {
				const ideas = shortcuts(data, r);
				if (ideas.length) {
					const priority =
						style.goals.includes("Quick meals") ||
						style.goals.includes("Pantry staples");
					score += priority ? 9 : 3;
				}
			}
			const goal = (key: Priority, points: number, reason: string) => {
				if (points > 0 && style.goals.includes(key)) {
					score += points;
					reasons.push(reason);
				}
			};
			goal(
				"Pantry staples",
				(24 * staples) / Math.max(1, names.length),
				`${staples} of ${names.length} ingredients look like pantry staples`,
			);
			goal("Frozen foods", Math.min(frozen * 3, 6), "Uses frozen ingredients");
			goal(
				"Extra portions",
				Math.min(12, 2 * (r.servings - (data.household ?? 3))),
				`Makes ${r.servings} servings`,
			);
			goal(
				"Quick meals",
				minutes === null ? 0 : Math.max(0, 12 - minutes / 4),
				`${minutes} min prep + cook`,
			);
			goal(
				"Few ingredients",
				Math.max(0, 14 - names.length),
				`${names.length} ingredients`,
			);
			goal(
				"Ingredient reuse",
				Math.min(12, shared.length * 3),
				`Also uses ${shared.slice(0, 2).join(" and ")}`,
			);
			goal("New recipes", seen.has(r.id) ? 0 : 8, "Not in your past plans");
			goal(
				"Simple equipment",
				r.special ? 0 : 5,
				"No specialty equipment flagged",
			);
			if (data.household) {
				score += Math.max(0, 4 - Math.abs(data.household - r.servings));
				if (data.household === r.servings) reasons.push("Fits your household");
			}
			if (data.favorites.includes(r.id)) {
				score += 3;
				reasons.push("A favorite");
			}
			if (rating > 3) reasons.push(`You rated it ${rating}/5`);
			if (!reasons.length && shared.length)
				reasons.push(`Also uses ${shared[0]}`);
			if (!reasons.length)
				reasons.push(`A different ${place.slot.toLowerCase()} for this week`);
			return {
				score,
				meal: {
					...place,
					recipe: r,
					servings: r.servings,
					locked: false,
					reasons,
				},
			};
		})
		.sort((a, b) => b.score - a.score)
		.map((item) => item.meal);
}

/** Project only ordinary planner fields, keeping beta metadata out of backups. */
export function entry(meal: PickMeal, id: string): Entry {
	const { recipe, date, slot, servings } = meal;
	const changes = meal.changes ?? [];
	const original = { id, recipe, date, slot, servings };
	if (!changes.length) return original;
	const ingredients = recipe.ingredients
		.split("\n")
		.map(
			(line) => changes.find((c) => c.raw === line.trim())?.ingredient ?? line,
		)
		.join("\n");
	let steps = recipe.steps;
	for (const { skip } of changes) {
		if (!skip) continue;
		steps = steps
			.slice(skip.length)
			.trimStart()
			.replace(/^strip /, "Strip ")
			.replace("Drain lentils and toss with", "Toss lentils with");
	}
	return {
		...original,
		recipe: {
			...recipe,
			ingredients,
			nutrition: "",
			steps: [
				...changes.map((c) => `${c.product}: ${c.direction}`),
				steps,
			].join("\n"),
		},
	};
}

/** Match all dishes in a dated meal, never flexible week entries. */
export function replacements(entries: Entry[], targets: Place[]) {
	return entries.filter(
		(e) =>
			!e.weekOnly &&
			targets.some((p) => p.date === e.date && p.slot === e.slot),
	);
}

/** Occupied meals are editable, but past dates and disabled slots are not. */
export function available(data: Pantry, { slot, date }: Place) {
	return date >= today() && enabledSlots(data.slots).some((s) => s === slot);
}
