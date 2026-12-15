import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { z } from "zod";
import { version } from "../../package.json";
import type { Pantry, Save } from "../domain/model";
import { Library } from "../features/Library";
import { load, persist } from "../storage/profile";
import "./style.css";
import { useRegisterSW } from "virtual:pwa-register/react";
import { reconcile } from "../domain/groceries";
import { shift, today, week } from "../domain/week";
import {
	CookingPage,
	Overview,
	Planner,
	range,
	Settings,
} from "../features/Planner";
import { Backup, Shopping } from "../features/Shopping";

function About({ offline, upgrade }: { offline: string; upgrade: boolean }) {
	const [checking, setChecking] = useState(false);
	const [message, report] = useState("");
	async function checkUpdates() {
		setChecking(true);
		try {
			const registration = await navigator.serviceWorker?.getRegistration();
			if (!registration) {
				report("Update checks are unavailable in this browser session.");
				return;
			}
			await registration.update();
			report(
				registration.installing || registration.waiting
					? "An update was found."
					: "No newer version found.",
			);
		} catch {
			report(
				"Could not check for updates. Check your connection and try again.",
			);
		} finally {
			setChecking(false);
		}
	}
	return (
		<section className="panel about" aria-labelledby="about-title">
			<h2 id="about-title">About The Butler's Pantry</h2>
			<p>
				<strong>Personal use only.</strong> I built The Butler's Pantry for my
				own meal planning, not for public or commercial use.
			</p>
			<p>
				I claim no ownership of third-party recipes or photographs. All rights
				remain with their respective owners. Listing a recipe or photo does not
				imply endorsement by its author, photographer or publisher.
			</p>
			<dl>
				<div>
					<dt>Version</dt>
					<dd>{version}</dd>
				</div>
				<div>
					<dt>Storage</dt>
					<dd>This browser only</dd>
				</div>
				<div>
					<dt>Offline access</dt>
					<dd>{offline}</dd>
				</div>
			</dl>
			{!upgrade && (
				<button
					type="button"
					className="light"
					onClick={checkUpdates}
					disabled={checking}
				>
					{checking ? "Checking..." : "Check for updates"}
				</button>
			)}
			<p aria-live="polite">
				{upgrade
					? "An update is ready. Select Update and reload at the top of the page."
					: message}
			</p>
			<details>
				<summary>What's new</summary>
				<p>
					Choose your first day of the week and meal slots in Settings. Open
					View week in the planner to add recipes directly to a slot.
				</p>
			</details>
			<details>
				<summary>Privacy and data</summary>
				<p>
					Your recipes, plans and shopping lists stay in this browser. Export a
					backup before clearing site data or switching devices. Importing a URL
					or loading a publisher's photo contacts that website and requires an
					internet connection.
				</p>
			</details>
			<details>
				<summary>Recipe sources and credits</summary>
				<p>
					The recipe book includes adaptations from Good Food, Bon Appétit,
					RecipeTin Eats and Love &amp; Lemons. Each published recipe links to
					its original source.
				</p>
			</details>
		</section>
	);
}

function App({ profile }: { profile: Pantry }) {
	const [data, set] = useState(profile);
	const [saved, commit] = useState(profile);
	const [error, fail] = useState("");
	const [busy, wait] = useState(false);
	const [offlineError, offlineFail] = useState(false);
	const {
		offlineReady: [ready],
		needRefresh: [upgrade],
		updateServiceWorker,
	} = useRegisterSW({ onRegisterError: () => offlineFail(true) });
	const unavailable = offlineError || !("serviceWorker" in navigator);
	const offline = unavailable
		? "Offline cache unavailable"
		: ready || navigator.serviceWorker?.controller
			? "Ready offline"
			: import.meta.env.DEV
				? "Preview build only"
				: "Preparing offline access";
	const [route, go] = useState(location.hash);
	const [selected, pick] = useState(today);
	const cooking = route.startsWith("#cook/");
	const meal = cooking
		? data.entries.find((e) => encodeURIComponent(e.id) === route.slice(6))
		: undefined;
	const detail = route.startsWith("#week/");
	const jumpToDay = detail && route.endsWith("/day");
	const target = detail
		? z.iso.date().safeParse(route.slice(6, jumpToDay ? -4 : undefined)).data
		: meal?.date;
	const date = target ?? selected;
	useEffect(() => {
		if (target) pick(target);
		if (jumpToDay && target) {
			const heading = document.getElementById(`day-${target}`);
			heading?.focus({ preventScroll: true });
			heading?.scrollIntoView({ block: "start" });
		}
	}, [target, jumpToDay]);
	function navigateWeek(next: string) {
		if (detail) location.hash = `week/${next}`;
		else pick(next);
	}
	const days = week(date, data.start);
	useEffect(() => {
		const change = () => {
			go(location.hash);
			window.scrollTo(0, 0);
		};
		window.addEventListener("hashchange", change);
		return () => window.removeEventListener("hashchange", change);
	}, []);
	const save: Save = async (patch) => {
		// A full backup restore replaces the profile. Ordinary changes must preserve history.
		if (patch.entries && patch.version === undefined) {
			const start = week(today(), data.start)[0];
			const history = data.entries.filter((e) => e.date < start);
			const nextHistory = patch.entries.filter((e) => e.date < start);
			if (
				history.length !== nextHistory.length ||
				history.some((entry, i) => entry !== nextHistory[i])
			) {
				alert("Past weeks are read-only. Choose this week or a future week.");
				return;
			}
		}
		const next = { ...data, ...patch };
		if (patch.entries) next.checks = reconcile(next);
		set(next);
		wait(true);
		try {
			const result = await persist(saved, next);
			commit(result);
			set(result);
			fail("");
		} catch (e) {
			fail(
				`Not saved. Check storage space or export a backup. ${e instanceof Error ? e.message : "Storage unavailable"}`,
			);
		} finally {
			wait(false);
		}
	};
	return (
		<>
			<header>
				<a className="brand" href="#recipes">
					<img
						src={`${import.meta.env.BASE_URL}logo-header.png`}
						alt=""
						width={256}
						height={256}
					/>
					<span>The Butler's Pantry</span>
				</a>
				<nav>
					{Object.entries({
						recipes: "Recipes",
						week: "Planner",
						shop: "Shopping",
						settings: "Settings",
					}).map(([key, label]) => (
						<a
							key={key}
							aria-current={
								(detail || cooking ? "#week" : route || "#recipes") ===
								`#${key}`
									? "page"
									: undefined
							}
							href={`#${key}`}
						>
							{label}
						</a>
					))}
				</nav>
			</header>
			<div
				role="status"
				className={
					unavailable || upgrade || error ? "app-notice" : "quiet-status"
				}
			>
				{!error &&
					!upgrade &&
					!unavailable &&
					(busy ? "Saving..." : `Local only / ${offline}`)}
				{unavailable && offline}{" "}
				{upgrade && (
					<button
						type="button"
						disabled={busy || !!error}
						onClick={() => updateServiceWorker(true)}
					>
						Update and reload
					</button>
				)}{" "}
				{error && (
					<>
						{error}
						<button type="button" onClick={() => save({})}>
							Retry
						</button>
					</>
				)}
			</div>
			<main inert={busy}>
				{route !== "#settings" && !cooking && route !== "#week" && (
					<div className="week-switch">
						<button
							type="button"
							className="light"
							onClick={() => navigateWeek(shift(date, -7))}
						>
							<ChevronLeft aria-hidden="true" />
							<span>Previous week</span>
						</button>
						<div className="week-selection">
							{!detail && <strong aria-live="polite">{range(days)}</strong>}
							{days.includes(today()) ? (
								<span className="tag">This week</span>
							) : (
								<button
									type="button"
									className="week-return"
									onClick={() => navigateWeek(today())}
								>
									<CornerUpLeft aria-hidden="true" />
									<span>This week</span>
								</button>
							)}
						</div>
						<button
							type="button"
							className="light"
							onClick={() => navigateWeek(shift(date, 7))}
						>
							<span>Next week</span>
							<ChevronRight aria-hidden="true" />
						</button>
					</div>
				)}
				{route === "#shop" ? (
					<Shopping data={data} save={save} days={days} />
				) : route === "#settings" ? (
					<>
						<Settings data={data} save={save} date={date} />
						<Backup data={data} save={save} />
						<About offline={offline} upgrade={upgrade} />
					</>
				) : route === "#week" ? (
					<Overview data={data} date={date} pick={pick} />
				) : cooking ? (
					<CookingPage meal={meal} entries={data.entries} />
				) : detail ? (
					target ? (
						<Planner
							key={days[0]}
							data={data}
							save={save}
							days={days}
							pick={navigateWeek}
						/>
					) : (
						<p>
							Invalid week. <a href="#week">Return to planner</a>
						</p>
					)
				) : (
					<Library data={data} save={save} days={days} />
				)}
			</main>
		</>
	);
}
const root = document.getElementById("root");
if (!root) throw Error("Missing app root");
const app = createRoot(root);
load()
	.then((profile) => app.render(<App profile={profile} />))
	.catch(() =>
		app.render(
			<p role="alert">
				Cannot read local data. Check browser storage permissions and reload. No
				data was replaced.
			</p>,
		),
	);

import "@fontsource-variable/dm-sans";
import "@fontsource-variable/fraunces";
import { ChevronLeft, ChevronRight, CornerUpLeft } from "lucide-react";
