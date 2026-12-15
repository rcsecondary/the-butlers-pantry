import { z } from "zod";
import { type Entry, mealTypes, type Recipe } from "./model";
import { blank } from "./recipes";
import { shift } from "./week";

function lines(value: unknown): string {
	if (Array.isArray(value)) return value.map(lines).filter(Boolean).join("\n");
	if (typeof value === "string" || typeof value === "number")
		return String(value);
	if (value && typeof value === "object") {
		if ("itemListElement" in value) return lines(value.itemListElement);
		if ("text" in value) return lines(value.text);
		if ("name" in value) return lines(value.name);
	}
	return "";
}
function minutes(value: unknown) {
	const m = lines(value).match(/^PT(?:(\d+)H)?(?:(\d+)M)?$/);
	return m ? Number(m[1] || 0) * 60 + Number(m[2] || 0) : null;
}
/** Extract editable text only, never render or execute publisher content. */
export function candidates(value: unknown, source: string): Recipe[] {
	if (Array.isArray(value)) return value.flatMap((x) => candidates(x, source));
	const parsed = z.record(z.string(), z.unknown()).safeParse(value);
	if (!parsed.success) return [];
	const r = parsed.data;
	if (r["@graph"]) return candidates(r["@graph"], source);
	if (!lines(r["@type"]).split("\n").includes("Recipe")) return [];
	const nutrition = z.record(z.string(), z.string()).safeParse(r.nutrition);
	return [
		{
			...blank,
			mealTypes: mealTypes.filter((type) =>
				lines(r.recipeCategory)
					.toLowerCase()
					.replace(/\bside\b/g, "sides")
					.split(/\W+/)
					.includes(type.toLowerCase()),
			),
			source,
			name: lines(r.name),
			ingredients: lines(r.recipeIngredient),
			steps: lines(r.recipeInstructions),
			servings: Number.parseInt(lines(r.recipeYield), 10) || 1,
			prep: minutes(r.prepTime),
			cook: minutes(r.cookTime),
			method: lines(r.cookingMethod),
			tools: lines(r.tool),
			nutrition: nutrition.success
				? Object.entries(nutrition.data)
						.filter(([key]) => !key.startsWith("@"))
						.map(([k, v]) => `${k}: ${v}`)
						.join(", ")
				: "",
		},
	];
}
/** Read only browser-permitted pages, enforcing a limit even without Content-Length. */
export async function importPage(source: string) {
	const url = new URL(source);
	if (url.protocol !== "https:" || url.username || url.password)
		throw Error("Use a public HTTPS link");
	const response = await fetch(url, {
		credentials: "omit",
		referrerPolicy: "no-referrer",
		signal: AbortSignal.timeout(10000),
	});
	if (!response.ok || !response.body) throw Error("Page unavailable");
	const reader = response.body.getReader();
	const decoder = new TextDecoder();
	let html = "",
		size = 0;
	while (true) {
		const part = await reader.read();
		if (part.done) break;
		size += part.value.length;
		if (size > 2000000) {
			await reader.cancel();
			throw Error("Page too large");
		}
		html += decoder.decode(part.value, { stream: true });
	}
	const results: Recipe[] = [];
	for (const match of html.matchAll(
		/<script\b[^>]*\btype=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script\s*>/gi,
	)) {
		try {
			results.push(...candidates(JSON.parse(match[1]), source));
		} catch (e) {
			if (!(e instanceof SyntaxError)) throw e;
		}
	}
	if (!results.length) throw Error("No readable recipe");
	return results;
}
function escapeText(s: string) {
	return s.replace(/[\\;,]/g, "\\$&").replace(/\r\n?|\n/g, "\\n");
}
function fold(line: string) {
	const encoder = new TextEncoder();
	let size = 0,
		out = "";
	for (const c of line) {
		const length = encoder.encode(c).length;
		if (size + length > 75) {
			out += "\r\n ";
			size = 1;
		}
		out += c;
		size += length;
	}
	return out;
}
/** Export all-day calendar events with exclusive end dates. */
export function calendar(entries: Entry[]) {
	const stamp = new Date()
		.toISOString()
		.replace(/[-:]/g, "")
		.replace(/\.\d+Z/, "Z");
	return [
		"BEGIN:VCALENDAR",
		"VERSION:2.0",
		"PRODID:-//Butlers Pantry//Meals//EN",
		...entries.flatMap((e) => [
			"BEGIN:VEVENT",
			`UID:${escapeText(e.id)}@butlers-pantry`,
			`DTSTAMP:${stamp}`,
			`DTSTART;VALUE=DATE:${e.date.replaceAll("-", "")}`,
			`DTEND;VALUE=DATE:${shift(e.date, 1).replaceAll("-", "")}`,
			`SUMMARY:${escapeText(`${e.slot}: ${e.recipe.name}`)}`,
			"END:VEVENT",
		]),
		"END:VCALENDAR",
		"",
	]
		.map(fold)
		.join("\r\n");
}
