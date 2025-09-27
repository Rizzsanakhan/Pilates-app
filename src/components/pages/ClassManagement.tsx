import React, { useState } from 'react';
import './ClassManagement.css';

interface PilatesClass {
  id: number;
  name: string;
  trainer: string;
  date: string;
  time: string;
  duration: number;
  maxCapacity: number;
  enrolled: number;
  description: string;
  level: 'Beginner' | 'Intermediate' | 'Advanced';
}

const ClassManagement: React.FC = () => {
  const [classes, setClasses] = useState<PilatesClass[]>([
    {
      id: 1,
      name: 'Morning Flow',
      trainer: 'Sarah Johnson',
      date: '2024-09-28',
      time: '08:00',
      duration: 60,
      maxCapacity: 15,
      enrolled: 12,
      description: 'A gentle morning flow to start your day with energy and focus.',
      level: 'Beginner'
    },
    {
      id: 2,
      name: 'Power Pilates',
      trainer: 'Mike Chen',
      date: '2024-09-28',
      time: '10:30',
      duration: 45,
      maxCapacity: 12,
      enrolled: 8,
      description: 'High-intensity Pilates for building strength and endurance.',
      level: 'Advanced'
    },
    {
      id: 3,
      name: 'Reformer Basics',
      trainer: 'Emma Wilson',
      date: '2024-09-28',
      time: '14:00',
      duration: 55,
      maxCapacity: 8,
      enrolled: 6,
      description: 'Introduction to Reformer equipment for beginners.',
      level: 'Beginner'
    },
    {
      id: 4,
      name: 'Evening Stretch',
      trainer: 'David Lee',
      date: '2024-09-28',
      time: '18:30',
      duration: 50,
      maxCapacity: 20,
      enrolled: 15,
      description: 'Relaxing stretches to unwind after a long day.',
      level: 'Intermediate'
    }
  ]);

  const [showAddForm, setShowAddForm] = useState(false);
  const [editingClass, setEditingClass] = useState<PilatesClass | null>(null);
  const [viewFilter, setViewFilter] = useState<'all' | 'today' | 'week'>('today');

  const [formData, setFormData] = useState({
    name: '',
    trainer: '',
    date: '',
    time: '',
    duration: 60,
    maxCapacity: 15,
    description: '',
    level: 'Beginner' as 'Beginner' | 'Intermediate' | 'Advanced'
  });

  const trainers = ['Sarah Johnson', 'Mike Chen', 'Emma Wilson', 'David Lee'];

  const filteredClasses = classes.filter(classItem => {
    const classDate = new Date(classItem.date);
    const today = new Date();
    const weekFromNow = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000);

    switch (viewFilter) {
      case 'today':
        return classDate.toDateString() === today.toDateString();
      case 'week':
        return classDate >= today && classDate <= weekFromNow;
      default:
        return true;
    }
  });

  const handleAddClass = (e: React.FormEvent) => {
    e.preventDefault();
    const newClass: PilatesClass = {
      id: Math.max(...classes.map(c => c.id)) + 1,
      ...formData,
      enrolled: 0
    };
    setClasses([...classes, newClass]);
    resetForm();
  };

  const handleEditClass = (classItem: PilatesClass) => {
    setEditingClass(classItem);
    setFormData({
      name: classItem.name,
      trainer: classItem.trainer,
      date: classItem.date,
      time: classItem.time,
      duration: classItem.duration,
      maxCapacity: classItem.maxCapacity,
      description: classItem.description,
      level: classItem.level
    });
    setShowAddForm(true);
  };

  const handleUpdateClass = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingClass) {
      setClasses(classes.map(classItem =>
        classItem.id === editingClass.id
          ? { ...classItem, ...formData }
          : classItem
      ));
      resetForm();
    }
  };

  const handleDeleteClass = (id: number) => {
    if (window.confirm('Are you sure you want to delete this class?')) {
      setClasses(classes.filter(classItem => classItem.id !== id));
    }
  };

  const resetForm = () => {
    setFormData({
      name: '',
      trainer: '',
      date: '',
      time: '',
      duration: 60,
      maxCapacity: 15,
      description: '',
      level: 'Beginner'
    });
    setEditingClass(null);
    setShowAddForm(false);
  };

  const getCapacityStatus = (enrolled: number, maxCapacity: number) => {
    const percentage = (enrolled / maxCapacity) * 100;
    if (percentage >= 100) return 'full';
    if (percentage >= 80) return 'almost-full';
    return 'available';
  };

  return (
    <div className="class-management">
      <div className="page-header">
        <h1>Class Management</h1>
        <button 
          className="btn primary"
          onClick={() => {
            setShowAddForm(true);
            setEditingClass(null);
            resetForm();
          }}
        >
          Schedule New Class
        </button>
      </div>

      <div className="filters">
        <div className="view-filters">
          <button 
            className={`filter-btn ${viewFilter === 'all' ? 'active' : ''}`}
            onClick={() => setViewFilter('all')}
          >
            All Classes
          </button>
          <button 
            className={`filter-btn ${viewFilter === 'today' ? 'active' : ''}`}
            onClick={() => setViewFilter('today')}
          >
            Today
          </button>
          <button 
            className={`filter-btn ${viewFilter === 'week' ? 'active' : ''}`}
            onClick={() => setViewFilter('week')}
          >
            This Week
          </button>
        </div>
      </div>

      {showAddForm && (
        <div className="modal-overlay">
          <div className="modal">
            <h2>{editingClass ? 'Edit Class' : 'Schedule New Class'}</h2>
            <form onSubmit={editingClass ? handleUpdateClass : handleAddClass}>
              <div className="form-grid">
                <div className="form-group">
                  <label>Class Name:</label>
                  <input
                    type="text"
                    value={formData.name}
                    onChange={(e) => setFormData({...formData, name: e.target.value})}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Trainer:</label>
                  <select
                    value={formData.trainer}
                    onChange={(e) => setFormData({...formData, trainer: e.target.value})}
                    required
                  >
                    <option value="">Select Trainer</option>
                    {trainers.map(trainer => (
                      <option key={trainer} value={trainer}>{trainer}</option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label>Date:</label>
                  <input
                    type="date"
                    value={formData.date}
                    onChange={(e) => setFormData({...formData, date: e.target.value})}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Time:</label>
                  <input
                    type="time"
                    value={formData.time}
                    onChange={(e) => setFormData({...formData, time: e.target.value})}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Duration (minutes):</label>
                  <input
                    type="number"
                    value={formData.duration}
                    onChange={(e) => setFormData({...formData, duration: parseInt(e.target.value)})}
                    min="30"
                    max="120"
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Max Capacity:</label>
                  <input
                    type="number"
                    value={formData.maxCapacity}
                    onChange={(e) => setFormData({...formData, maxCapacity: parseInt(e.target.value)})}
                    min="1"
                    max="30"
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Level:</label>
                  <select
                    value={formData.level}
                    onChange={(e) => setFormData({...formData, level: e.target.value as 'Beginner' | 'Intermediate' | 'Advanced'})}
                  >
                    <option value="Beginner">Beginner</option>
                    <option value="Intermediate">Intermediate</option>
                    <option value="Advanced">Advanced</option>
                  </select>
                </div>
              </div>
              <div className="form-group full-width">
                <label>Description:</label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData({...formData, description: e.target.value})}
                  rows={3}
                  placeholder="Class description..."
                />
              </div>
              <div className="form-actions">
                <button type="submit" className="btn primary">
                  {editingClass ? 'Update Class' : 'Schedule Class'}
                </button>
                <button type="button" className="btn secondary" onClick={resetForm}>
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="classes-grid">
        {filteredClasses.map(classItem => (
          <div key={classItem.id} className="class-card">
            <div className="class-header">
              <h3>{classItem.name}</h3>
              <span className={`level-badge ${classItem.level.toLowerCase()}`}>
                {classItem.level}
              </span>
            </div>
            <div className="class-details">
              <p><strong>Trainer:</strong> {classItem.trainer}</p>
              <p><strong>Date:</strong> {classItem.date}</p>
              <p><strong>Time:</strong> {classItem.time}</p>
              <p><strong>Duration:</strong> {classItem.duration} minutes</p>
              <p className="description">{classItem.description}</p>
            </div>
            <div className="class-capacity">
              <div className={`capacity-info ${getCapacityStatus(classItem.enrolled, classItem.maxCapacity)}`}>
                <span className="enrolled">{classItem.enrolled}</span>
                <span className="separator">/</span>
                <span className="max-capacity">{classItem.maxCapacity}</span>
              </div>
              <div className="capacity-bar">
                <div 
                  className={`capacity-fill ${getCapacityStatus(classItem.enrolled, classItem.maxCapacity)}`}
                  style={{ width: `${(classItem.enrolled / classItem.maxCapacity) * 100}%` }}
                ></div>
              </div>
            </div>
            <div className="class-actions">
              <button 
                className="btn-icon edit"
                onClick={() => handleEditClass(classItem)}
                title="Edit Class"
              >
                ✏️
              </button>
              <button 
                className="btn-icon delete"
                onClick={() => handleDeleteClass(classItem.id)}
                title="Delete Class"
              >
                🗑️
              </button>
            </div>
          </div>
        ))}
      </div>

      {filteredClasses.length === 0 && (
        <div className="empty-state">
          <p>No classes found for the selected filter.</p>
        </div>
      )}
    </div>
  );
};

export default ClassManagement;