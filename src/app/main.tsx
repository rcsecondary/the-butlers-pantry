import {
	BookOpen,
	CalendarDays,
	Settings as Gear,
	ShoppingCart,
	Sparkles,
	Sun,
} from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { z } from "zod";
import { version } from "../../package.json";
import { type Pantry, type Save, schema } from "../domain/model";
import { Butler, ButlerSettings } from "../features/butler/Butler";
import { Library } from "../features/Library";
import releases from "../releases.json";
import { load, persist } from "../storage/profile";
import "./style.css";
import "./everyday.css";
import { useRegisterSW } from "virtual:pwa-register/react";
import { reconcile } from "../domain/groceries";
import { today, week } from "../domain/week";
import { Feedback, Toast } from "../features/Notifications";
import { CookingPage, Overview, Planner, Settings } from "../features/Planner";
import { Backup, Shopping } from "../features/Shopping";
import { TimerAudio } from "../features/TimerAudio";
import { Preferences, Today } from "../features/Today";
import { range, WeekNavigation } from "../features/WeekNavigation";

function Changelog() {
	return (
		<div className="panel">
			<a href="#settings">&larr; Back to settings</a>
			<h1>What’s new</h1>
			{releases.map((release) => (
				<section key={release.version}>
					<h2>Version {release.version}</h2>
					<ul>
						{release.highlights.map((note) => (
							<li key={note}>{note}</li>
						))}
					</ul>
				</section>
			))}
		</div>
	);
}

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
			<p>
				<a href="#changelog">What’s new · View changelog</a>
			</p>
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

function feedback(data: Pantry, patch: Partial<Pantry>) {
	if (patch.version) return "Backup restored";
	if (patch.slots || patch.start !== undefined) return "Planner settings saved";
	if (patch.entries) {
		if (patch.entries.length > data.entries.length) return "Added to plan";
		if (patch.entries.length < data.entries.length) return "Meal removed";
		return "Meal updated";
	}
	if (patch.extras && patch.extras.length < data.extras.length)
		return "Shopping item removed";
	if (patch.recipes)
		return patch.recipes.some(
			(r) =>
				r.archived && !data.recipes.find((item) => item.id === r.id)?.archived,
		)
			? "Recipe archived"
			: "Recipe saved";
	if (patch.journal) return "Recipe notes and rating saved";
	if (patch.startToday !== undefined) return "Preferences saved";
}

const tabs = [
	["today", "Today", Sun],
	["recipes", "Recipes", BookOpen],
	["week", "Planner", CalendarDays],
	["shop", "Shopping", ShoppingCart],
	["settings", "Settings", Gear],
] as const;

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
	const home = data.startToday === false ? "#recipes" : "#today";
	const [route, go] = useState(location.hash || home);
	const [notice, notify] = useState<{
		id: number;
		text: string;
		previous?: Pantry;
	}>();
	const [flash, showFlash] = useState<{ id: number; text: string }>();
	const sequence = useRef(0);
	const positions = useRef(new Map<string, number>());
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
	const scrollKey = detail ? `#week/${days[0]}` : route;
	useLayoutEffect(() => {
		window.scrollTo(0, positions.current.get(scrollKey) ?? 0);
		return () => {
			positions.current.set(scrollKey, window.scrollY);
		};
	}, [scrollKey]);
	useEffect(() => {
		const original = history.scrollRestoration;
		history.scrollRestoration = "manual";
		const change = () => {
			go(location.hash || home);
		};
		window.addEventListener("hashchange", change);
		return () => {
			window.removeEventListener("hashchange", change);
			history.scrollRestoration = original;
		};
	}, [home]);
	async function update(patch: Partial<Pantry>, undo = false) {
		if (busy) return;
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
		const next = patch.version ? schema.parse(patch) : { ...data, ...patch };
		if (patch.entries && !undo) next.checks = reconcile(next);
		notify(undefined);
		set(next);
		wait(true);
		try {
			const result = await persist(saved, next);
			commit(result);
			set(result);
			fail("");
			const text = undo ? "Change undone" : feedback(data, patch);
			if (text)
				notify({
					id: ++sequence.current,
					text,
					previous:
						!undo &&
						!error &&
						!patch.version &&
						!patch.slots &&
						(patch.entries || patch.recipes || patch.extras)
							? data
							: undefined,
				});
		} catch (e) {
			fail(
				`Not saved. Check storage space or export a backup. ${e instanceof Error ? e.message : "Storage unavailable"}`,
			);
		} finally {
			wait(false);
		}
	}
	const save: Save = (patch) => void update(patch);
	return (
		<>
			<header>
				<a className="brand" href={home}>
					<img
						src={`${import.meta.env.BASE_URL}logo-header.png`}
						alt=""
						width={256}
						height={256}
					/>
					<span>The Butler's Pantry</span>
				</a>
				<nav>
					{tabs.map(([key, label, Icon]) => (
						<a
							key={key}
							aria-current={
								(detail || cooking || route === "#butler"
									? "#week"
									: route || "#recipes") === `#${key}` ||
								(key === "recipes" && route.startsWith("#recipe/")) ||
								(key === "settings" && route === "#changelog")
									? "page"
									: undefined
							}
							href={`#${key}`}
						>
							<Icon size={20} aria-hidden="true" />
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
			<div className="toast-stack">
				{flash && (
					<Toast
						key={flash.id}
						text={flash.text}
						dismiss={() => showFlash(undefined)}
					/>
				)}
				{notice && (
					<Toast
						key={notice.id}
						text={notice.text}
						dismiss={() => notify(undefined)}
						undo={
							notice.previous
								? () => {
										if (notice.previous) void update(notice.previous, true);
									}
								: undefined
						}
					/>
				)}
			</div>
			<Feedback.Provider
				value={(text) => showFlash({ text, id: ++sequence.current })}
			>
				<main inert={busy}>
					<TimerAudio data={data}>
						{route !== "#settings" &&
							route !== "#butler" &&
							route !== "#changelog" &&
							route !== "#today" &&
							!cooking &&
							route !== "#week" && (
								<WeekNavigation
									date={date}
									start={data.start}
									label={!detail ? range(days) : undefined}
									change={navigateWeek}
								/>
							)}
						{route === "#butler" ? (
							<Butler data={data} save={save} />
						) : route === "#today" ? (
							<Today data={data} pick={pick} />
						) : route === "#shop" ? (
							<Shopping data={data} save={save} days={days} />
						) : route === "#changelog" ? (
							<Changelog />
						) : route === "#settings" ? (
							<>
								<Settings data={data} save={save} date={date} />
								<Preferences
									key={JSON.stringify([
										data.household,
										data.noPork,
										data.exclusions,
										data.startToday,
										data.timerSound,
										data.timerMuted,
										data.timerVolume,
									])}
									data={data}
									save={save}
								/>
								<ButlerSettings />
								<Backup data={data} save={save} />
								<About offline={offline} upgrade={upgrade} />
							</>
						) : route === "#week" ? (
							<Overview data={data} date={date} pick={pick}>
								<a className="butler-launch" href="#butler">
									<Sparkles size={18} aria-hidden="true" />
									<span>Plan with The Butler</span>
									<small>Beta</small>
								</a>
							</Overview>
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
							<Library
								data={data}
								save={save}
								days={days}
								recipeId={
									route.startsWith("#recipe/") ? route.slice(8) : undefined
								}
							/>
						)}
					</TimerAudio>
				</main>
			</Feedback.Provider>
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
