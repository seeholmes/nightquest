import { useState, useEffect, useCallback } from "react";

const HABITS = [
  { id: "read", label: "Reading", icon: "📖", xp: 80 },
  { id: "exercise", label: "Exercise", icon: "🏋️", xp: 120 },
  { id: "journal", label: "Journaling", icon: "✍️", xp: 60 },
  { id: "meditate", label: "Meditation", icon: "🧘", xp: 70 },
  { id: "skincare", label: "Skincare", icon: "✨", xp: 40 },
  { id: "stretch", label: "Stretching", icon: "🤸", xp: 50 },
];

const LEVELS = [
  { level: 1, title: "Night Owl", xpRequired: 0 },
  { level: 2, title: "Ritual Seeker", xpRequired: 300 },
  { level: 3, title: "Dusk Keeper", xpRequired: 800 },
  { level: 4, title: "Twilight Monk", xpRequired: 1600 },
  { level: 5, title: "Shadow Sage", xpRequired: 2800 },
  { level: 6, title: "Moon Warden", xpRequired: 4500 },
  { level: 7, title: "Discipline Wraith", xpRequired: 7000 },
  { level: 8, title: "Ritual Master", xpRequired: 10000 },
  { level: 9, title: "Ascendant", xpRequired: 15000 },
  { level: 10, title: "Eternal", xpRequired: 22000 },
];

function getLevelInfo(totalXp) {
  let current = LEVELS[0], next = LEVELS[1];
  for (let i = LEVELS.length - 1; i >= 0; i--) {
    if (totalXp >= LEVELS[i].xpRequired) {
      current = LEVELS[i]; next = LEVELS[i + 1] || null; break;
    }
  }
  const xpIntoLevel = totalXp - current.xpRequired;
  const xpForNext = next ? next.xpRequired - current.xpRequired : 1;
  return { current, next, xpIntoLevel, xpForNext, pct: Math.min(100, (xpIntoLevel / xpForNext) * 100) };
}

function getStreakMultiplier(streak) {
  if (streak >= 30) return 2.0;
  if (streak >= 14) return 1.75;
  if (streak >= 7) return 1.5;
  if (streak >= 3) return 1.25;
  return 1.0;
}

function todayKey() { return new Date().toISOString().slice(0, 10); }
function monthKey() { return new Date().toISOString().slice(0, 7); }

function isDateInVacation(dateStr, vacation) {
  if (!vacation || !vacation.active || !vacation.start || !vacation.end) return false;
  return dateStr >= vacation.start && dateStr <= vacation.end;
}

const STORAGE_KEY = "nightquest_v2";

function loadState() {
  try { const r = localStorage.getItem(STORAGE_KEY); if (r) return JSON.parse(r); } catch {}
  return null;
}
function saveState(s) { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(s)); } catch {} }

function initState() {
  const saved = loadState();
  const today = todayKey();
  const thisMonth = monthKey();

  if (saved) {
    if (saved.lastDate === today) return saved;

    const lastCompleted = saved.completedToday || {};
    const anyDone = Object.values(lastCompleted).some(Boolean);
    const yesterday = saved.lastDate;
    const dayBefore = new Date(); dayBefore.setDate(dayBefore.getDate() - 1);
    const missedDay = yesterday !== dayBefore.toISOString().slice(0, 10);

    let newStreak = saved.streak || 0;
    let shields = saved.shields || 0;
    let freePasses = saved.freePasses ?? 3;
    let passesMonth = saved.passesMonth || thisMonth;
    let passesUsedThisMonth = saved.passesUsedThisMonth || 0;

    if (passesMonth !== thisMonth) {
      freePasses = 3;
      passesUsedThisMonth = 0;
      passesMonth = thisMonth;
    }

    const vacationCovered = isDateInVacation(yesterday, saved.vacation);
    const passUsed = saved.passUsedDate === yesterday;
    const protected_ = vacationCovered || passUsed;

    if (!anyDone || missedDay) {
      if (protected_) {
        // streak holds
      } else if (shields > 0) {
        shields--;
      } else {
        newStreak = 0;
      }
    } else {
      newStreak = newStreak + 1;
      if (newStreak % 7 === 0) shields = Math.min(shields + 1, 3);
    }

    return {
      ...saved,
      streak: newStreak, shields, freePasses, passesMonth, passesUsedThisMonth,
      lastDate: today, completedToday: {}, todayXpEarned: 0, showLevelUp: false,
    };
  }

  return {
    totalXp: 0, streak: 0, shields: 0,
    freePasses: 3, passesMonth: thisMonth, passesUsedThisMonth: 0, passUsedDate: null,
    vacation: { active: false, start: "", end: "" },
    lastDate: today, completedToday: {}, todayXpEarned: 0,
    activeHabits: ["read", "exercise", "journal"],
    showLevelUp: false, prevLevel: 1, log: [],
  };
}

function StatPill({ icon, value, label, highlight }) {
  return (
    <div style={{ textAlign: "center" }}>
      <div style={{ fontSize: 20, fontWeight: 700, color: highlight || "#e8e0d0" }}>{icon} {value}</div>
      <div style={{ fontSize: 10, color: "#666", letterSpacing: 2, textTransform: "uppercase" }}>{label}</div>
    </div>
  );
}

function Card({ children, style }) {
  return (
    <div style={{ marginTop: 14, padding: "14px 16px", background: "rgba(255,255,255,0.02)", borderRadius: 10, border: "1px solid rgba(255,255,255,0.06)", ...style }}>
      {children}
    </div>
  );
}

export default function NightQuest() {
  const [state, setState] = useState(() => initState());
  const [tab, setTab] = useState("tonight");
  const [celebrateId, setCelebrateId] = useState(null);
  const [editMode, setEditMode] = useState(false);
  const [showVacModal, setShowVacModal] = useState(false);
  const [vacDraft, setVacDraft] = useState({ start: "", end: "" });
  const [showPassConfirm, setShowPassConfirm] = useState(false);

  useEffect(() => { saveState(state); }, [state]);

  const today = todayKey();
  const { current: lvl, next, xpIntoLevel, xpForNext, pct } = getLevelInfo(state.totalXp);
  const mult = getStreakMultiplier(state.streak);
  const multLabel = mult > 1 ? `${mult}×` : null;
  const activeHabits = HABITS.filter(h => state.activeHabits.includes(h.id));
  const completedCount = activeHabits.filter(h => state.completedToday[h.id]).length;
  const allDone = completedCount === activeHabits.length && activeHabits.length > 0;
  const onVacationToday = isDateInVacation(today, state.vacation);
  const passUsedToday = state.passUsedDate === today;

  const vacDaysLeft = (() => {
    if (!onVacationToday) return 0;
    const end = new Date(state.vacation.end + "T00:00:00");
    const now = new Date(today + "T00:00:00");
    return Math.max(0, Math.round((end - now) / 86400000));
  })();

  const toggleHabit = useCallback((id) => {
    if (onVacationToday) return;
    setState(prev => {
      const wasCompleted = prev.completedToday[id];
      const m = getStreakMultiplier(prev.streak);
      const habit = HABITS.find(h => h.id === id);
      const xpDelta = wasCompleted ? -Math.round(habit.xp * m) : Math.round(habit.xp * m);
      const newXp = Math.max(0, prev.totalXp + xpDelta);
      const newTodayXp = Math.max(0, prev.todayXpEarned + xpDelta);
      const oldLevel = getLevelInfo(prev.totalXp).current.level;
      const newLevel = getLevelInfo(newXp).current.level;
      if (!wasCompleted) { setCelebrateId(id); setTimeout(() => setCelebrateId(null), 900); }
      const newLog = wasCompleted
        ? prev.log
        : [{ date: today, habit: id, xp: Math.round(habit.xp * m) }, ...prev.log.slice(0, 49)];
      return {
        ...prev,
        completedToday: { ...prev.completedToday, [id]: !wasCompleted },
        totalXp: newXp, todayXpEarned: newTodayXp,
        showLevelUp: newLevel > oldLevel ? newLevel : false,
        prevLevel: newLevel > oldLevel ? oldLevel : prev.prevLevel,
        log: newLog,
      };
    });
  }, [onVacationToday, today]);

  const toggleActiveHabit = (id) => setState(prev => ({
    ...prev,
    activeHabits: prev.activeHabits.includes(id)
      ? prev.activeHabits.filter(h => h !== id)
      : [...prev.activeHabits, id],
  }));

  const usePass = () => {
    setState(prev => ({
      ...prev,
      freePasses: prev.freePasses - 1,
      passesUsedThisMonth: (prev.passesUsedThisMonth || 0) + 1,
      passUsedDate: today,
    }));
    setShowPassConfirm(false);
  };

  const cancelPass = () => setState(prev => ({
    ...prev, freePasses: Math.min(prev.freePasses + 1, 3), passUsedDate: null,
  }));

  const saveVacation = () => {
    if (!vacDraft.start || !vacDraft.end || vacDraft.end < vacDraft.start) return;
    setState(prev => ({ ...prev, vacation: { active: true, ...vacDraft } }));
    setShowVacModal(false);
  };

  const cancelVacation = () => setState(prev => ({
    ...prev, vacation: { active: false, start: "", end: "" },
  }));

  return (
    <div style={{ fontFamily: "'Georgia','Times New Roman',serif", minHeight: "100vh", background: "#0a0a0f", color: "#e8e0d0", display: "flex", flexDirection: "column", alignItems: "center" }}>
      <style>{`
        @keyframes pop{0%{transform:scale(0.5);opacity:0}70%{transform:scale(1.1)}100%{transform:scale(1);opacity:1}}
        @keyframes checkBounce{0%{transform:scale(0.6);opacity:0.5}60%{transform:scale(1.2)}100%{transform:scale(1);opacity:1}}
        @keyframes shimmer{0%,100%{opacity:0.7}50%{opacity:1}}
        @keyframes fadeSlide{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}}
        .habit-row:hover{background:rgba(200,169,110,0.07)!important}
        .tab-btn{background:none;border:none;cursor:pointer;padding:8px 12px;font-family:inherit;font-size:10px;letter-spacing:2.5px;text-transform:uppercase;transition:all 0.2s}
        .ghost-btn{background:none;border:1px solid rgba(200,169,110,0.25);border-radius:6px;color:#888;cursor:pointer;font-size:11px;letter-spacing:1.5px;padding:7px 14px;font-family:inherit;transition:all 0.2s}
        .ghost-btn:hover{border-color:rgba(200,169,110,0.5);color:#c8a96e}
        .gold-btn{background:rgba(200,169,110,0.14);border:1px solid rgba(200,169,110,0.4);border-radius:6px;color:#c8a96e;cursor:pointer;font-size:11px;letter-spacing:1.5px;padding:7px 16px;font-family:inherit;transition:all 0.2s}
        .gold-btn:hover{background:rgba(200,169,110,0.24)}
        .gold-btn:disabled{opacity:0.35;cursor:not-allowed}
        .overlay{position:fixed;inset:0;background:rgba(0,0,0,0.78);z-index:50;display:flex;align-items:center;justify-content:center;padding:20px}
        input[type="date"]{background:#0f0f14;border:1px solid rgba(200,169,110,0.28);border-radius:6px;color:#e8e0d0;font-family:inherit;font-size:13px;padding:9px 11px;width:100%;box-sizing:border-box}
        input[type="date"]:focus{outline:none;border-color:#c8a96e}
      `}</style>

      {/* Level Up Modal */}
      {state.showLevelUp && (
        <div className="overlay" onClick={() => setState(p => ({ ...p, showLevelUp: false }))}>
          <div style={{ textAlign: "center", animation: "pop 0.4s ease" }}>
            <div style={{ fontSize: 64, marginBottom: 12 }}>⚔️</div>
            <div style={{ fontSize: 11, letterSpacing: 6, color: "#c8a96e", textTransform: "uppercase", marginBottom: 8 }}>Level Up</div>
            <div style={{ fontSize: 52, fontWeight: 700, color: "#fff", lineHeight: 1 }}>{getLevelInfo(state.totalXp).current.level}</div>
            <div style={{ fontSize: 22, color: "#e8e0d0", margin: "8px 0 24px" }}>{getLevelInfo(state.totalXp).current.title}</div>
            <div style={{ fontSize: 11, color: "#555", letterSpacing: 2 }}>TAP TO CONTINUE</div>
          </div>
        </div>
      )}

      {/* Vacation Modal */}
      {showVacModal && (
        <div className="overlay" onClick={() => setShowVacModal(false)}>
          <div onClick={e => e.stopPropagation()} style={{ background: "#111", border: "1px solid rgba(200,169,110,0.22)", borderRadius: 14, padding: 28, width: "100%", maxWidth: 340, animation: "fadeSlide 0.25s ease" }}>
            <div style={{ fontSize: 11, letterSpacing: 4, color: "#c8a96e", textTransform: "uppercase", marginBottom: 6 }}>🏖️ Set Vacation</div>
            <div style={{ fontSize: 13, color: "#666", marginBottom: 20, lineHeight: 1.6 }}>
              Your streak freezes across this date range. Free passes are not consumed.
            </div>
            <div style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 10, color: "#555", marginBottom: 6, letterSpacing: 2, textTransform: "uppercase" }}>Start</div>
              <input type="date" value={vacDraft.start} onChange={e => setVacDraft(d => ({ ...d, start: e.target.value }))} />
            </div>
            <div style={{ marginBottom: 22 }}>
              <div style={{ fontSize: 10, color: "#555", marginBottom: 6, letterSpacing: 2, textTransform: "uppercase" }}>End</div>
              <input type="date" value={vacDraft.end} min={vacDraft.start} onChange={e => setVacDraft(d => ({ ...d, end: e.target.value }))} />
            </div>
            <div style={{ display: "flex", gap: 10 }}>
              <button className="ghost-btn" style={{ flex: 1 }} onClick={() => setShowVacModal(false)}>Cancel</button>
              <button className="gold-btn" style={{ flex: 1 }} onClick={saveVacation}
                disabled={!vacDraft.start || !vacDraft.end || vacDraft.end < vacDraft.start}>
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pass Confirm Modal */}
      {showPassConfirm && (
        <div className="overlay" onClick={() => setShowPassConfirm(false)}>
          <div onClick={e => e.stopPropagation()} style={{ background: "#111", border: "1px solid rgba(200,169,110,0.22)", borderRadius: 14, padding: 28, width: "100%", maxWidth: 320, animation: "fadeSlide 0.25s ease", textAlign: "center" }}>
            <div style={{ fontSize: 44, marginBottom: 14 }}>🎟️</div>
            <div style={{ fontSize: 11, letterSpacing: 4, color: "#c8a96e", textTransform: "uppercase", marginBottom: 10 }}>Use a Free Pass?</div>
            <div style={{ fontSize: 13, color: "#888", lineHeight: 1.65, marginBottom: 8 }}>
              Tonight's streak will be protected without completing any habits.
            </div>
            <div style={{ fontSize: 12, color: "#444", marginBottom: 24 }}>
              {state.freePasses} pass{state.freePasses !== 1 ? "es" : ""} remaining · refreshes monthly
            </div>
            <div style={{ display: "flex", gap: 10 }}>
              <button className="ghost-btn" style={{ flex: 1 }} onClick={() => setShowPassConfirm(false)}>Cancel</button>
              <button className="gold-btn" style={{ flex: 1 }} onClick={usePass}>Use Pass</button>
            </div>
          </div>
        </div>
      )}

      <div style={{ width: "100%", maxWidth: 440, paddingBottom: 80 }}>

        {/* Header */}
        <div style={{ padding: "30px 24px 16px", textAlign: "center", borderBottom: "1px solid rgba(200,169,110,0.15)" }}>
          <div style={{ fontSize: 11, letterSpacing: 5, color: "#c8a96e", textTransform: "uppercase", marginBottom: 6 }}>NightQuest</div>
          <div style={{ fontSize: 26, fontWeight: 700, color: "#fff", marginBottom: 2 }}>{lvl.title}</div>
          <div style={{ fontSize: 13, color: "#666" }}>Level {lvl.level}</div>

          <div style={{ margin: "16px 0 8px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "#555", marginBottom: 6 }}>
              <span>{xpIntoLevel.toLocaleString()} XP</span>
              <span>{next ? `${xpForNext.toLocaleString()} to ${next.title}` : "Max Level"}</span>
            </div>
            <div style={{ height: 6, background: "rgba(255,255,255,0.06)", borderRadius: 3, overflow: "hidden" }}>
              <div style={{ height: "100%", width: `${pct}%`, background: "linear-gradient(90deg,#c8a96e,#f0d090)", borderRadius: 3, transition: "width 0.6s ease" }} />
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "center", gap: 24, marginTop: 16, flexWrap: "wrap" }}>
            <StatPill icon="🔥" value={state.streak} label="Streak" />
            <StatPill icon="+" value={`${state.todayXpEarned} XP`} label="Tonight" highlight="#c8a96e" />
            <StatPill icon="🛡️" value={state.shields} label="Shields" />
            <StatPill icon="🎟️" value={state.freePasses} label="Passes" />
          </div>

          {mult > 1 && (
            <div style={{ marginTop: 12, display: "inline-block", background: "rgba(200,169,110,0.1)", border: "1px solid rgba(200,169,110,0.28)", borderRadius: 20, padding: "4px 14px", fontSize: 12, color: "#c8a96e", animation: "shimmer 2s ease infinite" }}>
              {multLabel} streak multiplier active
            </div>
          )}
        </div>

        {/* Tabs */}
        <div style={{ display: "flex", justifyContent: "center", borderBottom: "1px solid rgba(200,169,110,0.12)", padding: "4px 0", gap: 4 }}>
          {[["tonight", "Tonight"], ["protect", "Protection"], ["log", "History"]].map(([t, label]) => (
            <button key={t} className="tab-btn" onClick={() => setTab(t)}
              style={{ color: tab === t ? "#c8a96e" : "#555", borderBottom: tab === t ? "2px solid #c8a96e" : "2px solid transparent" }}>
              {label}
            </button>
          ))}
        </div>

        {/* ── Tonight ── */}
        {tab === "tonight" && (
          <div style={{ padding: "20px 16px" }}>
            {onVacationToday && (
              <div style={{ textAlign: "center", padding: 18, marginBottom: 16, background: "rgba(80,130,255,0.07)", border: "1px solid rgba(80,130,255,0.18)", borderRadius: 10 }}>
                <div style={{ fontSize: 32, marginBottom: 8 }}>🏖️</div>
                <div style={{ fontSize: 14, color: "#7aabff", letterSpacing: 1, marginBottom: 4 }}>Vacation Mode Active</div>
                <div style={{ fontSize: 12, color: "#555" }}>
                  {vacDaysLeft === 0 ? "Ends tonight" : `${vacDaysLeft} day${vacDaysLeft !== 1 ? "s" : ""} left`} · Streak frozen
                </div>
              </div>
            )}

            {passUsedToday && !onVacationToday && (
              <div style={{ textAlign: "center", padding: 18, marginBottom: 16, background: "rgba(200,169,110,0.06)", border: "1px solid rgba(200,169,110,0.18)", borderRadius: 10 }}>
                <div style={{ fontSize: 32, marginBottom: 8 }}>🎟️</div>
                <div style={{ fontSize: 14, color: "#c8a96e", marginBottom: 4 }}>Free Pass Used</div>
                <div style={{ fontSize: 12, color: "#555", marginBottom: 10 }}>Tonight's streak is protected. Rest easy.</div>
                <button className="ghost-btn" style={{ fontSize: 10 }} onClick={cancelPass}>Cancel pass</button>
              </div>
            )}

            {allDone && !onVacationToday && !passUsedToday && (
              <div style={{ textAlign: "center", padding: 16, marginBottom: 16, background: "rgba(200,169,110,0.07)", border: "1px solid rgba(200,169,110,0.22)", borderRadius: 10 }}>
                <div style={{ fontSize: 28, marginBottom: 4 }}>🌙</div>
                <div style={{ fontSize: 13, color: "#c8a96e", letterSpacing: 2 }}>Quest Complete</div>
                <div style={{ fontSize: 11, color: "#555", marginTop: 4 }}>Rest well, {lvl.title}.</div>
              </div>
            )}

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <div style={{ fontSize: 11, color: "#555", letterSpacing: 2, textTransform: "uppercase" }}>
                {onVacationToday ? "Away · habits paused" : `${completedCount} / ${activeHabits.length} done`}
              </div>
              {!onVacationToday && (
                <button className="ghost-btn" style={{ fontSize: 10, padding: "5px 10px" }} onClick={() => setEditMode(!editMode)}>
                  {editMode ? "DONE" : "EDIT"}
                </button>
              )}
            </div>

            {editMode && !onVacationToday ? (
              <div>
                {HABITS.map(h => {
                  const active = state.activeHabits.includes(h.id);
                  return (
                    <div key={h.id} onClick={() => toggleActiveHabit(h.id)} className="habit-row"
                      style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", marginBottom: 6, borderRadius: 8, border: `1px solid ${active ? "rgba(200,169,110,0.35)" : "rgba(255,255,255,0.05)"}`, cursor: "pointer", background: active ? "rgba(200,169,110,0.05)" : "transparent", transition: "all 0.15s" }}>
                      <div style={{ fontSize: 22 }}>{h.icon}</div>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 14, color: active ? "#e8e0d0" : "#555" }}>{h.label}</div>
                        <div style={{ fontSize: 11, color: "#444" }}>{h.xp} base XP</div>
                      </div>
                      <div style={{ width: 20, height: 20, borderRadius: "50%", border: `2px solid ${active ? "#c8a96e" : "#2a2a2a"}`, background: active ? "#c8a96e" : "transparent", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, color: "#0a0a0f" }}>
                        {active && "✓"}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : !onVacationToday && (
              <div>
                {activeHabits.length === 0 && (
                  <div style={{ textAlign: "center", color: "#444", padding: 32, fontSize: 13 }}>No habits selected. Tap EDIT to add some.</div>
                )}
                {activeHabits.map(h => {
                  const done = state.completedToday[h.id];
                  const earnedXp = Math.round(h.xp * mult);
                  const celebrating = celebrateId === h.id;
                  return (
                    <div key={h.id} onClick={() => toggleHabit(h.id)} className="habit-row"
                      style={{ display: "flex", alignItems: "center", gap: 14, padding: "14px 16px", marginBottom: 8, borderRadius: 10, border: `1px solid ${done ? "rgba(200,169,110,0.32)" : "rgba(255,255,255,0.05)"}`, cursor: "pointer", background: done ? "rgba(200,169,110,0.06)" : "rgba(255,255,255,0.015)", transition: "all 0.2s" }}>
                      <div style={{ fontSize: 26, filter: done ? "none" : "grayscale(0.55)" }}>{h.icon}</div>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 15, color: done ? "#e8e0d0" : "#777" }}>{h.label}</div>
                        <div style={{ fontSize: 11, color: done ? "#c8a96e" : "#3a3a3a", marginTop: 2 }}>
                          {done ? `+${earnedXp} XP earned` : `+${earnedXp} XP`}
                          {mult > 1 && !done && <span style={{ color: "#c8a96e", marginLeft: 6 }}>{multLabel}</span>}
                        </div>
                      </div>
                      <div style={{ width: 28, height: 28, borderRadius: "50%", border: `2px solid ${done ? "#c8a96e" : "#222"}`, background: done ? "#c8a96e" : "transparent", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, color: "#0a0a0f", transition: "all 0.25s", animation: celebrating ? "checkBounce 0.4s ease" : "none" }}>
                        {done && "✓"}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ── Protection Tab ── */}
        {tab === "protect" && (
          <div style={{ padding: "20px 16px" }}>

            {/* Free Passes */}
            <Card>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 14 }}>
                <div style={{ flex: 1, paddingRight: 12 }}>
                  <div style={{ fontSize: 14, color: "#e8e0d0", marginBottom: 4 }}>🎟️ Free Passes</div>
                  <div style={{ fontSize: 11, color: "#555", lineHeight: 1.6 }}>
                    Spend one for a no-questions-asked night off. Resets every calendar month.
                  </div>
                </div>
                <div style={{ textAlign: "right", flexShrink: 0 }}>
                  <div style={{ fontSize: 30, fontWeight: 700, color: state.freePasses > 0 ? "#c8a96e" : "#333" }}>{state.freePasses}</div>
                  <div style={{ fontSize: 10, color: "#444" }}>left</div>
                </div>
              </div>
              <div style={{ display: "flex", gap: 6, marginBottom: 14 }}>
                {[0,1,2].map(i => (
                  <div key={i} style={{ flex: 1, height: 7, borderRadius: 4, background: i < state.freePasses ? "#c8a96e" : "rgba(255,255,255,0.07)", transition: "background 0.3s" }} />
                ))}
              </div>
              {passUsedToday ? (
                <div style={{ fontSize: 12, color: "#666", textAlign: "center", padding: "6px 0" }}>✓ Pass used tonight</div>
              ) : (
                <button className="gold-btn" style={{ width: "100%", padding: "9px 0", fontSize: 12 }}
                  disabled={state.freePasses === 0 || onVacationToday}
                  onClick={() => setShowPassConfirm(true)}>
                  {state.freePasses === 0 ? "No passes remaining" : onVacationToday ? "Vacation already active" : "Use a Pass Tonight"}
                </button>
              )}
              {state.passesUsedThisMonth > 0 && (
                <div style={{ fontSize: 11, color: "#3a3a3a", textAlign: "center", marginTop: 8 }}>
                  {state.passesUsedThisMonth} used this month
                </div>
              )}
            </Card>

            {/* Vacation */}
            <Card style={{ marginTop: 14 }}>
              <div style={{ fontSize: 14, color: "#e8e0d0", marginBottom: 4 }}>🏖️ Vacation Mode</div>
              <div style={{ fontSize: 11, color: "#555", lineHeight: 1.6, marginBottom: 14 }}>
                Set a date range to freeze your streak for a whole trip. Does not consume Free Passes.
              </div>
              {state.vacation?.active ? (
                <>
                  <div style={{ background: "rgba(80,130,255,0.07)", border: "1px solid rgba(80,130,255,0.16)", borderRadius: 8, padding: "12px 14px", marginBottom: 12 }}>
                    <div style={{ fontSize: 11, color: onVacationToday ? "#7aabff" : "#555", marginBottom: 6 }}>
                      {onVacationToday ? "🟢 Active now" : new Date(state.vacation.start + "T00:00:00") > new Date() ? "⏳ Scheduled" : "✓ Complete"}
                    </div>
                    <div style={{ fontSize: 13, color: "#e8e0d0" }}>
                      {state.vacation.start} → {state.vacation.end}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button className="ghost-btn" style={{ flex: 1 }} onClick={cancelVacation}>Cancel</button>
                    <button className="gold-btn" style={{ flex: 1 }}
                      onClick={() => { setVacDraft({ start: state.vacation.start, end: state.vacation.end }); setShowVacModal(true); }}>
                      Edit Dates
                    </button>
                  </div>
                </>
              ) : (
                <button className="gold-btn" style={{ width: "100%", padding: "9px 0", fontSize: 12 }}
                  onClick={() => { setVacDraft({ start: "", end: "" }); setShowVacModal(true); }}>
                  Set Vacation Dates
                </button>
              )}
            </Card>

            {/* Shields */}
            <Card style={{ marginTop: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <div style={{ fontSize: 14, color: "#e8e0d0" }}>🛡️ Streak Shields</div>
                <div style={{ fontSize: 13, color: "#888" }}>{state.shields} / 3</div>
              </div>
              <div style={{ fontSize: 11, color: "#555", lineHeight: 1.6, marginBottom: 12 }}>
                Auto-consume on a missed night. Earn one at every 7-day streak milestone.
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                {[0,1,2].map(i => (
                  <div key={i} style={{ flex: 1, height: 7, borderRadius: 4, background: i < state.shields ? "#e8e0d0" : "rgba(255,255,255,0.07)", transition: "background 0.3s" }} />
                ))}
              </div>
            </Card>

            {/* Multiplier ladder */}
            <Card style={{ marginTop: 14 }}>
              <div style={{ fontSize: 11, color: "#555", letterSpacing: 2.5, textTransform: "uppercase", marginBottom: 12 }}>Streak Multipliers</div>
              {[{ days: 3, bonus: "1.25× XP" }, { days: 7, bonus: "1.5× XP + 🛡️" }, { days: 14, bonus: "1.75× XP" }, { days: 30, bonus: "2× XP" }].map(r => (
                <div key={r.days} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                  <div style={{ fontSize: 12, color: state.streak >= r.days ? "#c8a96e" : "#3a3a3a" }}>
                    {state.streak >= r.days ? "✓ " : ""}{r.days}-day streak
                  </div>
                  <div style={{ fontSize: 12, color: state.streak >= r.days ? "#c8a96e" : "#2a2a2a" }}>{r.bonus}</div>
                </div>
              ))}
            </Card>
          </div>
        )}

        {/* ── History ── */}
        {tab === "log" && (
          <div style={{ padding: "20px 16px" }}>
            <div style={{ fontSize: 11, color: "#555", letterSpacing: 2, textTransform: "uppercase", marginBottom: 14 }}>Recent Activity</div>
            {state.log.length === 0 && (
              <div style={{ textAlign: "center", color: "#444", padding: 32, fontSize: 13 }}>No history yet. Complete your first quest tonight!</div>
            )}
            {state.log.map((entry, i) => {
              const h = HABITS.find(h => h.id === entry.habit);
              return (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 0", borderBottom: "1px solid rgba(255,255,255,0.04)" }}>
                  <div style={{ fontSize: 20 }}>{h?.icon}</div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13, color: "#e8e0d0" }}>{h?.label}</div>
                    <div style={{ fontSize: 11, color: "#555" }}>{entry.date}</div>
                  </div>
                  <div style={{ fontSize: 13, color: "#c8a96e" }}>+{entry.xp} XP</div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
