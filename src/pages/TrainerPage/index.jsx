import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { apiClient } from '../../services/apiClient';

// Reuse core schedule constants
const DAY_START_HOUR = 6;
const DAY_END_HOUR = 21;
const PIXELS_PER_HOUR = 60;

function startOfWeek(date) {
  const d = new Date(date);
  const diff = d.getDate() - d.getDay(); // Sunday start
  const s = new Date(d.setDate(diff));
  s.setHours(0,0,0,0); return s;
}
function addDays(date, n) { const d = new Date(date); d.setDate(d.getDate()+n); return d; }
function formatDayLabel(date) { return date.toLocaleDateString(undefined, { weekday: 'short', month: 'numeric', day: 'numeric' }); }
function formatTimeLabel(h) { const d = new Date(); d.setHours(h,0,0,0); return d.toLocaleTimeString([], { hour: 'numeric' }); }

function layoutDay(classesForDay) {
  const events = classesForDay.slice().sort((a,b) => new Date(a.startTime)-new Date(b.startTime) || (new Date(b.endTime)-new Date(a.endTime)) );
  const active = [];
  events.forEach(ev => {
    const evStart = new Date(ev.startTime).getTime();
    for (let i=active.length-1;i>=0;i--) { if (new Date(active[i].endTime).getTime() <= evStart) active.splice(i,1); }
    const usedCols = new Set(active.map(a => a._col));
    let col=0; while (usedCols.has(col)) col++;
    ev._col = col; active.push(ev);
  });
  const maxCol = events.reduce((m,e)=>Math.max(m,e._col),0)+1;
  events.forEach(e => e._totalCols = maxCol);
  return events;
}
function distributeLayoutByDay(list) {
  const byDay = {}; list.forEach(c => { const d = new Date(c.startTime); if (isNaN(d)) return; const k = d.toDateString(); (byDay[k] ||= []).push(c); });
  const out = []; Object.values(byDay).forEach(dayEvents => out.push(...layoutDay(dayEvents))); return out;
}

export function TrainerPage() {
  const { user, loading: authLoading } = useAuth();
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [activeClass, setActiveClass] = useState(null);
  const [showAttendanceModal, setShowAttendanceModal] = useState(false);
  const [flash, setFlash] = useState(null);

  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart]);
  const hours = useMemo(() => Array.from({ length: DAY_END_HOUR - DAY_START_HOUR + 1 }, (_, i) => DAY_START_HOUR + i), []);

  const loadTrainerClasses = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true); setError(null);
    try {
      const startDate = new Date(weekStart).toISOString();
      const endDate = new Date(addDays(weekStart,7) - 1).toISOString();
      const params = new URLSearchParams({ startDate, endDate });
      let res;
      try { res = await apiClient.get(`/api/v1/trainers/${user.id}/classes?${params.toString()}`); } catch (e) {
        if (e.status === 404) res = await apiClient.get(`/api/trainers/${user.id}/classes?${params.toString()}`); else throw e;
      }
      const payload = res?.data || res;
      const list = payload.classes || payload.data?.classes || payload || [];
      const normalized = list.map(c => ({
        id: c.id,
        name: c.name || c.title || 'Class',
        startTime: c.startTime || c.start || c.scheduledStart || c.datetimeStart || c.start_date || c.begin,
        endTime: c.endTime || c.end || c.scheduledEnd || c.datetimeEnd || c.end_date || c.finish,
        capacity: c.capacity ?? c.maxCapacity ?? 0,
        enrolled: c.enrolledCount ?? c.currentEnrollment ?? 0,
        type: (c.type || c.classType || '').toLowerCase() === 'pt' ? 'pt' : ((c.type || c.classType || 'group').toLowerCase()),
      })).filter(c => c.startTime && c.endTime);
      const laidOut = distributeLayoutByDay(normalized);
      setClasses(laidOut);
    } catch (e) {
      setError(e);
    } finally { setLoading(false); }
  }, [user, weekStart]);

  useEffect(() => { if (user?.id) loadTrainerClasses(); }, [user, loadTrainerClasses]);

  const goPrevWeek = () => setWeekStart(s => addDays(s, -7));
  const goNextWeek = () => setWeekStart(s => addDays(s, 7));
  const goThisWeek = () => setWeekStart(startOfWeek(new Date()));

  const classesByDay = useMemo(() => {
    const m = {}; weekDays.forEach(d => m[d.toDateString()] = []);
    classes.forEach(c => { const k = new Date(c.startTime).toDateString(); if (m[k]) m[k].push(c); });
    return m;
  }, [classes, weekDays]);

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-800 tracking-tight">Trainer Schedule</h1>
          <p className="text-sm text-gray-500">Weekly view of your assigned classes.</p>
        </div>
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
          <button onClick={loadTrainerClasses} disabled={loading || authLoading || !user} className="px-2 py-1 text-xs border rounded hover:bg-gray-50 disabled:opacity-50">{loading ? 'Loading…' : 'Refresh'}</button>
        </div>
        <div className="relative overflow-hidden border border-gray-200 rounded">
          <div className="grid" style={{ gridTemplateColumns: `60px repeat(7, 1fr)` }}>
            <div className="bg-gray-50 border-b border-r p-2 text-[11px] text-gray-500 font-medium flex items-end">Time</div>
            {weekDays.map(d => (
              <div key={d.toISOString()} className="bg-gray-50 border-b border-r p-2 text-[11px] text-gray-700 font-medium text-center">{formatDayLabel(d)}</div>
            ))}
          </div>
          <div className="relative" style={{ height: (DAY_END_HOUR - DAY_START_HOUR) * PIXELS_PER_HOUR }}>
            <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `60px repeat(7, 1fr)` }}>
              <div className="relative border-r">
                {hours.map(h => (
                  <div key={h} className="absolute left-0 w-full text-[10px] text-gray-400" style={{ top: (h - DAY_START_HOUR) * PIXELS_PER_HOUR - 6 }}>{formatTimeLabel(h)}</div>
                ))}
              </div>
              {weekDays.map(d => (
                <div key={d.toISOString()} className="relative border-r">
                  {hours.map(h => (
                    <div key={h} className="absolute left-0 right-0 border-t border-gray-100" style={{ top: (h - DAY_START_HOUR) * PIXELS_PER_HOUR }} />
                  ))}
                </div>
              ))}
            </div>
            <div className="absolute inset-0 grid pointer-events-none" style={{ gridTemplateColumns: `60px repeat(7, 1fr)` }}>
              <div />
              {weekDays.map(day => {
                const key = day.toDateString();
                const dayClasses = (classesByDay[key] || []).sort((a,b) => new Date(a.startTime)-new Date(b.startTime));
                return (
                  <div key={day.toISOString()} className="relative">
                    {dayClasses.map(cls => {
                      const start = new Date(cls.startTime);
                      const end = new Date(cls.endTime);
                      const startMinutes = (start.getHours() + start.getMinutes()/60) - DAY_START_HOUR;
                      const durationHours = (end - start) / (1000*60*60);
                      if (startMinutes < 0 || end.getHours() > DAY_END_HOUR + 1) return null;
                      const top = startMinutes * PIXELS_PER_HOUR;
                      const height = Math.max(PIXELS_PER_HOUR * durationHours - 4, 28);
                      const totalCols = cls._totalCols || 1;
                      const colIndex = cls._col || 0;
                      const widthPct = (100 / totalCols);
                      const leftPct = widthPct * colIndex;
                      const isPT = cls.type === 'pt';
                      return (
                        <div onClick={() => { setActiveClass(cls); setShowAttendanceModal(true); }} key={cls.id} className={`absolute rounded border text-[10px] leading-tight px-1.5 py-1 shadow-sm overflow-hidden pointer-events-auto cursor-pointer hover:ring-2 hover:ring-offset-2 ${isPT ? 'bg-emerald-200/70 border-emerald-300 hover:ring-emerald-400' : 'bg-indigo-200/70 border-indigo-300 hover:ring-indigo-400'}`} style={{ top, height, left: `${leftPct}%`, width: `${widthPct}%` }}>
                          <div className="font-medium truncate">{cls.name}</div>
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
              <button onClick={loadTrainerClasses} className="px-2 py-1 border rounded bg-red-50 hover:bg-red-100">Retry</button>
            </div>
          )}
          {!authLoading && !user && (
            <div className="absolute inset-0 flex items-center justify-center text-xs text-gray-600 bg-white/80">No trainer context.</div>
          )}
        </div>
      </section>
      <section className="bg-white border border-gray-200 rounded-lg p-4 shadow-sm">
        <h2 className="text-sm font-medium text-gray-700 mb-2">Attendance Marking</h2>
        <div className="text-xs text-gray-500 italic">Click a class block to mark attendance.</div>
      </section>
      {flash && (
        <div className="p-3 text-xs bg-green-50 border border-green-200 text-green-700 rounded flex justify-between items-center">
          <span>{flash}</span>
          <button onClick={() => setFlash(null)} className="underline">Dismiss</button>
        </div>
      )}
      {showAttendanceModal && activeClass && (
        <AttendanceModal
          classInfo={activeClass}
            onClose={() => { setShowAttendanceModal(false); setActiveClass(null); }}
            onSaved={(updated) => {
              setShowAttendanceModal(false); setActiveClass(null); setFlash('Attendance saved');
              // Optionally refresh counts if API returns updated enrollment/attendance summary
              loadTrainerClasses();
            }}
        />
      )}
    </div>
  );
}

export default TrainerPage;

function AttendanceModal({ classInfo, onClose, onSaved }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [students, setStudents] = useState([]); // {id, name, present}
  const [initialAttendance, setInitialAttendance] = useState({});

  // Load class details (enrollments + existing attendance)
  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true); setError(null);
      try {
        let res;
        try { res = await apiClient.get(`/api/v1/classes/${classInfo.id}`); } catch (e) { if (e.status === 404) res = await apiClient.get(`/api/classes/${classInfo.id}`); else throw e; }
        const payload = res?.data || res;
        const cls = payload.data || payload.class || payload;
        const enrollments = cls.enrollments || cls.enrolledClients || cls.students || [];
        // Try to fetch attendance records (optional)
        let attendance = [];
        try {
          let attRes;
            try { attRes = await apiClient.get(`/api/v1/classes/${classInfo.id}/attendance`); } catch (e2) { if (e2.status === 404) attRes = await apiClient.get(`/api/classes/${classInfo.id}/attendance`); else throw e2; }
            const attPayload = attRes?.data || attRes;
            attendance = attPayload.data?.records || attPayload.records || attPayload.attendance || [];
        } catch { /* ignore if not available */ }
        const attendanceMap = {}; attendance.forEach(r => { if (r.clientId != null) attendanceMap[r.clientId] = r.present === true || r.status === 'present'; });
        const list = enrollments.map(en => ({
          id: en.clientId || en.id || en.client_id,
          name: en.clientName || en.name || `${en.firstName || ''} ${en.lastName || ''}`.trim() || 'Client',
          present: attendanceMap[en.clientId || en.id || en.client_id] || false
        })).filter(s => s.id != null);
        if (!cancelled) {
          setStudents(list);
          setInitialAttendance(Object.fromEntries(list.map(s => [s.id, s.present])));
        }
      } catch (e) {
        if (!cancelled) setError(e);
      } finally { if (!cancelled) setLoading(false); }
    }
    load();
    return () => { cancelled = true; };
  }, [classInfo.id]);

  const toggle = (id) => {
    setStudents(students => students.map(s => s.id === id ? { ...s, present: !s.present } : s));
  };

  const handleSave = async () => {
    setSaving(true); setError(null);
    try {
      // Determine records to send; send all for simplicity
      const attendanceRecords = students.map(s => ({ clientId: s.id, present: s.present }));
      try {
        await apiClient.post(`/api/v1/classes/${classInfo.id}/attendance/bulk`, { attendanceRecords });
      } catch (e) {
        if (e.status === 404) await apiClient.post(`/api/classes/${classInfo.id}/attendance/bulk`, { attendanceRecords }); else throw e;
      }
      onSaved({});
    } catch (e) {
      setError(e);
    } finally { setSaving(false); }
  };

  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-start md:items-center justify-center p-4 bg-black/40" role="dialog" aria-modal="true">
      <div className="bg-white w-full max-w-lg rounded-lg shadow-lg border border-gray-200 flex flex-col max-h-full">
        <div className="px-5 py-3 border-b bg-gray-50 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-700">Attendance – {classInfo.name}</h3>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700 text-sm">✕</button>
        </div>
        <div className="px-5 py-4 overflow-y-auto space-y-4">
          {loading && <div className="text-xs text-gray-600">Loading enrollment…</div>}
          {error && !loading && <div className="text-xs text-red-600">Failed to load attendance data</div>}
          {!loading && !error && students.length === 0 && (
            <div className="text-xs text-gray-500 italic">No enrolled clients.</div>
          )}
          {!loading && !error && students.length > 0 && (
            <ul className="divide-y border rounded">
              {students.map(s => (
                <li key={s.id} className="flex items-center justify-between px-3 py-2 text-xs">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={s.present} onChange={() => toggle(s.id)} className="rounded" />
                    <span className="text-gray-700">{s.name}</span>
                  </label>
                  <span className={`px-1.5 py-0.5 rounded text-[10px] ${s.present ? 'bg-green-100 text-green-700 border border-green-200' : 'bg-gray-100 text-gray-600 border border-gray-200'}`}>{s.present ? 'Present' : 'Absent'}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="px-5 pb-4 pt-2 flex items-center justify-end gap-2 border-t bg-gray-50">
          <button onClick={onClose} className="px-3 py-2 text-xs border rounded bg-white hover:bg-gray-50" disabled={saving}>Cancel</button>
          <button onClick={handleSave} disabled={saving || loading || error} className="px-4 py-2 text-xs font-medium rounded text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50">{saving ? 'Saving…' : 'Save Attendance'}</button>
        </div>
      </div>
    </div>
  );
}
