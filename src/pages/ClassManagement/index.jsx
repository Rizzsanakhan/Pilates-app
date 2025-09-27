import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { apiClient } from '../../services/apiClient';

// Time range constants (could be configurable later)
const DAY_START_HOUR = 6;   // 6 AM
const DAY_END_HOUR = 21;    // 9 PM
const PIXELS_PER_HOUR = 60; // vertical scale

function startOfWeek(date) {
  const d = new Date(date);
  const day = d.getDay(); // 0 Sun
  const diff = d.getDate() - day; // start Sunday
  const s = new Date(d.setDate(diff));
  s.setHours(0,0,0,0);
  return s;
}

function addDays(date, n) { const d = new Date(date); d.setDate(d.getDate() + n); return d; }
function formatDayLabel(date) { return date.toLocaleDateString(undefined, { weekday: 'short', month: 'numeric', day: 'numeric' }); }
function formatTimeLabel(h) { const d = new Date(); d.setHours(h,0,0,0); return d.toLocaleTimeString([], { hour: 'numeric' }); }
function toDateTime(str) { const d = new Date(str); return isNaN(d) ? null : d; }

// Compute week date range params for backend (assuming it may accept startDate/endDate)
function buildQueryRange(weekStart) {
  const startISO = new Date(weekStart).toISOString();
  const endISO = new Date(addDays(weekStart,7) - 1).toISOString();
  return { startDate: startISO, endDate: endISO };
}

// Basic overlap layout algorithm: For each day, sort events by start; build columns for overlapping sets.
function computeLayout(classes) {
  return classes.map(cls => ({ ...cls, _layout: { col: 0, colSpan: 1, totalCols: 1 } }));
}

// Refined overlap (per day) generating column index & total columns for each overlapping group.
function layoutDay(classesForDay) {
  // Sort by start then duration
  const events = classesForDay.slice().sort((a,b) => new Date(a.startTime) - new Date(b.startTime) || (new Date(b.endTime) - new Date(a.endTime)));
  const active = [];
  let groups = [];
  events.forEach(ev => {
    const evStart = new Date(ev.startTime).getTime();
    // Remove finished from active
    for (let i=active.length-1;i>=0;i--) {
      if (new Date(active[i].endTime).getTime() <= evStart) active.splice(i,1);
    }
    // Find lowest unused column
    const usedCols = new Set(active.map(a => a._col));
    let col = 0; while (usedCols.has(col)) col++;
    ev._col = col;
    active.push(ev);
  });
  // Determine total columns sharing overlap windows
  // Simple approach: max column index +1 for the day applied to all; refine by overlapping clusters
  const maxCol = events.reduce((m,e) => Math.max(m, e._col), 0) + 1;
  // Optional cluster refine omitted for simplicity first pass
  events.forEach(e => { e._totalCols = maxCol; });
  return events;
}

function distributeLayoutByDay(classList) {
  const byDay = {};
  classList.forEach(c => {
    const d = new Date(c.startTime); if (isNaN(d)) return;
    const key = d.toDateString();
    (byDay[key] ||= []).push(c);
  });
  const laidOut = [];
  Object.values(byDay).forEach(dayEvents => {
    laidOut.push(...layoutDay(dayEvents));
  });
  return laidOut;
}

export function ClassManagementPage() {
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showClassModal, setShowClassModal] = useState(false);
  const [flash, setFlash] = useState(null);
  const [selectedClass, setSelectedClass] = useState(null);

  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart]);

  const loadClasses = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const { startDate, endDate } = buildQueryRange(weekStart);
      const queryParams = new URLSearchParams({ startDate, endDate });
      let res;
      try { res = await apiClient.get(`/api/v1/classes?${queryParams.toString()}`); } catch (e) {
        if (e.status === 404) res = await apiClient.get(`/api/classes?${queryParams.toString()}`); else throw e;
      }
      const payload = res?.data || res;
      const list = payload.classes || payload.data?.classes || payload || [];
      // Expect each class to have startTime, endTime (ISO), type (group/pt), name/title, trainerName, capacity, enrolledCount
      const normalized = list.map(c => ({
        id: c.id,
        name: c.name || c.title || 'Class',
        startTime: c.startTime || c.start || c.scheduledStart || c.datetimeStart || c.start_date || c.start || c.begin,
        endTime: c.endTime || c.end || c.scheduledEnd || c.datetimeEnd || c.end_date || c.finish,
        trainer: c.trainerName || c.trainer || (c.trainerInfo?.name) || 'Trainer',
        capacity: c.capacity ?? c.maxCapacity ?? 0,
        enrolled: c.enrolledCount ?? c.currentEnrollment ?? 0,
        type: (c.type || c.classType || '').toLowerCase() === 'pt' ? 'pt' : ((c.type || c.classType || 'group').toLowerCase()),
        raw: c
      })).filter(c => c.startTime && c.endTime);
      const laidOut = distributeLayoutByDay(normalized);
      setClasses(laidOut);
    } catch (e) {
      setError(e);
    } finally { setLoading(false); }
  }, [weekStart]);

  useEffect(() => { loadClasses(); }, [loadClasses]);

  const goPrevWeek = () => setWeekStart(s => addDays(s, -7));
  const goNextWeek = () => setWeekStart(s => addDays(s, 7));
  const goThisWeek = () => setWeekStart(startOfWeek(new Date()));

  // Derived map dayKey -> classes
  const classesByDay = useMemo(() => {
    const map = {}; weekDays.forEach(d => map[d.toDateString()] = []);
    classes.forEach(c => { const key = new Date(c.startTime).toDateString(); if (map[key]) map[key].push(c); });
    return map;
  }, [classes, weekDays]);

  const hours = useMemo(() => Array.from({ length: DAY_END_HOUR - DAY_START_HOUR + 1 }, (_, i) => DAY_START_HOUR + i), []);

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-800 tracking-tight">Classes</h1>
          <p className="text-sm text-gray-500">Create and schedule classes; manage capacity.</p>
        </div>
        <button onClick={() => setShowClassModal(true)} className="px-4 py-2 text-sm font-medium bg-indigo-600 text-white rounded hover:bg-indigo-500">Add New Class</button>
      </header>

      <section className="bg-white border border-gray-200 rounded-lg p-4 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-4">
          <div className="flex items-center gap-2">
            <button onClick={goPrevWeek} className="px-2 py-1 text-xs border rounded hover:bg-gray-50">Prev</button>
            <button onClick={goThisWeek} className="px-2 py-1 text-xs border rounded hover:bg-gray-50">Today</button>
            <button onClick={goNextWeek} className="px-2 py-1 text-xs border rounded hover:bg-gray-50">Next</button>
          </div>
          <div className="text-xs text-gray-600 font-medium">Week of {weekStart.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</div>
          <div className="ml-auto flex items-center gap-2 text-[11px] text-gray-500">
            <span className="inline-flex items-center gap-1"><span className="w-3 h-3 rounded bg-indigo-300" /> Group</span>
            <span className="inline-flex items-center gap-1"><span className="w-3 h-3 rounded bg-emerald-300" /> PT</span>
          </div>
          <button onClick={loadClasses} disabled={loading} className="px-2 py-1 text-xs border rounded hover:bg-gray-50 disabled:opacity-50">{loading ? 'Loading…' : 'Refresh'}</button>
        </div>

        <div className="relative overflow-hidden border border-gray-200 rounded">
          <div className="grid" style={{ gridTemplateColumns: `60px repeat(7, 1fr)` }}>
            {/* Day headers */}
            <div className="bg-gray-50 border-b border-r p-2 text-[11px] text-gray-500 font-medium flex items-end">Time</div>
            {weekDays.map(d => (
              <div key={d.toISOString()} className="bg-gray-50 border-b border-r p-2 text-[11px] text-gray-700 font-medium text-center">
                {formatDayLabel(d)}
              </div>
            ))}
          </div>
          <div className="relative" style={{ height: (DAY_END_HOUR - DAY_START_HOUR) * PIXELS_PER_HOUR }}>
            {/* Time grid lines */}
            <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `60px repeat(7, 1fr)` }}>
              {/* Time labels column */}
              <div className="relative border-r">
                {hours.map(h => (
                  <div key={h} className="absolute left-0 w-full text-[10px] text-gray-400" style={{ top: (h - DAY_START_HOUR) * PIXELS_PER_HOUR - 6 }}>
                    {formatTimeLabel(h)}
                  </div>
                ))}
              </div>
              {weekDays.map(d => (
                <div key={d.toISOString()} className="relative border-r">
                  {/* Hour lines */}
                  {hours.map(h => (
                    <div key={h} className="absolute left-0 right-0 border-t border-gray-100" style={{ top: (h - DAY_START_HOUR) * PIXELS_PER_HOUR }} />
                  ))}
                </div>
              ))}
            </div>
            {/* Class blocks */}
            <div className="absolute inset-0 grid pointer-events-none" style={{ gridTemplateColumns: `60px repeat(7, 1fr)` }}>
              <div />
              {weekDays.map(day => {
                const key = day.toDateString();
                const dayClasses = (classesByDay[key] || []).sort((a,b) => new Date(a.startTime) - new Date(b.startTime));
                return (
                  <div key={day.toISOString()} className="relative">
                    {dayClasses.map(cls => {
                      const start = new Date(cls.startTime);
                      const end = new Date(cls.endTime);
                      const startMinutes = (start.getHours() + start.getMinutes()/60) - DAY_START_HOUR;
                      const durationHours = (end - start) / (1000*60*60);
                      if (startMinutes < 0 || end.getHours() > DAY_END_HOUR+1) return null; // outside range (rough guard)
                      const top = startMinutes * PIXELS_PER_HOUR;
                      const height = Math.max(PIXELS_PER_HOUR * durationHours - 4, 28);
                      const totalCols = cls._totalCols || 1;
                      const colIndex = cls._col || 0;
                      const widthPct = (100 / totalCols);
                      const leftPct = widthPct * colIndex;
                      const isPT = cls.type === 'pt' || cls.type === 'personal' || cls.type === 'private';
                      return (
                        <div
                          key={cls.id}
                          className={`absolute rounded border text-[10px] leading-tight px-1.5 py-1 shadow-sm overflow-hidden pointer-events-auto hover:ring-2 hover:ring-offset-2 transition ${isPT ? 'bg-emerald-200/70 border-emerald-300 hover:ring-emerald-400' : 'bg-indigo-200/70 border-indigo-300 hover:ring-indigo-400'}`}
                          style={{ top, height, left: `${leftPct}%`, width: `${widthPct}%` }}
                          onClick={() => { setSelectedClass(cls); setShowClassModal(true); }}
                          title={`${cls.name} – ${cls.trainer}`}
                        >
                          <div className="font-medium truncate">{cls.name}</div>
                          <div className="truncate text-gray-700">{cls.trainer}</div>
                          <div className="text-[9px] mt-0.5 flex justify-between gap-1 text-gray-600">
                            <span>{start.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>
                            <span>{cls.enrolled}/{cls.capacity}</span>
                          </div>
                          <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-white/30">
                            <div className={`h-full ${isPT ? 'bg-emerald-600/60' : 'bg-indigo-600/60'}`} style={{ width: `${cls.capacity ? Math.min(100, (cls.enrolled/cls.capacity)*100) : 0}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
          {loading && (
            <div className="absolute inset-0 bg-white/60 backdrop-blur-[1px] flex items-center justify-center text-xs text-gray-600">Loading schedule…</div>
          )}
          {error && !loading && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs text-red-600 bg-white/80">
              <span>Failed to load classes</span>
              <button onClick={loadClasses} className="px-2 py-1 border rounded bg-red-50 hover:bg-red-100">Retry</button>
            </div>
          )}
        </div>
      </section>
      {flash && (
        <div className="p-3 text-xs bg-green-50 border border-green-200 text-green-700 rounded flex justify-between items-center">
          <span>{flash}</span>
          <button onClick={() => setFlash(null)} className="underline">Dismiss</button>
        </div>
      )}

      <section className="grid md:grid-cols-2 gap-6">
        <div className="bg-white border border-gray-200 rounded-lg p-4 shadow-sm">
          <h3 className="text-sm font-medium text-gray-700 mb-2">Shift Capacity</h3>
          <div className="text-xs text-gray-500 italic">Shift metrics placeholder</div>
        </div>
        <div className="bg-white border border-gray-200 rounded-lg p-4 shadow-sm">
          <h3 className="text-sm font-medium text-gray-700 mb-2">Selected Class</h3>
          <div className="text-xs text-gray-500 italic">Class detail panel placeholder</div>
        </div>
      </section>
      {showClassModal && (
        <AddEditClassModal
          onClose={() => setShowClassModal(false)}
          onSuccess={(saved) => {
            setShowClassModal(false);
            if (selectedClass) {
              setFlash(`Class "${saved.name || selectedClass.name}" updated.`);
            } else {
              setFlash(`Class "${saved.name}" created.`);
            }
            setSelectedClass(null);
            loadClasses();
          }}
          onCancelled={() => { setSelectedClass(null); }}
          defaultDate={weekStart}
          classData={selectedClass && {
            id: selectedClass.id,
            name: selectedClass.name,
            startTime: selectedClass.startTime,
            endTime: selectedClass.endTime,
            type: selectedClass.type,
            capacity: selectedClass.capacity,
            trainerId: selectedClass.raw?.trainerId || selectedClass.trainerId || selectedClass.raw?.trainer_id
          }}
        />
      )}
    </div>
  );
}

export default ClassManagementPage;

function AddEditClassModal({ onClose, onSuccess, onCancelled, classData, defaultDate }) {
  const isEdit = !!classData;
  // Form state
  const [name, setName] = useState(classData?.name || '');
  const [date, setDate] = useState(() => {
    if (classData?.startTime) return new Date(classData.startTime).toISOString().slice(0,10);
    const base = new Date(defaultDate || new Date());
    return base.toISOString().slice(0,10);
  });
  const [startTime, setStartTime] = useState(() => {
    if (classData?.startTime) return new Date(classData.startTime).toISOString().slice(11,16);
    return '09:00';
  });
  const [endTime, setEndTime] = useState(() => {
    if (classData?.endTime) return new Date(classData.endTime).toISOString().slice(11,16);
    return '10:00';
  });
  const [type, setType] = useState(classData?.type || 'group');
  const [capacity, setCapacity] = useState(classData?.capacity || 8);
  const [trainerId, setTrainerId] = useState(classData?.trainerId || '');
  const [trainers, setTrainers] = useState([]);
  const [loadingTrainers, setLoadingTrainers] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Load trainers
  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoadingTrainers(true);
      try {
        let res;
        try { res = await apiClient.get('/api/v1/trainers'); } catch (e) { if (e.status === 404) res = await apiClient.get('/api/trainers'); else throw e; }
        const payload = res?.data || res;
        const list = payload.trainers || payload.data?.trainers || payload || [];
        if (!cancelled) setTrainers(list.map(t => ({ id: t.id, name: t.name || t.fullName || t.email || 'Trainer' })));
      } catch (e) {
        if (!cancelled) setTrainers([]);
      } finally { if (!cancelled) setLoadingTrainers(false); }
    }
    load();
    return () => { cancelled = true; };
  }, []);

  const validate = () => {
    if (!name.trim()) return 'Name is required';
    if (!date) return 'Date is required';
    if (!startTime || !endTime) return 'Start and end times are required';
    if (endTime <= startTime) return 'End time must be after start time';
    if (!trainerId) return 'Trainer is required';
    if (capacity <= 0) return 'Capacity must be positive';
    return null;
  };

  const buildISO = (dStr, tStr) => {
    // Combine date (YYYY-MM-DD) and time (HH:MM) into ISO in local timezone
    const [year, month, day] = dStr.split('-').map(Number);
    const [hour, minute] = tStr.split(':').map(Number);
    const dt = new Date(year, month - 1, day, hour, minute, 0, 0);
    return dt.toISOString();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const err = validate();
    if (err) { setSubmitError(err); return; }
    setSubmitting(true); setSubmitError(null);
    try {
      const payload = {
        name: name.trim(),
        startTime: buildISO(date, startTime),
        endTime: buildISO(date, endTime),
        type: type,
        trainerId,
        capacity: Number(capacity)
      };
      let res;
      if (isEdit) {
        try { res = await apiClient.put(`/api/v1/classes/${classData.id}`, payload); } catch (e) { if (e.status === 404) res = await apiClient.put(`/api/classes/${classData.id}`, payload); else throw e; }
      } else {
        try { res = await apiClient.post('/api/v1/classes', payload); } catch (e) { if (e.status === 404) res = await apiClient.post('/api/classes', payload); else throw e; }
      }
      const created = res?.data || res;
      onSuccess(created);
    } catch (e) {
      let msg = e?.payload?.error || e.message || 'Failed to save class';
      setSubmitError(msg);
    } finally { setSubmitting(false); }
  };

  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-start md:items-center justify-center p-4 bg-black/40" role="dialog" aria-modal="true">
      <div className="bg-white w-full max-w-lg rounded-lg shadow-lg border border-gray-200 overflow-hidden">
        <div className="px-5 py-3 border-b bg-gray-50 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-700">{isEdit ? 'Edit Class' : 'Add New Class'}</h3>
          <button onClick={() => { onCancelled?.(); onClose(); }} className="text-gray-500 hover:text-gray-700 text-sm">✕</button>
        </div>
        <form onSubmit={handleSubmit} className="px-5 py-5 space-y-5">
          {submitError && <div className="p-2 text-xs bg-red-50 border border-red-200 text-red-700 rounded">{submitError}</div>}
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-gray-600">Name<span className="text-red-500">*</span></label>
              <input value={name} onChange={e => setName(e.target.value)} className="w-full px-3 py-2 text-xs border rounded focus:outline-none focus:ring-2 focus:ring-indigo-500/40" placeholder="Reformer Flow" />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-gray-600">Type<span className="text-red-500">*</span></label>
              <select value={type} onChange={e => setType(e.target.value)} className="w-full px-3 py-2 text-xs border rounded focus:outline-none focus:ring-2 focus:ring-indigo-500/40">
                <option value="group">Group</option>
                <option value="pt">PT</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-gray-600">Date<span className="text-red-500">*</span></label>
              <input type="date" value={date} onChange={e => setDate(e.target.value)} className="w-full px-3 py-2 text-xs border rounded focus:outline-none focus:ring-2 focus:ring-indigo-500/40" />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-gray-600">Capacity<span className="text-red-500">*</span></label>
              <input type="number" min={1} value={capacity} onChange={e => setCapacity(e.target.value)} className="w-full px-3 py-2 text-xs border rounded focus:outline-none focus:ring-2 focus:ring-indigo-500/40" />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-gray-600">Start Time<span className="text-red-500">*</span></label>
              <input type="time" value={startTime} onChange={e => setStartTime(e.target.value)} className="w-full px-3 py-2 text-xs border rounded focus:outline-none focus:ring-2 focus:ring-indigo-500/40" />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-gray-600">End Time<span className="text-red-500">*</span></label>
              <input type="time" value={endTime} onChange={e => setEndTime(e.target.value)} className="w-full px-3 py-2 text-xs border rounded focus:outline-none focus:ring-2 focus:ring-indigo-500/40" />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <label className="block text-[11px] font-medium text-gray-600">Trainer<span className="text-red-500">*</span></label>
              <select value={trainerId} onChange={e => setTrainerId(e.target.value)} className="w-full px-3 py-2 text-xs border rounded focus:outline-none focus:ring-2 focus:ring-indigo-500/40">
                <option value="">{loadingTrainers ? 'Loading trainers…' : 'Select trainer'}</option>
                {trainers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            <button type="button" onClick={() => { onCancelled?.(); onClose(); }} className="px-3 py-2 text-xs border rounded bg-white hover:bg-gray-50" disabled={submitting}>Cancel</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 text-xs font-medium rounded text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50">{submitting ? (isEdit ? 'Saving…' : 'Creating…') : (isEdit ? 'Save Changes' : 'Create Class')}</button>
          </div>
        </form>
        <div className="px-5 pb-4 -mt-2 text-[10px] text-gray-400 flex justify-between">
          <span>ESC to close</span>
        </div>
      </div>
    </div>
  );
}
