import React, { useState } from 'react';
import './ClientManagement.css';

interface Client {
  id: number;
  name: string;
  email: string;
  phone: string;
  joinDate: string;
  status: 'active' | 'inactive';
  membershipType: string;
}

const ClientManagement: React.FC = () => {
  const [clients, setClients] = useState<Client[]>([
    {
      id: 1,
      name: 'Alice Johnson',
      email: 'alice@example.com',
      phone: '(555) 123-4567',
      joinDate: '2024-01-15',
      status: 'active',
      membershipType: 'Premium'
    },
    {
      id: 2,
      name: 'Bob Smith',
      email: 'bob@example.com',
      phone: '(555) 234-5678',
      joinDate: '2024-02-20',
      status: 'active',
      membershipType: 'Basic'
    },
    {
      id: 3,
      name: 'Carol Davis',
      email: 'carol@example.com',
      phone: '(555) 345-6789',
      joinDate: '2024-01-05',
      status: 'inactive',
      membershipType: 'Standard'
    },
    {
      id: 4,
      name: 'David Wilson',
      email: 'david@example.com',
      phone: '(555) 456-7890',
      joinDate: '2024-03-10',
      status: 'active',
      membershipType: 'Premium'
    }
  ]);

  const [showAddForm, setShowAddForm] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    membershipType: 'Basic'
  });

  const filteredClients = clients.filter(client => {
    const matchesSearch = client.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         client.email.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === 'all' || client.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const handleAddClient = (e: React.FormEvent) => {
    e.preventDefault();
    const newClient: Client = {
      id: Math.max(...clients.map(c => c.id)) + 1,
      ...formData,
      joinDate: new Date().toISOString().split('T')[0],
      status: 'active'
    };
    setClients([...clients, newClient]);
    setFormData({ name: '', email: '', phone: '', membershipType: 'Basic' });
    setShowAddForm(false);
  };

  const handleEditClient = (client: Client) => {
    setEditingClient(client);
    setFormData({
      name: client.name,
      email: client.email,
      phone: client.phone,
      membershipType: client.membershipType
    });
    setShowAddForm(true);
  };

  const handleUpdateClient = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingClient) {
      setClients(clients.map(client =>
        client.id === editingClient.id
          ? { ...client, ...formData }
          : client
      ));
      setEditingClient(null);
      setFormData({ name: '', email: '', phone: '', membershipType: 'Basic' });
      setShowAddForm(false);
    }
  };

  const handleDeleteClient = (id: number) => {
    if (window.confirm('Are you sure you want to delete this client?')) {
      setClients(clients.filter(client => client.id !== id));
    }
  };

  const toggleClientStatus = (id: number) => {
    setClients(clients.map(client =>
      client.id === id
        ? { ...client, status: client.status === 'active' ? 'inactive' : 'active' }
        : client
    ));
  };

  return (
    <div className="client-management">
      <div className="page-header">
        <h1>Client Management</h1>
        <button 
          className="btn primary"
          onClick={() => {
            setShowAddForm(true);
            setEditingClient(null);
            setFormData({ name: '', email: '', phone: '', membershipType: 'Basic' });
          }}
        >
          Add New Client
        </button>
      </div>

      <div className="filters">
        <div className="search-box">
          <input
            type="text"
            placeholder="Search clients..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
          className="status-filter"
        >
          <option value="all">All Status</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>

      {showAddForm && (
        <div className="modal-overlay">
          <div className="modal">
            <h2>{editingClient ? 'Edit Client' : 'Add New Client'}</h2>
            <form onSubmit={editingClient ? handleUpdateClient : handleAddClient}>
              <div className="form-group">
                <label>Name:</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({...formData, name: e.target.value})}
                  required
                />
              </div>
              <div className="form-group">
                <label>Email:</label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({...formData, email: e.target.value})}
                  required
                />
              </div>
              <div className="form-group">
                <label>Phone:</label>
                <input
                  type="tel"
                  value={formData.phone}
                  onChange={(e) => setFormData({...formData, phone: e.target.value})}
                  required
                />
              </div>
              <div className="form-group">
                <label>Membership Type:</label>
                <select
                  value={formData.membershipType}
                  onChange={(e) => setFormData({...formData, membershipType: e.target.value})}
                >
                  <option value="Basic">Basic</option>
                  <option value="Standard">Standard</option>
                  <option value="Premium">Premium</option>
                </select>
              </div>
              <div className="form-actions">
                <button type="submit" className="btn primary">
                  {editingClient ? 'Update Client' : 'Add Client'}
                </button>
                <button 
                  type="button" 
                  className="btn secondary"
                  onClick={() => setShowAddForm(false)}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="clients-table-container">
        <table className="clients-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Phone</th>
              <th>Join Date</th>
              <th>Status</th>
              <th>Membership</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredClients.map(client => (
              <tr key={client.id}>
                <td>{client.name}</td>
                <td>{client.email}</td>
                <td>{client.phone}</td>
                <td>{client.joinDate}</td>
                <td>
                  <span className={`status-badge ${client.status}`}>
                    {client.status}
                  </span>
                </td>
                <td>{client.membershipType}</td>
                <td className="actions">
                  <button 
                    className="btn-icon edit"
                    onClick={() => handleEditClient(client)}
                    title="Edit"
                  >
                    ✏️
                  </button>
                  <button 
                    className="btn-icon toggle"
                    onClick={() => toggleClientStatus(client.id)}
                    title={client.status === 'active' ? 'Deactivate' : 'Activate'}
                  >
                    {client.status === 'active' ? '⏸️' : '▶️'}
                  </button>
                  <button 
                    className="btn-icon delete"
                    onClick={() => handleDeleteClient(client.id)}
                    title="Delete"
                  >
                    🗑️
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="summary">
        <p>Total Clients: {clients.length} | Active: {clients.filter(c => c.status === 'active').length} | Inactive: {clients.filter(c => c.status === 'inactive').length}</p>
      </div>
    </div>
  );
};

export default ClientManagement;