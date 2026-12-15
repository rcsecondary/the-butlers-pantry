import { z } from "zod";

const text = z.string().trim().min(1);
const servings = z.number().int().positive().max(999);
const minutes = z.number().int().nonnegative().nullable();
export const mealSlots = ["Breakfast", "Lunch", "Dinner"] as const;
export const mealTypes = [...mealSlots, "Sides"] as const;
/** Sides can accompany any enabled planner slot. */
export type MealType = (typeof mealTypes)[number];
/** Exclude legacy custom labels from new assignments without losing saved meals. */
export function enabledSlots(slots: string[]) {
	return mealSlots.filter((type) =>
		slots.some((slot) => slot.toLowerCase() === type.toLowerCase()),
	);
}
export const recipeSchema = z.object({
	quick: z.boolean().optional(),
	mealTypes: z.array(z.enum(mealTypes)).optional(),
	id: text,
	name: text,
	ingredients: text,
	steps: text,
	servings,
	prep: minutes,
	cook: minutes,
	method: z.string(),
	tools: z.string(),
	special: z.boolean(),
	nutrition: z.string(),
	source: z.string(),
	archived: z.boolean(),
});
/** Immutable recipe values are copied into scheduled entries. */
export type Recipe = z.infer<typeof recipeSchema>;
const entry = z.object({
	id: text,
	date: z.iso.date(),
	// Undated meals use a midweek anchor for shopping. Older entries are dated.
	weekOnly: z.boolean().optional(),
	slot: text,
	servings,
	recipe: recipeSchema,
});
/** One occurrence, independent of subsequent library edits. */
export type Entry = z.infer<typeof entry>;
const unique = (items: { id: string }[]) =>
	new Set(items.map((i) => i.id)).size === items.length;
export const schema = z.object({
	version: z.literal(1),
	recipes: z.array(recipeSchema).refine(unique),
	favorites: z.array(text),
	entries: z.array(entry).refine(unique),
	start: z.number().int().min(0).max(6),
	slots: z.array(text).min(1),
	extras: z
		.array(
			z.object({ id: text, date: z.iso.date(), name: text, done: z.boolean() }),
		)
		.refine(unique),
	checks: z.record(z.string(), z.number().nonnegative()),
	packs: z.record(z.string(), z.number().positive()),
});
/** Complete versioned profile, including week-specific shopping progress. */
export type Pantry = z.infer<typeof schema>;
/** Partial profile updates are committed together. */
export type Save = (patch: Partial<Pantry>) => void;
export const initial: Pantry = {
	version: 1,
	recipes: [],
	entries: [],
	favorites: [],
	extras: [],
	checks: {},
	packs: {},
	slots: [...mealSlots],
	start: 0,
};
