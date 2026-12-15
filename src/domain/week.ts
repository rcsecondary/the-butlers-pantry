import type { Entry, Recipe } from "./model";
import { portions } from "./recipes";

/** Use local calendar components once, then do date-only arithmetic. */
export function today() {
	const d = new Date();
	return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
		.toISOString()
		.slice(0, 10);
}
/** Shift a date without daylight saving offsets. */
export function shift(date: string, n: number) {
	return new Date(Date.parse(date) + 86400000 * n).toISOString().slice(0, 10);
}
/** Return seven inclusive dates for the configured week. */
export function week(date: string, start: number) {
	const offset = (new Date(date).getUTCDay() - start + 7) % 7;
	return Array.from({ length: 7 }, (_, i) => shift(date, i - offset));
}
/** Prefer unplanned recipes with more shared ingredients, breaking ties by name. */
export function rank(recipes: Recipe[], entries: Entry[]) {
	const names = (r: Recipe) =>
		portions(r, r.servings)
			.map((x) => x.name)
			.filter((x) => !["salt", "water", "olive oil", "pepper"].includes(x));
	const used = new Set(entries.flatMap((e) => names(e.recipe)));
	return recipes
		.map((r) => ({
			r,
			shared: [...new Set(names(r).filter((x) => used.has(x)))],
			repeat: entries.some((e) => e.recipe.id === r.id),
		}))
		.sort(
			(a, b) =>
				Number(a.repeat) - Number(b.repeat) ||
				b.shared.length - a.shared.length ||
				a.r.name.localeCompare(b.r.name),
		);
}
