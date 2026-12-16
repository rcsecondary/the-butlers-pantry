import { useState } from "react";
import { filters } from "../domain/discovery";
import type { Pantry, Recipe } from "../domain/model";
import { publication } from "../domain/recipes";
import { rank } from "../domain/week";

export const sortOptions = [
	"Recommended",
	"Name A–Z",
	"Total time",
	"Cook time",
	"Most servings",
	"Publisher rating",
	"My rating",
	"Favorites first",
	"Recently added",
] as const;
type Sort = (typeof sortOptions)[number];

// Keep transient browsing choices in this tab, outside the backed-up profile.
let view:
	| { f: typeof filters; sort: Sort; defaults: typeof filters }
	| undefined;

/** Keep recommendation inputs stable until the user changes the view. */
export function useLibraryView(data: Pantry, weekStart: string) {
	const defaults = {
		...filters,
		noPork: data.noPork ?? false,
		exclude: data.exclusions ?? "",
	};
	const [state, setState] = useState(() => {
		const previous = view;
		const f = { ...(previous?.f ?? defaults) };
		if (previous?.defaults.noPork !== defaults.noPork)
			f.noPork = defaults.noPork;
		if (previous?.defaults.exclude !== defaults.exclude)
			f.exclude = defaults.exclude;
		return {
			f,
			sort: previous?.sort ?? sortOptions[0],
			weekStart,
			snapshot: data,
		};
	});
	if (state.weekStart !== weekStart)
		setState({ ...state, weekStart, snapshot: data });
	function update(f: typeof filters, sort: Sort) {
		view = { f, sort, defaults };
		setState({ f, sort, weekStart, snapshot: data });
	}
	return {
		...state,
		filter: (f: typeof filters) => update(f, state.sort),
		sortBy: (sort: Sort) => update(state.f, sort),
	};
}

/** Apply the chosen order while always showing the live plan's badges. */
export function orderedRecipes(
	shown: Recipe[],
	data: Pantry,
	days: string[],
	sort: Sort,
	snapshot: Pantry,
) {
	const ranked = rank(
		shown,
		data.entries.filter((entry) => days.includes(entry.date)),
	);
	if (sort === "Recommended") {
		const live = new Map(ranked.map((item) => [item.r.id, item]));
		const baseline =
			snapshot.entries === data.entries
				? ranked
				: rank(
						shown,
						snapshot.entries.filter((entry) => days.includes(entry.date)),
					);
		const distance = (r: Recipe) =>
			Math.abs(r.servings - (snapshot.household ?? r.servings));
		const favorites = new Set(snapshot.favorites);
		const rating = (r: Recipe) => snapshot.journal?.[r.id]?.rating || 3;
		return baseline
			.sort(
				(a, b) =>
					Number(a.repeat) - Number(b.repeat) ||
					distance(a.r) - distance(b.r) ||
					b.shared.length - a.shared.length ||
					rating(b.r) - rating(a.r) ||
					Number(favorites.has(b.r.id)) - Number(favorites.has(a.r.id)) ||
					a.r.name.localeCompare(b.r.name),
			)
			.map((item) => live.get(item.r.id) ?? item);
	}
	const positions = new Map(shown.map((recipe, i) => [recipe.id, i]));
	function score(r: Recipe) {
		switch (sort) {
			case "Total time":
				return r.prep === null || r.cook === null ? Infinity : r.prep + r.cook;
			case "Cook time":
				return r.cook ?? Infinity;
			case "Publisher rating":
				return -(publication(r)?.rating ?? 0);
			case "My rating":
				return -(data.journal?.[r.id]?.rating ?? 0);
			case "Most servings":
				return -r.servings;
			case "Favorites first":
				return -Number(data.favorites.includes(r.id));
			case "Recently added":
				return positions.get(r.id) ?? Infinity;
			default:
				return 0;
		}
	}
	return ranked.sort(
		({ r: a }, { r: b }) => score(a) - score(b) || a.name.localeCompare(b.name),
	);
}
