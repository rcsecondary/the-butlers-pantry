import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { version } from "./package.json";
import { starters } from "./src/domain/recipes";
import { recipeSharePage, recipeSharePath } from "./src/domain/sharing";
import releases from "./src/releases.json";

const site = new URL("https://rcsecondary.github.io/the-butlers-pantry/");
export default defineConfig({
	base: "/the-butlers-pantry/",
	esbuild: { jsx: "automatic" },
	plugins: [
		{
			name: "check-release-notes",
			apply: "build",
			buildStart() {
				if (releases[0]?.version !== version)
					this.error(
						`Add release notes for ${version} first in src/releases.json.`,
					);
				const seen = new Set<string>();
				for (const release of releases) {
					if (
						seen.has(release.version) ||
						!release.highlights.length ||
						release.highlights.some((note) => !note.trim())
					)
						this.error(
							`Expected one nonempty summary for ${release.version} in src/releases.json.`,
						);
					seen.add(release.version);
				}
			},
		},
		{
			name: "recipe-share-pages",
			generateBundle() {
				for (const recipe of starters)
					this.emitFile({
						type: "asset",
						fileName: `${recipeSharePath(recipe)}index.html`,
						source: recipeSharePage(recipe, site),
					});
			},
			transformIndexHtml: {
				order: "post",
				handler(html, context) {
					const path = new URL(context.originalUrl ?? context.path, site)
						.pathname;
					const recipe = starters.find((item) =>
						path.endsWith(`/${recipeSharePath(item)}`),
					);
					return recipe ? recipeSharePage(recipe, site) : html;
				},
			},
		},
		VitePWA({
			registerType: "prompt",
			manifest: {
				name: "The Butler's Pantry",
				short_name: "Pantry",
				theme_color: "#e3f6c5",
				background_color: "#fcfdf8",
				display: "standalone",
				icons: [
					{ src: "icon-192.png", type: "image/png", sizes: "192x192" },
					{
						src: "icon-512.png",
						type: "image/png",
						sizes: "512x512",
						purpose: "any maskable",
					},
				],
			},
			workbox: {
				cleanupOutdatedCaches: true,
				globIgnores: ["share/**"],
				navigateFallbackDenylist: [/\/share\//],
				globPatterns: ["**/*.{html,css,js,svg,png,ico,webmanifest,woff2,webp}"],
			},
		}),
	],
});
