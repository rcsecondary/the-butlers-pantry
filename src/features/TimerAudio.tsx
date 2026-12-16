import {
	createContext,
	type ReactNode,
	useContext,
	useEffect,
	useRef,
	useState,
} from "react";
import { type Pantry, timerTone } from "../domain/model";

// Timing is in seconds; partials pair frequency ratios with relative amplitudes.
type Tone = {
	notes: number[];
	spacing: number;
	attack: number;
	decay: number;
	partials: [number, number][];
	pause?: { every: number; duration: number };
};
const tones: Record<
	Exclude<NonNullable<Pantry["timerSound"]>, "Mute">,
	Tone
> = {
	Beep: {
		notes: [659, 659, 659],
		spacing: 0.3,
		attack: 0.035,
		decay: 0.23,
		partials: [[1, 1]],
	},
	Bell: {
		notes: [880, 659],
		spacing: 0.4,
		attack: 0.025,
		decay: 1.1,
		partials: [
			[1, 1],
			[2.01, 0.12],
			[3, 0.025],
		],
	},
	Chime: {
		notes: [659, 784, 988],
		spacing: 0.32,
		attack: 0.025,
		decay: 0.8,
		partials: [
			[1, 1],
			[2, 0.08],
		],
	},
	Harp: {
		notes: [262, 330, 392, 523],
		spacing: 0.18,
		attack: 0.02,
		decay: 0.95,
		partials: [
			[1, 1],
			[2, 0.2],
			[3, 0.05],
		],
	},
	Kalimba: {
		notes: [523, 659, 784, 659],
		spacing: 0.25,
		attack: 0.018,
		decay: 0.6,
		partials: [
			[1, 1],
			[3, 0.06],
		],
	},
	"Kitchen timer": {
		notes: [1046, 1046, 1046, 1046, 1046, 1046, 1046, 1046],
		spacing: 0.2,
		attack: 0.025,
		decay: 0.14,
		partials: [
			[1, 1],
			[2, 0.08],
		],
		pause: { every: 4, duration: 0.4 },
	},
	Marimba: {
		notes: [262, 392, 330],
		spacing: 0.3,
		attack: 0.022,
		decay: 0.5,
		partials: [
			[1, 1],
			[4, 0.04],
		],
	},
	"Music box": {
		notes: [784, 659, 523, 659],
		spacing: 0.27,
		attack: 0.03,
		decay: 0.9,
		partials: [
			[1, 1],
			[2, 0.14],
		],
	},
	"Wind chimes": {
		notes: [523, 784, 659, 1046],
		spacing: 0.42,
		attack: 0.07,
		decay: 1.5,
		partials: [
			[1, 1],
			[2.01, 0.08],
		],
	},
};
let audio: AudioContext | undefined;
const defaultSound = "Kitchen timer";

// Start audio inside the tap handler, before mobile browsers revoke activation.
async function enable() {
	audio ??= new AudioContext();
	const context = audio;
	if (context.state !== "running") await context.resume();
	return context;
}

async function play({
	timerSound = defaultSound,
	timerVolume = 70,
	timerMuted = false,
}: Partial<Pantry>) {
	if (timerMuted || timerSound === "Mute" || !timerVolume) return;
	const context = await enable();
	const start = context.currentTime;
	const tone = tones[timerSound];
	const weight = tone.partials.reduce(
		(sum, [, amplitude]) => sum + amplitude,
		0,
	);
	for (const [index, frequency] of tone.notes.entries()) {
		const pause = tone.pause
			? Math.floor(index / tone.pause.every) * tone.pause.duration
			: 0;
		const at = start + index * tone.spacing + pause;
		const envelope = context.createGain();
		envelope.gain.setValueAtTime(0, at);
		envelope.gain.linearRampToValueAtTime(
			timerVolume * 0.0018,
			at + tone.attack,
		);
		envelope.gain.exponentialRampToValueAtTime(0.0001, at + tone.decay);
		envelope.gain.linearRampToValueAtTime(0, at + tone.decay + 0.025);
		envelope.connect(context.destination);
		for (const [partialIndex, [ratio, amplitude]] of tone.partials.entries()) {
			const voice = context.createOscillator();
			const partial = context.createGain();
			voice.type = "sine";
			voice.frequency.value = frequency * ratio;
			partial.gain.value = amplitude / weight;
			voice.connect(partial).connect(envelope);
			voice.onended = () => {
				voice.disconnect();
				partial.disconnect();
				if (partialIndex === tone.partials.length - 1) envelope.disconnect();
			};
			voice.start(at);
			voice.stop(at + tone.decay + 0.03);
		}
	}
}

const warning =
	"Timer audio unavailable. Check browser audio permissions and use a device timer.";
const Alarms = createContext<
	((key: string, end: number | null) => void) | null
>(null);

/** Keep each dish's alarm active across in-app navigation. */
export function TimerAudio({
	data,
	children,
}: {
	data: Pantry;
	children: ReactNode;
}) {
	const pending = useRef(new Map<string, number>());
	const [error, report] = useState(false);
	const { timerMuted, timerSound, timerVolume } = data;
	const ring = !timerMuted && timerSound !== "Mute" && timerVolume !== 0;
	useEffect(() => {
		function check() {
			for (const [key, end] of pending.current) {
				if (Date.now() < end) continue;
				pending.current.delete(key);
				void play({ timerMuted, timerSound, timerVolume }).catch(() =>
					report(true),
				);
			}
		}
		const interval = setInterval(check, 500);
		document.addEventListener("visibilitychange", check);
		return () => {
			clearInterval(interval);
			document.removeEventListener("visibilitychange", check);
		};
	}, [timerMuted, timerSound, timerVolume]);
	function schedule(key: string, end: number | null) {
		if (!end) pending.current.delete(key);
		else if (end > Date.now()) {
			pending.current.set(key, end);
			if (ring)
				void enable().then(
					() => report(false),
					() => report(true),
				);
		}
	}
	return (
		<Alarms.Provider value={schedule}>
			{error && ring && <p role="alert">{warning}</p>}
			{children}
		</Alarms.Provider>
	);
}

/** Register restored countdowns without replaying expired alarms. */
export function useDishAlarm(key: string, end: number | undefined) {
	const schedule = useContext(Alarms);
	useEffect(() => {
		if (end) schedule?.(key, end);
	}, [key, end, schedule]);
	return (next: number | null) => schedule?.(key, next);
}

/** Preview the unsaved sound and volume together. */
export function TimerPreferences({ data }: { data: Pantry }) {
	const [sound, setSound] = useState(
		data.timerSound === "Mute"
			? defaultSound
			: (data.timerSound ?? defaultSound),
	);
	const [volume, setVolume] = useState(data.timerVolume ?? 70);
	const [muted, setMuted] = useState(
		data.timerMuted === true || data.timerSound === "Mute",
	);
	const [error, report] = useState(false);
	return (
		<>
			<h3>Cooking timers</h3>
			<label>
				Timer sound
				<select
					name="timerSound"
					value={sound}
					onChange={(e) =>
						setSound(timerTone.exclude(["Mute"]).parse(e.target.value))
					}
				>
					{timerTone.options
						.filter((name) => name !== "Mute")
						.map((name) => (
							<option key={name}>{name}</option>
						))}
				</select>
			</label>
			<div className="timer-volume-control">
				<div className="timer-volume-heading">
					<label htmlFor="timer-volume">Timer volume · {volume}%</label>
					<label className="timer-mute">
						<input
							type="checkbox"
							name="timerMuted"
							aria-label="Mute timer sounds"
							checked={muted}
							onChange={(event) => setMuted(event.target.checked)}
						/>
						Mute
					</label>
				</div>
				<input
					id="timer-volume"
					type="range"
					min="0"
					max="100"
					value={volume}
					disabled={muted}
					onChange={(e) => setVolume(Number(e.target.value))}
				/>
				{/* Disabled sliders are omitted from form submissions. */}
				<input type="hidden" name="timerVolume" value={volume} />
			</div>
			<button
				type="button"
				className="light"
				disabled={!volume || muted}
				onClick={() => {
					void play({
						timerSound: sound,
						timerVolume: volume,
						timerMuted: muted,
					}).then(
						() => report(false),
						() => report(true),
					);
				}}
			>
				Preview sound
			</button>
			{error && <p role="alert">{warning}</p>}
			<p>
				Keep the app open and your device sound on. A locked screen or
				background tab can silence timers.
			</p>
		</>
	);
}
