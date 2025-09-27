import React, { useEffect, useState, useCallback } from 'react';
import { apiClient } from '../../services/apiClient';

export function DashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      // Using /api/v1 prefix per user request specifics
      const res = await apiClient.get('/api/v1/dashboard/overview');
      setData(res?.data || null);
    } catch (e) {
      setError(e.payload?.error?.message || e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const daily = data?.dailyMetrics;
  const upcoming = data?.upcomingClasses?.today || [];
  const weekUpcoming = data?.upcomingClasses?.thisWeek || [];

  const metricCards = [
    {
      label: 'Attendance Rate',
      value: daily?.attendanceNumbers?.attendanceRate != null ? `${Math.round(daily.attendanceNumbers.attendanceRate * 100)}%` : '--',
      hint: daily ? `${daily.attendanceNumbers?.totalAttended || 0}/${daily.attendanceNumbers?.totalScheduled || 0} attended` : 'Pending'
    },
    {
      label: 'Daily Revenue',
      value: daily?.revenueMetrics?.dailyRevenue != null ? `$${daily.revenueMetrics.dailyRevenue.toFixed(2)}` : '--',
      hint: daily?.revenueMetrics ? `Target ${daily.revenueMetrics.revenueTarget ? `$${daily.revenueMetrics.revenueTarget}` : '-'}` : 'Pending'
    },
    {
      label: 'Active Clients',
      value: daily?.clientMetrics?.activeClients ?? '--',
      hint: daily?.clientMetrics ? `${daily.clientMetrics.newClientsThisMonth || 0} new this month` : 'Pending'
    },
    {
      label: 'Classes Today',
      value: daily?.classMetrics?.classesScheduled ?? '--',
      hint: daily?.classMetrics ? `${daily.classMetrics.classesCompleted || 0} completed` : 'Pending'
    }
  ];

  return (
    <div className="space-y-6">
      <header className="flex items-center gap-4">
        <div>
          <h1 className="text-xl font-semibold text-gray-800 tracking-tight">Dashboard</h1>
          <p className="text-sm text-gray-500">Studio performance overview.</p>
        </div>
        <button
          onClick={load}
          disabled={loading}
          className="ml-auto text-xs px-3 py-1.5 rounded border border-gray-300 bg-white hover:bg-gray-50 disabled:opacity-50"
        >{loading ? 'Refreshing...' : 'Refresh'}</button>
      </header>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-2 rounded">{error}</div>
      )}

      <section className="grid md:grid-cols-2 xl:grid-cols-4 gap-4">
        {metricCards.map(card => (
          <div key={card.label} className="bg-white border border-gray-200 rounded-lg p-4 shadow-sm">
            <div className="text-xs uppercase tracking-wide text-gray-500 mb-1">{card.label}</div>
            <div className="text-lg font-semibold text-gray-800 min-h-[1.5rem]">{loading ? <span className="animate-pulse text-gray-300">----</span> : card.value}</div>
            <div className="text-[10px] text-gray-400 mt-1 min-h-[0.75rem]">{loading ? 'Loading...' : card.hint}</div>
          </div>
        ))}
      </section>

      <section className="grid md:grid-cols-2 gap-6">
        <div className="bg-white border border-gray-200 rounded-lg p-4 shadow-sm flex flex-col">
          <h2 className="text-sm font-medium text-gray-700 mb-2">Upcoming Classes (Today)</h2>
          <div className="flex-1 overflow-y-auto">
            {loading && <div className="text-xs text-gray-400">Loading...</div>}
            {!loading && upcoming.length === 0 && <div className="text-xs text-gray-400 italic">No classes remaining today</div>}
            <ul className="divide-y divide-gray-100">
              {upcoming.map(c => (
                <li key={c.id} className="py-2 flex items-center justify-between text-sm">
                  <div>
                    <div className="font-medium text-gray-700">{c.name}</div>
                    <div className="text-[11px] text-gray-500">{c.startTime} • {c.classType} • {c.currentEnrollment}/{c.maxCapacity}</div>
                  </div>
                  <div className="text-[11px] text-gray-500">{c.trainerName}</div>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="bg-white border border-gray-200 rounded-lg p-4 shadow-sm flex flex-col">
          <h2 className="text-sm font-medium text-gray-700 mb-2">This Week Overview</h2>
          <div className="flex-1 overflow-y-auto">
            {loading && <div className="text-xs text-gray-400">Loading...</div>}
            {!loading && weekUpcoming.length === 0 && <div className="text-xs text-gray-400 italic">No upcoming classes this week</div>}
            <ul className="divide-y divide-gray-100">
              {weekUpcoming.slice(0, 12).map(c => (
                <li key={c.id + '-' + c.date} className="py-2 text-sm flex items-center justify-between">
                  <div>
                    <div className="font-medium text-gray-700">{c.name}</div>
                    <div className="text-[11px] text-gray-500">Day {c.dayOfWeek} • {c.startTime} • {c.currentEnrollment}/{c.maxCapacity}</div>
                  </div>
                  <div className="text-[11px] text-gray-500">{c.trainerName}</div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}

export default DashboardPage;
