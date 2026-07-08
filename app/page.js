"use client";

import { useEffect, useRef, useState } from "react";

const STORAGE_KEY = "babySleepLogs";
const WEATHER_KEY = "babyWeatherSync";

const MODIFIER_CHIPS = [
  { key: "teething", label: "🦷 Teething" },
  { key: "sick", label: "🌡️ Sick" },
  { key: "growth", label: "📈 Growth Spurt" },
];

function sleepyWeatherDescriptor(code) {
  if (code == null) return null;
  if ([95, 96, 99].includes(code)) return "stormy";
  if ([71, 73, 75, 77, 85, 86].includes(code)) return "snowy";
  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(code))
    return "rainy";
  if (code === 3) return "dark and overcast";
  return null;
}

function formatToday() {
  return new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

function formatClock(date) {
  return date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  });
}

function formatTime(date) {
  return date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatDuration(minutes) {
  if (minutes < 60) return `${minutes} min${minutes === 1 ? "" : "s"}`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} hr${h === 1 ? "" : "s"}` : `${h}h ${m}m`;
}

function calculateNextNap(sleepLogs, profile, now, modifiers = []) {
  let wakeMin = profile.wakeWindowMinutes;
  if (modifiers.includes("teething")) wakeMin -= 15;
  if (modifiers.includes("sick")) wakeMin -= 15;
  if (modifiers.includes("growth")) wakeMin -= 10;
  const wakeMs = Math.max(0, wakeMin) * 60 * 1000;

  let base;
  if (sleepLogs.length === 0) {
    const hour = now.getHours();
    if (hour < 11) {
      base = new Date(now);
      base.setHours(profile.morningWakeHour ?? 7, 0, 0, 0);
    } else if (hour < 15) {
      base = new Date(now.getTime() - 60 * 60 * 1000);
    } else {
      base = new Date(now.getTime() - 90 * 60 * 1000);
    }
  } else {
    base = new Date(sleepLogs[sleepLogs.length - 1].end);
  }

  const predicted = new Date(base.getTime() + wakeMs);
  if (isNaN(predicted.getTime())) {
    return new Date(now.getTime() + 120 * 60 * 1000);
  }
  return predicted;
}

function getWakeStartTime(sleepLogs, profile, now) {
  if (sleepLogs.length > 0) {
    return new Date(sleepLogs[sleepLogs.length - 1].end);
  }
  const morningWake = new Date(now);
  morningWake.setHours(profile.morningWakeHour ?? 7, 0, 0, 0);
  return morningWake;
}

function getAgeLabel(dateOfBirth) {
  const dob = new Date(dateOfBirth);
  const now = new Date();
  let months =
    (now.getFullYear() - dob.getFullYear()) * 12 +
    (now.getMonth() - dob.getMonth());
  if (now.getDate() < dob.getDate()) months -= 1;
  if (months < 1) {
    const days = Math.max(0, Math.floor((now - dob) / (1000 * 60 * 60 * 24)));
    return `${days} Day${days === 1 ? "" : "s"} Old`;
  }
  const years = Math.floor(months / 12);
  const rem = months % 12;
  if (years > 0) {
    return rem > 0 ? `${years} Yr ${rem} Mo Old` : `${years} Year${years === 1 ? "" : "s"} Old`;
  }
  return `${months} Month${months === 1 ? "" : "s"} Old`;
}

function Header({ currentTime, profile }) {
  return (
    <header className="flex items-center justify-between px-6 pt-7 pb-4">
      <div>
        <p className="text-xs font-medium uppercase tracking-widest text-ink-soft">
          {formatToday()}
        </p>
        <h1 className="mt-1 text-xl font-semibold text-ink">
          {profile.name}&apos;s Nap Predictor
        </h1>
        <p className="mt-0.5 font-mono text-sm tabular-nums text-lavender-deep">
          {formatClock(currentTime)}
        </p>
      </div>
      <div className="flex flex-col items-end gap-2">
        <div className="flex items-center gap-2 rounded-full bg-white/70 px-4 py-2 shadow-sm ring-1 ring-lavender/60">
          <span className="text-lg" aria-hidden="true">
            🍼
          </span>
          <span className="text-sm font-semibold text-ink">
            {getAgeLabel(profile.dateOfBirth)}
          </span>
        </div>
        <span className="text-xs font-medium text-ink-soft">
          Wake window · {profile.wakeWindowMinutes} min
        </span>
      </div>
    </header>
  );
}

function matchVoiceCommand(text) {
  const t = text.toLowerCase();
  if (t.includes("asleep") || t.includes("sleeping")) return "asleep";
  if (t.includes("awake") || t.includes("woke")) return "awake";
  return null;
}

function VoiceStatusBanner({ variant, message }) {
  const styles =
    variant === "success"
      ? "bg-teal-50/90 text-teal-700 ring-teal-200"
      : "bg-rose-50/90 text-rose-600 ring-rose-200";
  return (
    <div
      className={`mx-5 mt-4 rounded-2xl px-4 py-3 text-center text-sm font-medium ring-1 ${styles}`}
    >
      {message}
    </div>
  );
}

function TipBanner({ message }) {
  return (
    <div className="mx-5 mt-5 rounded-2xl bg-amber-50/90 px-4 py-3 text-center text-sm font-medium text-amber-700 ring-1 ring-amber-200">
      💡 {message}
    </div>
  );
}

function CountdownTimer({ predicted, now }) {
  const diff = predicted.getTime() - now.getTime();
  const overdue = diff <= 0;
  const totalMin = Math.floor(Math.abs(diff) / 60000);
  const hours = Math.floor(totalMin / 60);
  const minutes = totalMin % 60;

  return (
    <section className="px-5">
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-sky to-lavender p-7 text-center shadow-lg ring-1 ring-white/60">
        <div
          className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-white/40 blur-2xl"
          aria-hidden="true"
        />
        <p className="text-sm font-medium uppercase tracking-widest text-ink-soft">
          Next Nap Countdown
        </p>

        {overdue ? (
          <div className="mt-4 rounded-2xl bg-rose-100/80 px-4 py-3 shadow-sm ring-1 ring-rose-200">
            <p className="text-2xl font-bold text-rose-500">
              Overdue by {totalMin} min
            </p>
            <p className="mt-1 text-sm font-medium text-rose-400">
              Time for a nap! 💤
            </p>
          </div>
        ) : (
          <>
            <div className="mt-4 flex items-baseline justify-center gap-2 font-mono tabular-nums">
              <span className="text-6xl font-bold text-ink">{hours}</span>
              <span className="text-xl font-semibold text-ink-soft">hrs</span>
              <span className="text-6xl font-bold text-ink">
                {String(minutes).padStart(2, "0")}
              </span>
              <span className="text-xl font-semibold text-ink-soft">min</span>
            </div>
            <p className="mt-3 text-sm text-ink-soft">
              Predicted at {formatTime(predicted)}
            </p>
          </>
        )}
      </div>
    </section>
  );
}

function EnergyBar({ predicted, wakeStart, now, isAsleep }) {
  if (isAsleep) {
    return (
      <section className="px-5">
        <div className="rounded-3xl bg-white/70 p-4 shadow-sm ring-1 ring-lavender/50">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-widest text-ink-soft">
              Baby Energy
            </span>
            <span className="text-xs font-medium text-sky-deep">
              Recharging 💤
            </span>
          </div>
          <BatteryBar pct={100} barColor="bg-emerald-400" trackColor="bg-emerald-100" />
        </div>
      </section>
    );
  }

  const total = Math.max(1, predicted.getTime() - wakeStart.getTime());
  const remaining = predicted.getTime() - now.getTime();
  const pct = Math.max(0, Math.min(100, (remaining / total) * 100));

  let label;
  let barColor;
  let trackColor;
  let labelColor = "text-ink-soft";
  let flashing = false;

  if (remaining <= 0 || pct < 5) {
    label = "Overtired Meltdown Zone";
    barColor = "bg-rose-400";
    trackColor = "bg-rose-100";
    labelColor = "text-rose-500";
    flashing = true;
  } else if (pct <= 29) {
    label = "Optimal Sleep Window - Put Down Now";
    barColor = "bg-amber-400";
    trackColor = "bg-amber-100";
    labelColor = "text-amber-600";
  } else {
    label = "Happy Awake";
    barColor = "bg-emerald-400";
    trackColor = "bg-emerald-100";
    labelColor = "text-emerald-600";
  }

  return (
    <section className="px-5">
      <div className="rounded-3xl bg-white/70 p-4 shadow-sm ring-1 ring-lavender/50">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-widest text-ink-soft">
            Baby Energy
          </span>
          <span
            className={`text-xs font-semibold ${labelColor} ${
              flashing ? "animate-pulse" : ""
            }`}
          >
            {label}
          </span>
        </div>
        <BatteryBar
          pct={pct}
          barColor={barColor}
          trackColor={trackColor}
          flashing={flashing}
        />
        <p className="mt-2 text-right font-mono text-xs tabular-nums text-ink-soft">
          {Math.round(pct)}%
        </p>
      </div>
    </section>
  );
}

function BatteryBar({ pct, barColor, trackColor, flashing }) {
  return (
    <div className="flex items-center gap-1">
      <div
        className={`flex h-5 flex-1 items-center overflow-hidden rounded-full ${trackColor}`}
      >
        <div
          className={`h-full rounded-full transition-[width] duration-1000 ease-linear ${barColor} ${
            flashing ? "animate-pulse" : ""
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className={`h-7 w-1.5 rounded-r bg-ink-soft/30 ${flashing ? "animate-pulse" : ""}`} />
    </div>
  );
}

function ModifierChips({ modifiers, onToggle }) {
  return (
    <section className="px-5 pt-4">
      <p className="mb-2 text-center text-xs font-medium uppercase tracking-widest text-ink-soft">
        Today&apos;s Circumstances
      </p>
      <div className="flex flex-wrap items-center justify-center gap-2">
        {MODIFIER_CHIPS.map((chip) => {
          const active = modifiers.includes(chip.key);
          return (
            <button
              key={chip.key}
              type="button"
              onClick={() => onToggle(chip.key)}
              aria-pressed={active}
              className={`rounded-full px-4 py-2 text-sm font-medium ring-1 transition-all duration-150 ${
                active
                  ? "scale-[1.03] bg-lavender-deep/20 text-ink shadow-sm ring-lavender-deep"
                  : "bg-white/70 text-ink-soft ring-lavender/50 hover:bg-white"
              }`}
            >
              {chip.label}
            </button>
          );
        })}
      </div>
    </section>
  );
}

function WeatherSyncButton({ enabled, loading, error, onToggle }) {
  return (
    <section className="px-5 pt-4">
      <div className="flex items-center justify-center gap-3">
        <button
          type="button"
          onClick={onToggle}
          className={`flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold ring-1 transition-all duration-150 ${
            enabled
              ? "bg-sky-deep/15 text-sky-deep ring-sky-deep/40"
              : "bg-white/70 text-ink-soft ring-lavender/50 hover:bg-white"
          }`}
        >
          <span aria-hidden="true">{loading ? "⏳" : "🌤️"}</span>
          {enabled ? "Weather Sync On" : "Enable Weather Sync"}
        </button>
        {error ? (
          <span className="text-xs font-medium text-rose-500">{error}</span>
        ) : null}
      </div>
    </section>
  );
}

function ActionArea({
  isAsleep,
  isListening,
  onFellAsleep,
  onWokeUp,
  onToggleMic,
  voiceSupported,
}) {
  return (
    <section className="grid grid-cols-1 gap-4 px-5 py-7 sm:grid-cols-2">
      <button
        type="button"
        onClick={onFellAsleep}
        disabled={isAsleep}
        title={isAsleep ? "Baby is already sleeping" : undefined}
        className={`flex min-h-[120px] flex-col items-center justify-center gap-2 rounded-3xl bg-white shadow-md ring-1 transition-all duration-150 ${
          isAsleep
            ? "cursor-not-allowed opacity-40 grayscale ring-sky-deep/20"
            : "ring-sky-deep/30 hover:-translate-y-0.5 hover:shadow-lg hover:ring-sky-deep/60 active:translate-y-0"
        }`}
      >
        <span className="text-3xl transition-transform" aria-hidden="true">
          😴
        </span>
        <span className="text-base font-semibold text-ink">
          Baby Fell Asleep
        </span>
      </button>
      <button
        type="button"
        onClick={onWokeUp}
        disabled={!isAsleep}
        title={!isAsleep ? "Tap “Baby Fell Asleep” first" : undefined}
        className={`flex min-h-[120px] flex-col items-center justify-center gap-2 rounded-3xl shadow-md ring-2 transition-all duration-150 ${
          isAsleep
            ? "scale-[1.02] bg-lavender/50 shadow-lg shadow-lavender-deep/30 ring-lavender-deep hover:-translate-y-0.5 hover:shadow-xl active:translate-y-0"
            : "cursor-not-allowed bg-white/70 opacity-50 ring-lavender-deep/20"
        }`}
      >
        <span className="text-3xl transition-transform" aria-hidden="true">
          👶
        </span>
        <span
          className={`text-base font-semibold ${
            isAsleep ? "text-ink" : "text-ink-soft"
          }`}
        >
          Baby Woke Up
        </span>
      </button>

      <div className="col-span-1 flex flex-col items-center gap-2 sm:col-span-2">
        <button
          type="button"
          onClick={onToggleMic}
          disabled={!voiceSupported}
          title={
            voiceSupported
              ? isListening
                ? "Stop listening"
                : "Tap and say a command"
              : "Voice not supported in this browser"
          }
          className={`flex h-14 w-14 items-center justify-center rounded-full text-2xl shadow-md ring-1 transition-all duration-150 ${
            !voiceSupported
              ? "cursor-not-allowed bg-white/70 opacity-40 ring-lavender/40"
              : isListening
                ? "animate-pulse bg-rose-100 text-rose-500 ring-rose-300"
                : "bg-white text-lavender-deep ring-lavender-deep/40 hover:-translate-y-0.5 hover:shadow-lg"
          }`}
          aria-label="Voice command"
        >
          🎤
        </button>
        {isListening ? (
          <p className="flex items-center gap-1.5 text-xs font-medium text-rose-500">
            <span className="h-2 w-2 animate-pulse rounded-full bg-rose-500" />
            Listening…
          </p>
        ) : (
          <p className="text-xs text-ink-soft">
            Tap mic · say “baby asleep” or “baby awake”
          </p>
        )}
      </div>
    </section>
  );
}

function LogRow({ icon, iconBg, title, subtitle, trailing, accent }) {
  return (
    <li className="flex items-center gap-4 py-4">
      <div
        className={`flex h-12 w-12 items-center justify-center rounded-2xl text-xl ${iconBg}`}
      >
        {icon}
      </div>
      <div className="flex-1">
        <p className="text-sm font-semibold text-ink">{title}</p>
        <p className="text-xs text-ink-soft">{subtitle}</p>
      </div>
      {trailing ? (
        <span className={`text-xs font-medium ${accent || "text-ink-soft"}`}>
          {trailing}
        </span>
      ) : null}
    </li>
  );
}

function TodaysLog({ sleepLogs, activeStart, onClear }) {
  const ordered = [...sleepLogs].reverse();
  const total = sleepLogs.length;

  return (
    <section className="px-5 pb-8">
      <h2 className="mb-3 px-1 text-sm font-semibold uppercase tracking-widest text-ink-soft">
        Today&apos;s Log
      </h2>
      <div className="rounded-3xl bg-white/70 p-6 shadow-sm ring-1 ring-lavender/50">
        <ul className="flex flex-col divide-y divide-lavender/60">
          {activeStart ? (
            <LogRow
              icon="💤"
              iconBg="bg-sky"
              title="Sleeping…"
              subtitle={`Started at ${formatTime(activeStart)}`}
              trailing="in progress"
              accent="text-sky-deep"
            />
          ) : null}

          {ordered.length === 0 && !activeStart ? (
            <li className="py-6 text-center text-sm text-ink-soft">
              No naps logged yet today.
            </li>
          ) : (
            ordered.map((log, i) => {
              const napNum = total - i;
              return (
                <LogRow
                  key={log.id}
                  icon="😴"
                  iconBg="bg-lavender"
                  title={`Nap ${napNum}`}
                  subtitle={`${formatTime(log.start)} - ${formatTime(log.end)}`}
                  trailing={`(${formatDuration(log.duration)})`}
                  accent="text-lavender-deep"
                />
              );
            })
          )}
        </ul>
      </div>
      {sleepLogs.length > 0 ? (
        <div className="mt-4 flex justify-center">
          <button
            type="button"
            onClick={onClear}
            className="rounded-full px-4 py-2 text-xs font-medium text-ink-soft ring-1 ring-lavender/60 transition-colors hover:bg-lavender/30 hover:text-ink"
          >
            Clear Day&apos;s Data
          </button>
        </div>
      ) : null}
    </section>
  );
}

export default function Home() {
  const [currentTime, setCurrentTime] = useState(() => new Date());
  const [profile] = useState(() => {
    const dob = new Date();
    dob.setMonth(dob.getMonth() - 6);
    return {
      name: "Baby",
      dateOfBirth: dob,
      wakeWindowMinutes: 120,
      morningWakeHour: 7,
    };
  });
  const [sleepLogs, setSleepLogs] = useState([]);
  const [activeStart, setActiveStart] = useState(null);
  const [isListening, setIsListening] = useState(false);
  const [voiceSupported, setVoiceSupported] = useState(true);
  const [activeModifiers, setActiveModifiers] = useState([]);
  const [weatherEnabled, setWeatherEnabled] = useState(false);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState(null);
  const [sleepyWeather, setSleepyWeather] = useState(null);
  const [voiceConfirm, setVoiceConfirm] = useState(null);
  const [voiceError, setVoiceError] = useState(null);
  const recognitionRef = useRef(null);

  useEffect(() => {
    const id = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const SR =
      typeof window !== "undefined" &&
      (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (!SR) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setVoiceSupported(false);
      return;
    }
    const recognition = new SR();
    recognition.lang = "en-US";
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      const cmd = matchVoiceCommand(transcript);
      if (!cmd) {
        setVoiceError(`Didn't catch “${transcript.trim()}”. Try again.`);
        return;
      }
      if (cmd === "asleep") {
        if (!activeStart) handleFellAsleep();
        setVoiceConfirm("Heard “Baby asleep” — nap started 💤");
      } else {
        if (activeStart) handleWokeUp();
        setVoiceConfirm("Heard “Baby awake” — nap ended ☀️");
      }
      recognition.stop();
    };

    recognition.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        setVoiceError("Microphone permission was denied.");
      } else if (event.error === "no-speech") {
        setVoiceError("No speech detected. Try again.");
      } else {
        setVoiceError("Voice recognition error. Try again.");
      }
      setIsListening(false);
    };

    recognition.onend = () => setIsListening(false);

    recognitionRef.current = recognition;
    return () => {
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      try {
        recognition.stop();
      } catch {
        /* ignore */
      }
      recognitionRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeStart]);

  useEffect(() => {
    if (!voiceConfirm && !voiceError) return;
    const id = setTimeout(() => {
      setVoiceConfirm(null);
      setVoiceError(null);
    }, 4000);
    return () => clearTimeout(id);
  }, [voiceConfirm, voiceError]);

  function stopListening() {
    try {
      recognitionRef.current?.stop();
    } catch {
      /* ignore */
    }
    setIsListening(false);
  }

  function handleToggleMic() {
    if (!voiceSupported) return;
    if (isListening) {
      stopListening();
      return;
    }
    setVoiceError(null);
    setVoiceConfirm(null);
    try {
      recognitionRef.current?.start();
      setIsListening(true);
    } catch {
      setVoiceError("Could not start microphone.");
      setIsListening(false);
    }
  }


  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setSleepLogs(
          parsed.map((log) => ({
            ...log,
            start: new Date(log.start),
            end: new Date(log.end),
          }))
        );
      }
    } catch {
      /* ignore malformed storage */
    }
  }, []);

  useEffect(() => {
    try {
      const serializable = sleepLogs.map((log) => ({
        ...log,
        start: log.start.toISOString(),
        end: log.end.toISOString(),
      }));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(serializable));
    } catch {
      /* ignore storage errors */
    }
  }, [sleepLogs]);

  function handleFellAsleep() {
    if (activeStart) return;
    setActiveStart(new Date());
  }

  function handleWokeUp() {
    if (!activeStart) return;
    const end = new Date();
    const duration = Math.max(
      0,
      Math.round((end - activeStart) / (1000 * 60))
    );
    setSleepLogs((prev) => [
      ...prev,
      { id: end.getTime(), start: activeStart, end, duration },
    ]);
    setActiveStart(null);
  }

  function handleClearDay() {
    if (
      typeof window !== "undefined" &&
      window.confirm(
        "Clear today's sleep data? This cannot be undone."
      )
    ) {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        /* ignore */
      }
      setSleepLogs([]);
      setActiveStart(null);
    }
  }

  function toggleModifier(key) {
    setActiveModifiers((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  }

  function persistWeather(on) {
    try {
      if (on) localStorage.setItem(WEATHER_KEY, "true");
      else localStorage.removeItem(WEATHER_KEY);
    } catch {
      /* ignore */
    }
  }

  function doWeatherSync() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setWeatherError("Geolocation not supported.");
      return;
    }
    setWeatherLoading(true);
    setWeatherError(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        try {
          const res = await fetch(
            `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=weather_code`
          );
          if (!res.ok) throw new Error("weather");
          const data = await res.json();
          const code = data?.current?.weather_code;
          setSleepyWeather(sleepyWeatherDescriptor(code));
          setWeatherEnabled(true);
          persistWeather(true);
        } catch {
          setWeatherError("Could not load weather.");
          setWeatherEnabled(false);
          persistWeather(false);
        } finally {
          setWeatherLoading(false);
        }
      },
      (err) => {
        setWeatherEnabled(false);
        persistWeather(false);
        setWeatherError(
          err.code === 1 ? "Location permission denied." : "Could not get location."
        );
        setWeatherLoading(false);
      }
    );
  }

  function handleToggleWeather() {
    if (weatherEnabled) {
      setWeatherEnabled(false);
      setSleepyWeather(null);
      setWeatherError(null);
      persistWeather(false);
    } else {
      doWeatherSync();
    }
  }

  useEffect(() => {
    try {
      if (localStorage.getItem(WEATHER_KEY) === "true") {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setWeatherEnabled(true);
        doWeatherSync();
      }
    } catch {
      /* ignore */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const predicted = calculateNextNap(sleepLogs, profile, currentTime, activeModifiers);

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todaysTotalMin = sleepLogs
    .filter((log) => log.end >= todayStart)
    .reduce((sum, log) => sum + log.duration, 0);
  const isLowSleep = todaysTotalMin < 120;

  return (
    <div className="flex min-h-full items-center justify-center p-4 sm:p-8">
      <main className="flex w-full max-w-md flex-col overflow-hidden rounded-[2rem] bg-cream/80 shadow-2xl ring-1 ring-white/70 backdrop-blur sm:min-h-[760px]">
        {isLowSleep ? (
          <TipBanner message="Total daytime sleep is a bit low today, expect an earlier bedtime!" />
        ) : null}
        <Header currentTime={currentTime} profile={profile} />
        <CountdownTimer predicted={predicted} now={currentTime} />
        <EnergyBar
          predicted={predicted}
          wakeStart={getWakeStartTime(sleepLogs, profile, currentTime)}
          now={currentTime}
          isAsleep={activeStart !== null}
        />
        {sleepyWeather ? (
          <section className="px-5 pt-3">
            <div className="rounded-2xl bg-indigo-50/80 px-4 py-3 text-center text-sm font-medium text-indigo-700 ring-1 ring-indigo-200">
              🌤️ Smart Intel: It looks {sleepyWeather} outside. Baby&apos;s
              natural melatonin and sleep pressure may be higher today. Keep an
              eye out for early sleep cues!
            </div>
          </section>
        ) : null}
        <ModifierChips modifiers={activeModifiers} onToggle={toggleModifier} />
        <WeatherSyncButton
          enabled={weatherEnabled}
          loading={weatherLoading}
          error={weatherError}
          onToggle={handleToggleWeather}
        />
        {voiceConfirm ? (
          <VoiceStatusBanner variant="success" message={voiceConfirm} />
        ) : null}
        {voiceError ? (
          <VoiceStatusBanner variant="error" message={voiceError} />
        ) : null}
        <ActionArea
          isAsleep={activeStart !== null}
          isListening={isListening}
          voiceSupported={voiceSupported}
          onFellAsleep={handleFellAsleep}
          onWokeUp={handleWokeUp}
          onToggleMic={handleToggleMic}
        />
        <TodaysLog
          sleepLogs={sleepLogs}
          activeStart={activeStart}
          onClear={handleClearDay}
        />
      </main>
    </div>
  );
}
