import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
export default defineConfig({
	base: "/the-butlers-pantry/",
	esbuild: { jsx: "automatic" },
	plugins: [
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
				globPatterns: ["**/*.{html,css,js,svg,png,ico,webmanifest,woff2,webp}"],
			},
		}),
	],
});
