import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:4186/the-butlers-pantry/";
export default defineConfig({
	testDir: "e2e",
	use: { baseURL },
	webServer: {
		command: "npm run preview -- --port 4186 --host 127.0.0.1 --strictPort",
		url: baseURL,
	},
});
