import { calendar } from "../domain/exchange";
import {
	type Entry,
	enabledSlots,
	mealSlots,
	type Pantry,
	type Save,
} from "../domain/model";
import { publication, starters } from "../domain/recipes";
import { shift, today, week } from "../domain/week";
import { Instructions } from "./Library";
import { RecipePhoto, RecipeSource } from "./RecipeSource";
import { download } from "./Shopping";

/** Schedule or reschedule a snapshot without changing its source. */
function Schedule({
	entry,
	data,
	save,
	after,
}: {
	entry: Entry;
	data: Pantry;
	save: Save;
	after: (date: string) => void;
}) {
	const anchor = week(entry.date, data.start)[3];
	const slots = enabledSlots(data.slots);
	return (
		<form
			onSubmit={(event) => {
				event.preventDefault();
				const fields = new FormData(event.currentTarget);
				const slot = slots.find((type) => type === fields.get("slot"));
				if (!slot) return alert("Choose an enabled meal slot.");
				const next = {
					...entry,
					date: String(fields.get("date") || anchor),
					weekOnly: !fields.get("date"),
					slot,
					servings: Number(fields.get("servings")),
				};
				save({
					entries: [...data.entries.filter((x) => x.id !== entry.id), next],
				});
				if (next.date !== entry.date) after(next.date);
			}}
		>
			<div className="meal-fields">
				<label>
					Date (optional)
					<input
						type="date"
						name="date"
						min={week(today(), data.start)[0]}
						defaultValue={entry.weekOnly ? "" : entry.date}
					/>
				</label>
				<label>
					Meal
					<select
						name="slot"
						required
						defaultValue={slots.find((s) => s === entry.slot) ?? ""}
						onChange={(event) => event.currentTarget.form?.requestSubmit()}
					>
						<option disabled value="">
							Choose meal
						</option>
						{slots.map((s) => (
							<option key={s}>{s}</option>
						))}
					</select>
				</label>
				<label>
					Planned servings
					<input
						type="number"
						required
						min={1}
						max={999}
						name="servings"
						defaultValue={entry.servings}
					/>
				</label>
			</div>
			<div className="schedule-actions">
				<button type="submit">Save changes</button>
				{!entry.weekOnly && slots.some((s) => s === entry.slot) && (
					<button
						type="button"
						className="light"
						onClick={() =>
							save({
								entries: data.entries.map((e) =>
									e.id === entry.id
										? { ...e, date: anchor, weekOnly: true }
										: e,
								),
							})
						}
					>
						Unassign day
					</button>
				)}
				<button
					type="button"
					className="light"
					disabled={!slots.some((s) => s === entry.slot)}
					onClick={() =>
						save({
							entries: [
								...data.entries,
								{
									...entry,
									id: crypto.randomUUID(),
									date: entry.weekOnly ? anchor : shift(entry.date, 1),
								},
							],
						})
					}
				>
					{entry.weekOnly ? "Repeat this week" : "Repeat tomorrow"}
				</button>
				<button
					type="button"
					className="link"
					onClick={() =>
						save({ entries: data.entries.filter((e) => e.id !== entry.id) })
					}
				>
					Remove
				</button>
			</div>
		</form>
	);
}
const rangeFormat = new Intl.DateTimeFormat(undefined, {
	weekday: "short",
	month: "short",
	day: "numeric",
	year: "numeric",
	timeZone: "UTC",
});
/** Format both weekdays and share the year unless the week spans New Year. */
export function range(days: string[]) {
	return rangeFormat.formatRange(new Date(days[0]), new Date(days[6]));
}
/** Keep undated meals after scheduled ones, ignoring their shopping anchor. */
function cookingOrder(a: Entry, b: Entry) {
	if (a.weekOnly || b.weekOnly)
		return Number(!!a.weekOnly) - Number(!!b.weekOnly);
	return a.date.localeCompare(b.date) || slotOrder(a.slot) - slotOrder(b.slot);
}

function slotOrder(slot: string) {
	const order: readonly string[] = mealSlots;
	const index = order.indexOf(slot);
	return index < 0 ? mealSlots.length : index;
}

const shortDay = new Intl.DateTimeFormat(undefined, {
	weekday: "short",
	timeZone: "UTC",
});

function WeekCalendar({
	days,
	meals,
	slots,
}: {
	days: string[];
	meals: Entry[];
	slots: string[];
}) {
	const scheduled = meals.filter((e) => !e.weekOnly);
	const calendar = days.map((day) => {
		const dishes = scheduled.filter((e) => e.date === day);
		return {
			day,
			counts: slots.map((slot) => ({
				slot,
				count: dishes.filter((e) => e.slot === slot).length,
			})),
		};
	});
	const filled = calendar.reduce(
		(sum, d) => sum + d.counts.filter((c) => c.count).length,
		0,
	);
	const flexible = meals.length - scheduled.length;
	const photos = [
		...new Set(meals.map((e) => publication(e.recipe)?.photo).filter(Boolean)),
	].slice(0, 3);
	const now = today();
	return (
		<>
			<div className="week-calendar">
				{calendar.map(({ day, counts }) => {
					const date = new Date(day);
					const label = counts
						.map(({ slot, count }) => `${slot}: ${count || "open"}`)
						.join(", ");
					return (
						<a
							key={day}
							className="calendar-day"
							href={`#week/${day}/day`}
							aria-current={day === now ? "date" : undefined}
							aria-label={`${dayFormat.format(date)}, ${label}`}
						>
							<span>{shortDay.format(date)}</span>
							<strong>{date.getUTCDate()}</strong>
							{counts.map(({ slot, count }) => (
								<span
									key={slot}
									className="slot-count"
									data-slot={slot}
									data-filled={count > 0}
									aria-hidden="true"
								>
									{count || "–"}
								</span>
							))}
						</a>
					);
				})}
			</div>
			<div className="week-summary">
				{photos.length > 0 && (
					<span className="week-photos">
						{photos.map((photo) => (
							<img
								key={photo}
								src={photo}
								alt=""
								referrerPolicy="no-referrer"
								loading="lazy"
								onError={(e) => {
									e.currentTarget.hidden = true;
								}}
							/>
						))}
					</span>
				)}
				<small>
					{slots.length > 0 &&
						`${filled} of ${slots.length * days.length} slots filled`}
					{flexible > 0 && ` · ${flexible} unassigned`}
				</small>
			</div>
		</>
	);
}

/** Show four consecutive weeks using the configured start day. */
export function Overview({
	data,
	date,
	pick,
}: {
	data: Pantry;
	date: string;
	pick: (date: string) => void;
}) {
	const current = week(today(), data.start)[0];
	const first = week(date, data.start)[0];
	const slots =
		first < current
			? enabledSlots([
					...data.slots,
					...data.entries
						.filter(
							(e) =>
								!e.weekOnly && e.date >= first && e.date < shift(first, 28),
						)
						.map((e) => e.slot),
				])
			: enabledSlots(data.slots);
	return (
		<>
			<div className="row">
				<h1>Meal planner</h1>
				{first !== current && (
					<button type="button" className="link" onClick={() => pick(today())}>
						Back to this week
					</button>
				)}
			</div>
			<section className="planner-browse" aria-label="Browse planned weeks">
				<p className="planner-range" aria-live="polite" aria-atomic="true">
					{rangeFormat.formatRange(new Date(first), new Date(shift(first, 27)))}
				</p>
				<div className="row">
					<button
						type="button"
						className="light"
						onClick={() => pick(shift(first, -28))}
						title={`Show ${rangeFormat.formatRange(
							new Date(shift(first, -28)),
							new Date(shift(first, -1)),
						)}`}
					>
						Earlier weeks
					</button>
					<button
						type="button"
						className="light"
						onClick={() => pick(shift(first, 28))}
						title={`Show ${rangeFormat.formatRange(
							new Date(shift(first, 28)),
							new Date(shift(first, 55)),
						)}`}
					>
						Later weeks
					</button>
				</div>
			</section>
			<div className="slot-key">
				{slots.map((slot) => (
					<span className="tag" data-slot={slot} key={slot}>
						{slot}
					</span>
				))}
				<small>Numbers show dishes per slot. A dash means open.</small>
			</div>
			{[0, 7, 14, 21].map((offset) => {
				const days = week(shift(date, offset), data.start);
				const start = days[0];
				const past = start < current;
				const meals = data.entries
					.filter((e) => days.includes(e.date))
					.sort(cookingOrder);
				const href = `#week/${start}`;
				return (
					<article className="week-block" key={start}>
						<a
							className="row week-title"
							href={href}
							aria-current={start === current ? "date" : undefined}
						>
							<div>
								<h2>{range(days)}</h2>
								<small>
									{past
										? "Read-only · "
										: start === current
											? "This week · "
											: ""}
									{meals.length} {meals.length === 1 ? "meal" : "meals"}
								</small>
							</div>
							<span className="view-week">
								View week <span aria-hidden="true">&rarr;</span>
							</span>
						</a>
						{meals.length > 0 && (
							<WeekCalendar days={days} meals={meals} slots={slots} />
						)}
						<div className="row week-footer">
							{meals.length ? (
								<details className="week-menu">
									<summary>Meal list</summary>
									{meals.map((e) => (
										<a
											key={e.id}
											href={e.weekOnly ? href : `#week/${e.date}/day`}
										>
											<small>
												{e.weekOnly
													? "Any day"
													: shortDay.format(new Date(e.date))}{" "}
												· {e.slot}
											</small>
											<strong>{e.recipe.name}</strong>
										</a>
									))}
								</details>
							) : (
								<small>No meals planned</small>
							)}
							{!past && (
								<button
									className="light add-tile"
									type="button"
									onClick={() => {
										pick(start);
										location.hash = "recipes";
									}}
								>
									+ Add meals
								</button>
							)}
						</div>
					</article>
				);
			})}
		</>
	);
}

/** Show planned snapshots together only when they share a scheduled day and slot. */
export function CookingPage({
	meal,
	entries,
}: {
	meal?: Entry;
	entries: Entry[];
}) {
	if (!meal)
		return (
			<p>
				This meal is no longer on the plan.{" "}
				<a href="#week">Return to planner</a>
			</p>
		);
	const dishes = meal.weekOnly
		? [meal]
		: [
				meal,
				...entries.filter(
					(e) =>
						e.id !== meal.id &&
						!e.weekOnly &&
						e.date === meal.date &&
						e.slot === meal.slot,
				),
			];
	return (
		<div className="cook-page">
			<a href={`#week/${meal.date}`}>&larr; Back to week</a>
			<h1>
				{meal.weekOnly ? "Any day" : dayFormat.format(new Date(meal.date))} ·{" "}
				{meal.slot}
			</h1>
			{dishes.length > 1 && (
				<div className="dish-jumps">
					{dishes.map((dish, i) => (
						<button
							key={dish.id}
							type="button"
							className="light"
							onClick={() => document.getElementById(`dish-${i}`)?.focus()}
						>
							{dish.recipe.name}
						</button>
					))}
				</div>
			)}
			<div className="cook-board">
				{dishes.map((dish, i) => (
					<article
						key={dish.id}
						className="cook-dish"
						aria-labelledby={`dish-${i}`}
					>
						<div className="dish-heading">
							<RecipePhoto recipe={dish.recipe} />
							<div>
								<h2 id={`dish-${i}`} tabIndex={-1}>
									{dish.recipe.name}
								</h2>
								<strong>
									{dish.servings} {dish.servings === 1 ? "serving" : "servings"}
								</strong>
							</div>
						</div>
						<Instructions r={dish.recipe} n={dish.servings} />
						<RecipeSource recipe={dish.recipe} />
					</article>
				))}
			</div>
		</div>
	);
}
function dropTarget(x: number, y: number) {
	const element = document.elementFromPoint(x, y);
	return {
		target: element?.closest<HTMLElement>("[data-drop]")?.dataset.drop,
		slot: element?.closest<HTMLElement>("[data-meal-slot]")?.dataset.mealSlot,
	};
}

const dayFormat = new Intl.DateTimeFormat(undefined, {
	weekday: "long",
	month: "short",
	day: "numeric",
	timeZone: "UTC",
});

function showPicker(dialog: HTMLDialogElement | null) {
	dialog?.showModal();
}

function CopyMeal({
	entry,
	data,
	save,
	pick,
	close,
}: {
	entry: Entry;
	data: Pantry;
	save: Save;
	pick: (date: string) => void;
	close: () => void;
}) {
	const current = week(today(), data.start)[0];
	const [date, setDate] = useState(current);
	const destination = date ? week(date, data.start) : undefined;
	const slots = enabledSlots(data.slots);
	return (
		<dialog
			className="import-dialog"
			ref={showPicker}
			onClose={close}
			aria-labelledby="copy-title"
		>
			<h2 id="copy-title">Copy {entry.recipe.name}</h2>
			<form
				onSubmit={(event) => {
					event.preventDefault();
					const slot = slots.find(
						(s) => s === new FormData(event.currentTarget).get("slot"),
					);
					if (
						!destination ||
						destination[0] < week(today(), data.start)[0] ||
						!slot
					)
						return alert(
							"Choose a current or future week and an enabled meal slot.",
						);
					const copy = {
						...entry,
						id: crypto.randomUUID(),
						date: destination[3],
						weekOnly: true,
						slot,
					};
					save({ entries: [...data.entries, copy] });
					close();
					pick(destination[0]);
				}}
			>
				<div className="row">
					<button
						type="button"
						className="light"
						onClick={() => setDate(current)}
					>
						This week
					</button>
					<button
						type="button"
						className="light"
						onClick={() => setDate(shift(current, 7))}
					>
						Next week
					</button>
				</div>
				<label>
					Pick any date in the destination week
					<input
						type="date"
						required
						min={current}
						value={date}
						onChange={(e) => setDate(e.target.value)}
					/>
				</label>
				<label>
					Meal
					<select
						name="slot"
						required
						defaultValue={slots.find((s) => s === entry.slot) ?? ""}
					>
						<option value="" disabled>
							Choose meal
						</option>
						{slots.map((slot) => (
							<option key={slot}>{slot}</option>
						))}
					</select>
				</label>
				<p aria-live="polite">
					{destination && destination[0] >= current
						? `${range(destination)} · Any day · ${entry.servings} servings`
						: "Choose this week or a future week."}
				</p>
				<div className="row">
					<button type="button" className="link" onClick={close}>
						Cancel
					</button>
					<button type="submit">Copy to week</button>
				</div>
			</form>
		</dialog>
	);
}

/** Move a flexible entry intact or add a new recipe snapshot to this slot. */
function MealPicker({
	date,
	slot,
	data,
	flexible,
	save,
	close,
}: {
	date: string;
	slot: string;
	data: Pantry;
	flexible: Entry[];
	save: Save;
	close: () => void;
}) {
	const [query, search] = useState("");
	const matches = (name: string) =>
		name.toLowerCase().includes(query.trim().toLowerCase());
	const available = flexible.filter((e) => matches(e.recipe.name));
	const slotMatch = (recipe: Entry["recipe"]) =>
		recipe.mealTypes?.some((m) => m.toLowerCase() === slot.toLowerCase())
			? 1
			: 0;
	const recipes = [...data.recipes, ...starters]
		.filter((r) => !r.archived && matches(r.name))
		.sort((a, b) => slotMatch(b) - slotMatch(a));
	return (
		<dialog
			className="import-dialog meal-picker"
			ref={showPicker}
			onClose={close}
			aria-labelledby="picker-title"
		>
			<h2 id="picker-title">
				{slot} · {dayFormat.format(new Date(date))}
			</h2>
			<label>
				Find a recipe
				<input
					type="search"
					value={query}
					onChange={(event) => search(event.target.value)}
				/>
			</label>
			<div className="meal-options">
				{available.length > 0 && <strong>Assign from Any day</strong>}
				{available.map((entry) => (
					<button
						className="light"
						type="button"
						key={entry.id}
						onClick={() => {
							close();
							save({
								entries: data.entries.map((e) =>
									e.id === entry.id ? { ...e, date, slot, weekOnly: false } : e,
								),
							});
						}}
					>
						{entry.recipe.name} · {entry.servings} servings
					</button>
				))}
				<strong>Add from recipe book</strong>
				{recipes.length === 0 && <small>No matching recipes</small>}
				{recipes.map((recipe) => (
					<button
						type="button"
						className="light"
						key={recipe.id}
						onClick={() => {
							close();
							save({
								entries: [
									...data.entries,
									{
										id: crypto.randomUUID(),
										recipe,
										servings: recipe.servings,
										date,
										slot,
										weekOnly: false,
									},
								],
							});
						}}
					>
						{recipe.name} · {recipe.servings} servings
					</button>
				))}
			</div>
			<form method="dialog">
				<button type="submit" className="link">
					Cancel
				</button>
			</form>
		</dialog>
	);
}
/** Keep all days accessible without dragging or horizontal scrolling. */
export function Planner({
	data,
	days,
	save,
	pick,
}: {
	data: Pantry;
	days: string[];
	save: Save;
	pick: (date: string) => void;
}) {
	const meals = data.entries.filter((e) => days.includes(e.date));
	const past = days[0] < week(today(), data.start)[0];
	const [copying, copy] = useState<Entry>();
	const dated = meals.filter((e) => !e.weekOnly);
	const slots = enabledSlots(data.slots);
	const flexible = meals.filter((e) => e.weekOnly);
	const [enabled, toggle] = useState(false);
	const origin = useRef<{ x: number; y: number } | null>(null);
	const [drag, setDrag] = useState<ReturnType<typeof dropTarget>>();
	const [picker, choose] = useState<{ date: string; slot: string }>();
	const [message, announce] = useState("");
	function mealCard(e: Entry) {
		const legacy = !slots.some((slot) => slot === e.slot);
		const movable = !past && enabled && !legacy;
		return (
			<article
				key={e.id}
				className="planned-meal"
				data-movable={movable || undefined}
				onPointerDown={(event) => {
					if (
						!movable ||
						!event.isPrimary ||
						event.button !== 0 ||
						(event.target instanceof Element &&
							event.target.closest(
								"a, button, details, input, select, textarea, label",
							))
					)
						return;
					event.preventDefault();
					event.currentTarget.setPointerCapture(event.pointerId);
					origin.current = { x: event.clientX, y: event.clientY };
				}}
				onPointerMove={(event) => {
					const start = origin.current;
					if (!start || !event.currentTarget.hasPointerCapture(event.pointerId))
						return;
					if (Math.hypot(event.clientX - start.x, event.clientY - start.y) >= 8)
						setDrag(dropTarget(event.clientX, event.clientY));
				}}
				onLostPointerCapture={() => {
					origin.current = null;
					setDrag(undefined);
				}}
				onPointerUp={(event) => {
					if (!drag || !event.currentTarget.hasPointerCapture(event.pointerId))
						return;
					setDrag(undefined);
					const { target, slot } = dropTarget(event.clientX, event.clientY);
					if (
						!target ||
						(target === (e.weekOnly ? "any" : e.date) &&
							(!slot || slot === e.slot))
					)
						return;
					const next = {
						...e,
						slot: slot ?? e.slot,
						date: target === "any" ? days[3] : target,
						weekOnly: target === "any",
					};
					save({
						entries: data.entries.map((item) =>
							item.id === e.id ? next : item,
						),
					});
					announce(
						`${e.recipe.name} moved to ${next.weekOnly ? "Any day" : next.date}`,
					);
				}}
			>
				<div className="meal-summary">
					{movable && <GripVertical className="meal-grip" aria-hidden="true" />}
					<RecipePhoto recipe={e.recipe} />
					<div>
						<h3>{e.recipe.name}</h3>
						{e.weekOnly && (
							<span className="tag" data-slot={e.slot}>
								{e.slot}
							</span>
						)}{" "}
						<small>{e.servings} servings</small>
					</div>
				</div>
				{(e.weekOnly || past) && (
					<div className="meal-actions">
						{e.weekOnly && (
							<a href={`#cook/${encodeURIComponent(e.id)}`}>
								Cooking instructions
							</a>
						)}
						{past && (
							<button type="button" className="light" onClick={() => copy(e)}>
								Copy to week
							</button>
						)}
					</div>
				)}
				{!past && (
					<details>
						<summary>Edit meal</summary>
						<Schedule entry={e} data={data} save={save} after={pick} />
						<RecipeSource recipe={e.recipe} />
					</details>
				)}
			</article>
		);
	}
	return (
		<>
			<div className="row">
				<a href="#week">&larr; All weeks</a>
				<a href="#shop">Shopping list</a>
			</div>
			<h1>{range(days)}</h1>
			{copying && (
				<CopyMeal
					entry={copying}
					data={data}
					save={save}
					pick={pick}
					close={() => copy(undefined)}
				/>
			)}
			{past ? (
				<p>Past week · Read-only. Copy a meal to this week or a future week.</p>
			) : (
				<label>
					<input
						type="checkbox"
						checked={enabled}
						onChange={(event) => {
							toggle(event.target.checked);
							setDrag(undefined);
						}}
					/>{" "}
					Enable drag and drop
				</label>
			)}
			{!past && enabled && (
				<small>
					Drag a card to a meal slot, day or Any day. You can also use Edit
					meal.
				</small>
			)}
			<p aria-live="polite">{message}</p>
			{!past && drag && (
				<div className="drop-tray" aria-hidden="true">
					{["any", ...days].map((day) => (
						<span
							key={day}
							data-drop={day}
							className={drag.target === day ? "drop-active" : ""}
						>
							{day === "any"
								? "Any day"
								: new Date(day).toLocaleDateString(undefined, {
										weekday: "short",
										day: "numeric",
										month: "short",
										timeZone: "UTC",
									})}
						</span>
					))}
				</div>
			)}
			<section
				data-drop="any"
				className={drag?.target === "any" ? "drop-active" : ""}
			>
				<div className="row">
					<h2>Any day ({flexible.length})</h2>
					{!past && <a href="#recipes">Add meals</a>}
				</div>
				{!past && flexible.length > 0 && (
					<small>
						These meals are on your shopping list. Assign a date to include them
						in calendar exports.
					</small>
				)}
				<div className="meal-grid">{flexible.map(mealCard)}</div>
			</section>
			{dated.length > 0 && (
				<>
					<button
						type="button"
						onClick={() =>
							download(`meals-${days[0]}.ics`, "text/calendar", calendar(dated))
						}
					>
						Export calendar
					</button>
					<p>One-time snapshot. Importing again may create duplicate events.</p>
				</>
			)}
			{!past && picker && (
				<MealPicker
					{...picker}
					data={data}
					flexible={flexible}
					save={save}
					close={() => choose(undefined)}
				/>
			)}
			{days.map((day) => {
				const scheduled = dated.filter((e) => e.date === day);
				const label = dayFormat.format(new Date(day));
				return (
					<section
						className={`plan-day ${drag?.target === day && !drag.slot ? "drop-active" : ""}`}
						data-drop={day}
						key={day}
					>
						<h2 tabIndex={-1} id={`day-${day}`}>
							{label}
						</h2>
						<div className="meal-grid">
							{past && !scheduled.length && <small>No meals planned</small>}
							{Array.from(
								new Set([...slots, ...scheduled.map((e) => e.slot)]),
							).map((slot) => {
								const entries = scheduled.filter((e) => e.slot === slot);
								const enabledSlot = slots.find((s) => s === slot);
								if (past && !entries.length) return null;
								return (
									<div
										key={slot}
										data-meal-slot={slot}
										className={
											drag?.target === day && drag.slot === slot
												? "drop-active"
												: ""
										}
									>
										<div className="slot-heading">
											{past || !enabledSlot ? (
												<span className="tag" data-slot={slot}>
													{slot}
												</span>
											) : (
												<button
													type="button"
													className="slot-add"
													aria-label={`Add ${slot} on ${label}`}
													onClick={() =>
														choose({ date: day, slot: enabledSlot })
													}
												>
													<span className="tag" data-slot={slot}>
														{slot}
													</span>
													<span>
														+ {entries.length ? "Add another" : "Add"}
													</span>
												</button>
											)}
											{entries.length > 0 && (
												<a
													className="slot-cook"
													href={`#cook/${encodeURIComponent(entries[0].id)}`}
													aria-description={`${slot} on ${label}`}
												>
													Cooking instructions
												</a>
											)}
										</div>
										{entries.map(mealCard)}
									</div>
								);
							})}
						</div>
					</section>
				);
			})}
		</>
	);
}
const weekdays = [
	"Sunday",
	"Monday",
	"Tuesday",
	"Wednesday",
	"Thursday",
	"Friday",
	"Saturday",
];

/** Confirm destructive planner changes before saving the updated profile. */
export function Settings({
	data,
	save,
	date,
}: {
	data: Pantry;
	save: Save;
	date: string;
}) {
	const slots = enabledSlots(data.slots);
	return (
		<section className="panel">
			<h1>Settings</h1>
			<label>
				Week starts on
				<select
					value={data.start}
					onChange={(event) => {
						const start = Number(event.target.value);
						const days = week(date, start);
						if (
							(!data.entries.length && !Object.keys(data.checks).length) ||
							confirm(
								`Switch to ${days[0]} through ${days[6]} (${data.entries.filter((e) => days.includes(e.date)).length} meals)? Dates stay fixed. Reset all recipe grocery checks?`,
							)
						)
							save({ start, checks: {} });
					}}
				>
					{weekdays.map((day, index) => (
						<option key={day} value={index}>
							{day}
						</option>
					))}
				</select>
			</label>
			<fieldset className="slot-settings">
				<legend>Meal slots</legend>
				<small>
					Keep at least one meal enabled. Changes save automatically.
				</small>
				{mealSlots.map((type) => {
					const checked = slots.includes(type);
					return (
						<label key={type}>
							<input
								type="checkbox"
								checked={checked}
								disabled={checked && slots.length === 1}
								onChange={() => {
									if (!checked) {
										save({
											slots: mealSlots.filter(
												(s) => s === type || slots.includes(s),
											),
										});
										return;
									}
									const current = week(today(), data.start)[0];
									const entries = data.entries.filter(
										(e) =>
											e.date < current ||
											e.slot.toLowerCase() !== type.toLowerCase(),
									);
									const count = data.entries.length - entries.length;
									if (
										count &&
										!confirm(
											`Disable ${type}? This will permanently remove ${count} planned ${count === 1 ? "meal" : "meals"} from current and upcoming weeks, including Any day. Past weeks and recipes are preserved. Continue?`,
										)
									)
										return;
									save({ slots: slots.filter((s) => s !== type), entries });
								}}
							/>{" "}
							{type}
						</label>
					);
				})}
			</fieldset>
		</section>
	);
}

import { GripVertical } from "lucide-react";
import { useRef, useState } from "react";
