import type { Recipe } from "./model";
import { publication } from "./recipes";

/** Relative static path; callers must restrict sharing to bundled recipes. */
export function recipeSharePath(recipe: Pick<Recipe, "id">) {
	return `share/${encodeURIComponent(recipe.id)}/`;
}

function escapeHTML(text: string) {
	return text.replace(/[&<>"']/g, (character) => {
		const entities: Record<string, string> = {
			"&": "&amp;",
			"<": "&lt;",
			">": "&gt;",
			'"': "&quot;",
			"'": "&#39;",
		};
		return entities[character];
	});
}

/**
 * Render crawler-readable metadata and a browser redirect without requiring a backend.
 * @param site - Canonical deployed app URL, including its base path and trailing slash.
 */
export function recipeSharePage(recipe: Recipe, site: URL) {
	const item = publication(recipe);
	const canonical = new URL(recipeSharePath(recipe), site).href;
	const destination = `${site.pathname}#recipe/${encodeURIComponent(recipe.id)}`;
	const title = `${recipe.name} | The Butler's Pantry`;
	const description = [
		recipe.prep === null ? "" : `${recipe.prep} min prep`,
		recipe.cook === null ? "" : `${recipe.cook} min cook`,
		`Serves ${recipe.servings}`,
		item ? `Adapted from ${item.publisher}.` : "",
		"Open the recipe and add it to your week.",
	]
		.filter(Boolean)
		.join(" · ");
	const image = item?.photo ?? new URL("icon-512.png", site).href;
	return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex">
<meta name="referrer" content="no-referrer">
<title>${escapeHTML(title)}</title>
<meta name="description" content="${escapeHTML(description)}">
<link rel="canonical" href="${escapeHTML(canonical)}">
<link rel="icon" href="${site.pathname}favicon-32.png" type="image/png">
<meta property="og:type" content="website">
<meta property="og:site_name" content="The Butler's Pantry">
<meta property="og:title" content="${escapeHTML(recipe.name)}">
<meta property="og:description" content="${escapeHTML(description)}">
<meta property="og:url" content="${escapeHTML(canonical)}">
<meta property="og:image" content="${escapeHTML(image)}">
<meta property="og:image:alt" content="${escapeHTML(item ? `${recipe.name} as prepared by ${item.publisher}` : "The Butler's Pantry cloche")}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#e3f6c5">
<style>
body{margin:0;padding:calc(3rem + env(safe-area-inset-top)) 1.5rem;background:#fcfdf8;color:#142c1c;font:18px/1.5 system-ui,sans-serif}
main{max-width:36rem;margin:auto}img{width:64px;height:64px}small{color:#526256}h1{font-family:Georgia,serif;line-height:1.15}a{color:#176334}
.open{display:inline-block;margin:1rem 0;padding:.8rem 1.2rem;background:#08783e;color:white;border-radius:12px;text-decoration:none}
</style>
</head>
<body><main>
<img src="${site.pathname}logo-header.png" alt="">
<p><small>THE BUTLER'S PANTRY</small></p>
<h1>${escapeHTML(recipe.name)}</h1>
<p>${escapeHTML(description)}</p>
<a class="open" href="${escapeHTML(destination)}">Open recipe in the app</a>
${item ? `<p><a href="${escapeHTML(item.source)}">Original recipe from ${escapeHTML(item.publisher)}</a></p>` : ""}
</main>
<script>location.replace(${JSON.stringify(destination).replace(/</g, "\\u003c")});</script>
</body></html>`;
}
