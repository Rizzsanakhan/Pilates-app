import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiClient } from '../../services/apiClient';

// Basic relative time helper (could be moved to a shared util later)
function formatRelative(dateStr) {
  if (!dateStr) return '—';
  const date = new Date(dateStr);
  if (isNaN(date)) return '—';
  const now = new Date();
  const diffDays = Math.round((date - now) / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return 'today';
  if (diffDays === 1) return 'tomorrow';
  if (diffDays === -1) return 'yesterday';
  if (diffDays > 1) return `in ${diffDays} days`;
  return `${Math.abs(diffDays)} days ago`;
}

// Decide which search param to use (name vs email) based on user input
function buildSearchParams(rawSearch) {
  const params = {};
  if (!rawSearch) return params;
  const value = rawSearch.trim();
  if (!value) return params;
  if (value.includes('@')) {
    params.email = value.toLowerCase();
  } else {
    params.name = value; // backend supports name partial? (Assumption; adjust if exact only)
  }
  return params;
}

export function ClientManagementPage() {
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(''); // '', 'active', 'inactive'
  const [page, setPage] = useState(1);
  const [limit] = useState(20);
  const [pagination, setPagination] = useState(null); // backend pagination metadata
  const searchDebounceRef = useRef();
  const [showAddModal, setShowAddModal] = useState(false);
  const [flashMessage, setFlashMessage] = useState(null);
  const [selectedClientId, setSelectedClientId] = useState(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  // Build query object for API
  const query = useMemo(() => {
    const q = { page, limit, sortBy: 'name', sortOrder: 'asc' };
    Object.assign(q, buildSearchParams(search));
    if (statusFilter === 'active') q.isActive = true;
    if (statusFilter === 'inactive') q.isActive = false;
    return q;
  }, [page, limit, search, statusFilter]);

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    Object.entries(query).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') params.append(k, v);
    });
    return params.toString();
  }, [query]);

  const fetchClients = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // Attempt /api/v1 first, fallback to /api if 404 (version mismatch safety)
      let data;
      try {
        data = await apiClient.get(`/api/v1/clients?${queryString}`);
      } catch (e) {
        if (e.status === 404) {
          data = await apiClient.get(`/api/clients?${queryString}`); // fallback
        } else throw e;
      }

      // Expect shape: { success, data: { clients, pagination } }
      const payload = data?.data || data; // fallback if wrapper already returns nested data
      setClients(payload.clients || []);
      setPagination(payload.pagination || null);
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }, [queryString]);

  // Debounce search input changes (300ms)
  useEffect(() => {
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => {
      setPage(1); // reset to first page when search changes
      fetchClients();
    }, 300);
    return () => clearTimeout(searchDebounceRef.current);
  }, [search, statusFilter, fetchClients]);

  // Initial load & page changes
  useEffect(() => {
    fetchClients();
  }, [page, fetchClients]);

  const onRetry = () => fetchClients();

  const totalPages = pagination?.totalPages || (pagination?.total ? Math.ceil(pagination.total / limit) : null);

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-800 tracking-tight">Clients</h1>
          <p className="text-sm text-gray-500">Search, enroll, and manage client packages.</p>
        </div>
        <button
          onClick={() => setShowAddModal(true)}
          className="px-4 py-2 text-sm font-medium bg-indigo-600 text-white rounded hover:bg-indigo-500"
        >
          Add Client
        </button>
      </header>

      {flashMessage && (
        <div className="p-3 text-sm rounded bg-green-50 border border-green-200 text-green-700 flex items-center justify-between">
          <span>{flashMessage}</span>
          <button onClick={() => setFlashMessage(null)} className="text-xs underline">Dismiss</button>
        </div>
      )}

      <section className="bg-white border border-gray-200 rounded-lg p-4 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-4">
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by name or email..."
            className="flex-1 px-3 py-2 text-sm border rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
          />
          <select
            value={statusFilter}
            onChange={e => { setStatusFilter(e.target.value); setPage(1); }}
            className="px-3 py-2 text-sm border rounded-md"
          >
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
          <button
            onClick={fetchClients}
            className="px-3 py-2 text-sm border rounded-md bg-gray-50 hover:bg-gray-100"
            disabled={loading}
          >
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>

        {/* Loading State */}
        {loading && clients.length === 0 && (
          <div className="py-8 text-center text-sm text-gray-500">Loading clients...</div>
        )}

        {/* Error State */}
        {error && !loading && (
          <div className="p-4 mb-4 border border-red-200 bg-red-50 rounded text-sm text-red-700">
            <div className="font-medium mb-1">Failed to load clients</div>
            <div className="mb-2 text-xs">{error.message || 'Unknown error'}</div>
            <button
              onClick={onRetry}
              className="px-3 py-1.5 text-xs font-medium bg-red-600 text-white rounded hover:bg-red-500"
            >Retry</button>
          </div>
        )}

        {/* Table */}
        {!loading && !error && (
          <div className="overflow-x-auto -mx-2 sm:mx-0">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b text-xs uppercase tracking-wide text-gray-500">
                  <th className="text-left py-2 px-2">Name</th>
                  <th className="text-left py-2 px-2">Email</th>
                  <th className="text-left py-2 px-2">Packages</th>
                  <th className="text-left py-2 px-2">Enrollments</th>
                  <th className="text-left py-2 px-2">Status</th>
                  <th className="text-left py-2 px-2">Next Expiring</th>
                </tr>
              </thead>
              <tbody>
                {clients.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-gray-500 italic">No clients found</td>
                  </tr>
                )}
                {clients.map(client => (
                  <tr
                    key={client.id}
                    className="border-b last:border-b-0 hover:bg-indigo-50/60 cursor-pointer"
                    onClick={() => { setSelectedClientId(client.id); setProfileModalOpen(true); }}
                  >
                    <td className="py-2 px-2 font-medium text-gray-800">{client.name || client.fullName || 'Unnamed'}</td>
                    <td className="py-2 px-2 text-gray-700">{client.email}</td>
                    <td className="py-2 px-2">
                      {client.hasActivePackages ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs bg-green-100 text-green-700">Yes</span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs bg-gray-100 text-gray-500">No</span>
                      )}
                    </td>
                    <td className="py-2 px-2 text-gray-700">{client.activeEnrollmentsCount ?? 0}</td>
                    <td className="py-2 px-2">
                      {client.isActive ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs bg-indigo-100 text-indigo-700">Active</span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs bg-gray-200 text-gray-600">Inactive</span>
                      )}
                    </td>
                    <td className="py-2 px-2 text-gray-600 text-xs">{formatRelative(client.nextExpiringPackage)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {!loading && !error && clients.length > 0 && totalPages && totalPages > 1 && (
          <div className="flex items-center justify-between mt-4 text-xs text-gray-600">
            <div>Page {page} of {totalPages}</div>
            <div className="flex items-center gap-2">
              <button
                disabled={page === 1}
                onClick={() => setPage(p => Math.max(1, p - 1))}
                className="px-2 py-1 border rounded disabled:opacity-40 hover:bg-gray-50"
              >Prev</button>
              <button
                disabled={page === totalPages}
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                className="px-2 py-1 border rounded disabled:opacity-40 hover:bg-gray-50"
              >Next</button>
            </div>
          </div>
        )}
      </section>

      <section className="bg-white border border-gray-200 rounded-lg p-4 shadow-sm">
        <h2 className="text-sm font-medium text-gray-700 mb-2">Selected Client</h2>
        <div className="text-xs text-gray-500 italic">Client detail panel placeholder (coming soon)</div>
      </section>

      {showAddModal && (
        <AddClientModal
          onClose={() => setShowAddModal(false)}
          onSuccess={(newClient) => {
            setShowAddModal(false);
            setFlashMessage(`Client “${newClient.name || newClient.fullName || newClient.email}” added successfully.`);
            // Refresh list; stay on current filters but reset to first page to ensure new appears if sorting by name
            setPage(1);
            fetchClients();
          }}
        />
      )}

      {profileModalOpen && selectedClientId && (
        <ClientProfileModal
          clientId={selectedClientId}
            onClose={() => { setProfileModalOpen(false); setSelectedClientId(null); }}
            onUpdated={(updated) => {
              // Update list row optimistically
              setClients(prev => prev.map(c => c.id === updated.id ? { ...c, ...updated } : c));
            }}
        />
      )}
    </div>
  );
}

export default ClientManagementPage;

function SectionHeading({ children }) {
  return <h4 className="text-xs font-semibold tracking-wide text-gray-500 uppercase mb-2">{children}</h4>;
}

// Modal Component
function AddClientModal({ onClose, onSuccess }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [touched, setTouched] = useState({});

  const emailPattern = /.+@.+\..+/;
  const nameError = touched.name && !name.trim() ? 'Name is required' : null;
  const emailError = touched.email && (!email.trim() ? 'Email is required' : (!emailPattern.test(email) ? 'Invalid email' : null));

  const formValid = !nameError && !emailError && name.trim() && email.trim();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setTouched({ name: true, email: true });
    if (!formValid) return;
    setSubmitting(true);
    setError(null);
    try {
      const payload = {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim() || undefined,
        agreementSigned: true,
        waiverSigned: true
      };
      let res;
      try {
        res = await apiClient.post('/api/v1/clients', payload);
      } catch (err) {
        if (err.status === 404) {
          res = await apiClient.post('/api/clients', payload); // fallback if versioned path missing
        } else throw err;
      }
      const newClient = res?.data || res;
      onSuccess(newClient);
    } catch (err) {
      let message = err?.payload?.error || err.message || 'Failed to add client';
      if (err?.payload?.code === 'DUPLICATE_EMAIL') message = 'A client with this email already exists.';
      if (err?.payload?.code === 'DUPLICATE_PHONE') message = 'A client with this phone already exists.';
      setError(message);
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    const handler = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/30 p-4" role="dialog" aria-modal="true">
      <div className="bg-white w-full max-w-md rounded-lg shadow-lg border border-gray-200 overflow-hidden animate-fade-in">
        <div className="px-5 py-4 border-b flex items-center justify-between bg-gray-50">
          <h3 className="text-sm font-semibold text-gray-700">Add New Client</h3>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700 text-sm">✕</button>
        </div>
        <form onSubmit={handleSubmit} className="px-5 py-5 space-y-4" data-new-client-form>
          {error && (
            <div className="p-2 text-xs rounded bg-red-50 border border-red-200 text-red-700">{error}</div>
          )}
          <div className="space-y-1">
            <label className="block text-xs font-medium text-gray-600">Name<span className="text-red-500">*</span></label>
            <input
              value={name}
              onChange={e => setName(e.target.value)}
              onBlur={() => setTouched(t => ({ ...t, name: true }))}
              className={`w-full px-3 py-2 text-sm border rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500/40 ${nameError ? 'border-red-400' : ''}`}
              placeholder="Jane Doe"
              autoFocus
            />
            {nameError && <div className="text-xs text-red-600">{nameError}</div>}
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-gray-600">Email<span className="text-red-500">*</span></label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              onBlur={() => setTouched(t => ({ ...t, email: true }))}
              className={`w-full px-3 py-2 text-sm border rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500/40 ${emailError ? 'border-red-400' : ''}`}
              placeholder="jane@example.com"
            />
            {emailError && <div className="text-xs text-red-600">{emailError}</div>}
          </div>
            <div className="space-y-1">
            <label className="block text-xs font-medium text-gray-600">Phone</label>
            <input
              value={phone}
              onChange={e => setPhone(e.target.value)}
              className="w-full px-3 py-2 text-sm border rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              placeholder="+15551234567"
            />
            <p className="text-[10px] text-gray-500">Optional. Use international format.</p>
          </div>
          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 text-xs font-medium border rounded-md bg-white hover:bg-gray-50"
              disabled={submitting}
            >Cancel</button>
            <button
              type="submit"
              disabled={!formValid || submitting}
              className="px-4 py-2 text-xs font-medium rounded-md text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50"
              data-new-client-submit
            >{submitting ? 'Saving...' : 'Save Client'}</button>
          </div>
          <input type="hidden" name="agreementSigned" value="true" />
          <input type="hidden" name="waiverSigned" value="true" />
        </form>
        <div className="px-5 pb-5 -mt-2 text-[10px] text-gray-400 flex justify-between">
          <span>Agreement + waiver assumed signed for prototype</span>
          <span>ESC to close</span>
        </div>
      </div>
    </div>
  );
}

// Client Profile Modal (view + edit)
function ClientProfileModal({ clientId, onClose, onUpdated }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [data, setData] = useState(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', phone: '', fitnessLevel: '', notes: '', medicalNotes: '' });
  const [formError, setFormError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      let res;
      try { res = await apiClient.get(`/api/v1/clients/${clientId}`); } catch (e) {
        if (e.status === 404) res = await apiClient.get(`/api/clients/${clientId}`); else throw e;
      }
      const payload = res?.data || res;
      setData(payload);
      setForm({
        name: payload.name || payload.fullName || '',
        email: payload.email || '',
        phone: payload.phone || '',
        fitnessLevel: payload.fitnessLevel || '',
        notes: payload.notes || '',
        medicalNotes: payload.medicalNotes || ''
      });
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  useEffect(() => { load(); }, [load]);

  const handleChange = (field, value) => setForm(f => ({ ...f, [field]: value }));

  const validate = () => {
    if (!form.name.trim()) return 'Name is required';
    if (!form.email.trim()) return 'Email is required';
    if (!/.+@.+\..+/.test(form.email)) return 'Email format invalid';
    return null;
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const v = validate();
    if (v) { setFormError(v); return; }
    setSaving(true); setFormError(null);
    const updates = {};
    ['name','email','phone','fitnessLevel','notes','medicalNotes'].forEach(k => {
      if (data[k] !== form[k] && (form[k] || form[k] === '')) updates[k] = form[k] || undefined;
    });
    if (Object.keys(updates).length === 0) { setFormError('No changes to save'); setSaving(false); return; }
    try {
      let res;
      try { res = await apiClient.put(`/api/v1/clients/${clientId}`, updates); } catch (err) {
        if (err.status === 404) res = await apiClient.put(`/api/clients/${clientId}`, updates); else throw err;
      }
      const updated = res?.data || res;
      setData(updated);
      onUpdated(updated);
      setEditing(false);
    } catch (err) {
      let message = err?.payload?.error || err.message || 'Update failed';
      if (err?.payload?.code === 'DUPLICATE_EMAIL') message = 'Another client uses this email.';
      if (err?.payload?.code === 'DUPLICATE_PHONE') message = 'Another client uses this phone.';
      setFormError(message);
    } finally { setSaving(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start md:items-center justify-center bg-black/30 p-4" role="dialog" aria-modal="true">
      <div className="bg-white w-full max-w-3xl rounded-lg shadow-lg border border-gray-200 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3 border-b bg-gray-50">
          <h3 className="text-sm font-semibold text-gray-700">Client Profile</h3>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700 text-sm">✕</button>
        </div>
        {loading && <div className="p-6 text-sm text-gray-500">Loading profile...</div>}
        {error && !loading && (
          <div className="p-6 text-sm text-red-600">Failed to load client. <button onClick={load} className="underline">Retry</button></div>
        )}
        {!loading && !error && data && (
          <div className="p-5 space-y-6 max-h-[80vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-lg font-semibold text-gray-800">{data.name || data.fullName || 'Unnamed Client'}</div>
                <div className="text-xs text-gray-500">Created {formatRelative(data.createdAt)}</div>
              </div>
              <div className="flex items-center gap-2">
                {!editing && (
                  <button onClick={() => setEditing(true)} className="px-3 py-1.5 text-xs font-medium bg-indigo-600 text-white rounded hover:bg-indigo-500">Edit</button>
                )}
                {editing && (
                  <>
                    <button disabled={saving} onClick={handleSave} className="px-3 py-1.5 text-xs font-medium bg-indigo-600 text-white rounded hover:bg-indigo-500 disabled:opacity-50">{saving ? 'Saving...' : 'Save'}</button>
                    <button disabled={saving} onClick={() => { setEditing(false); setForm({
                      name: data.name || data.fullName || '',
                      email: data.email || '',
                      phone: data.phone || '',
                      fitnessLevel: data.fitnessLevel || '',
                      notes: data.notes || '',
                      medicalNotes: data.medicalNotes || ''
                    }); }} className="px-3 py-1.5 text-xs font-medium border rounded hover:bg-gray-50 disabled:opacity-50">Cancel</button>
                  </>
                )}
              </div>
            </div>

            {formError && <div className="p-2 text-xs rounded bg-red-50 border border-red-200 text-red-700">{formError}</div>}

            <div className="grid md:grid-cols-3 gap-6">
              <div className="md:col-span-2 space-y-6">
                <div>
                  <SectionHeading>Basic Info</SectionHeading>
                  <div className="grid sm:grid-cols-2 gap-4">
                    <LabeledField label="Name" editing={editing} value={form.name} onChange={v => handleChange('name', v)} />
                    <LabeledField label="Email" type="email" editing={editing} value={form.email} onChange={v => handleChange('email', v)} />
                    <LabeledField label="Phone" editing={editing} value={form.phone} onChange={v => handleChange('phone', v)} placeholder="+15551234567" />
                    <LabeledField label="Fitness Level" editing={editing} as="select" value={form.fitnessLevel} onChange={v => handleChange('fitnessLevel', v)} options={[['','—'], ['beginner','Beginner'], ['intermediate','Intermediate'], ['advanced','Advanced']]} />
                  </div>
                </div>
                <div>
                  <SectionHeading>Notes</SectionHeading>
                  <LabeledField label="General Notes" editing={editing} as="textarea" rows={3} value={form.notes} onChange={v => handleChange('notes', v)} />
                  <LabeledField label="Medical Notes" editing={editing} as="textarea" rows={3} value={form.medicalNotes} onChange={v => handleChange('medicalNotes', v)} />
                </div>
              </div>
              <div className="space-y-6">
                <div>
                  <SectionHeading>Status</SectionHeading>
                  <div className="text-sm flex items-center gap-2">
                    {data.isActive ? <span className="px-2 py-0.5 rounded bg-green-100 text-green-700 text-xs">Active</span> : <span className="px-2 py-0.5 rounded bg-gray-200 text-gray-600 text-xs">Inactive</span>}
                    <span className="text-xs text-gray-500">ID: {data.id}</span>
                  </div>
                  {data.summary && (
                    <ul className="mt-3 space-y-1 text-xs text-gray-600">
                      <li>Active Packages: {data.summary.totalActivePackages}</li>
                      <li>Current Enrollments: {data.summary.totalCurrentEnrollments}</li>
                      <li>Sessions Remaining: {data.summary.totalSessionsRemaining}</li>
                      <li>Attendance Streak: {data.summary.currentStreak} (Longest {data.summary.longestStreak})</li>
                    </ul>
                  )}
                </div>
                <div>
                  <SectionHeading>Active Packages</SectionHeading>
                  <div className="space-y-2">
                    {(data.activePackages && data.activePackages.length > 0) ? data.activePackages.map(p => (
                      <div key={p.id} className="p-2 border rounded text-xs flex justify-between items-center">
                        <div>
                          <div className="font-medium text-gray-700">{p.packageId}</div>
                          <div className="text-[10px] text-gray-500">Remaining: {p.sessionsRemaining}</div>
                        </div>
                        <div className="text-[10px] text-gray-500">Exp {p.expirationDate ? formatRelative(p.expirationDate) : '—'}</div>
                      </div>
                    )) : <div className="text-xs text-gray-500 italic">No active packages</div>}
                  </div>
                </div>
                <div>
                  <SectionHeading>Recent Attendance</SectionHeading>
                  <div className="space-y-1 max-h-32 overflow-y-auto pr-1">
                    {(data.recentAttendance && data.recentAttendance.length > 0) ? data.recentAttendance.map(a => (
                      <div key={a.id} className="text-[11px] flex justify-between border-b last:border-b-0 py-0.5">
                        <span className="text-gray-600 truncate mr-2">{a.classType || a.classId}</span>
                        <span className="text-gray-400">{formatRelative(a.attendedAt || a.date)}</span>
                      </div>
                    )) : <div className="text-xs text-gray-500 italic">No recent attendance</div>}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function LabeledField({ label, value, onChange, editing, type = 'text', as, rows = 3, options, placeholder }) {
  return (
    <div className="space-y-1">
      <label className="block text-[11px] font-medium text-gray-600">{label}</label>
      {!editing && as !== 'textarea' && as !== 'select' && (
        <div className="text-xs text-gray-800 min-h-[32px] flex items-center">{value || <span className="text-gray-400">—</span>}</div>
      )}
      {!editing && as === 'textarea' && (
        <div className="text-xs text-gray-800 whitespace-pre-line min-h-[48px]">{value || <span className="text-gray-400">—</span>}</div>
      )}
      {!editing && as === 'select' && (
        <div className="text-xs text-gray-800 min-h-[32px]">{(options?.find(o => o[0] === value)?.[1]) || <span className="text-gray-400">—</span>}</div>
      )}
      {editing && as === 'textarea' && (
        <textarea
          value={value}
          onChange={e => onChange(e.target.value)}
          rows={rows}
          placeholder={placeholder}
          className="w-full px-2 py-2 text-xs border rounded focus:outline-none focus:ring-2 focus:ring-indigo-500/40 resize-y"
        />
      )}
      {editing && as === 'select' && (
        <select
          value={value}
          onChange={e => onChange(e.target.value)}
          className="w-full px-2 py-2 text-xs border rounded focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
        >
          {options?.map(opt => <option key={opt[0]} value={opt[0]}>{opt[1]}</option>)}
        </select>
      )}
      {editing && !as && (
        <input
          type={type}
          value={value}
          placeholder={placeholder}
          onChange={e => onChange(e.target.value)}
          className="w-full px-2 py-2 text-xs border rounded focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
        />
      )}
    </div>
  );
}
