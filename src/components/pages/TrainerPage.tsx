import React, { useState } from 'react';
import './TrainerPage.css';

interface Trainer {
  id: number;
  name: string;
  email: string;
  phone: string;
  specializations: string[];
  experience: number;
  certification: string;
  avatar: string;
  bio: string;
  rating: number;
  status: 'active' | 'inactive';
  joinDate: string;
}

interface Schedule {
  day: string;
  classes: {
    time: string;
    className: string;
    duration: number;
  }[];
}

const TrainerPage: React.FC = () => {
  const [trainers, setTrainers] = useState<Trainer[]>([
    {
      id: 1,
      name: 'Sarah Johnson',
      email: 'sarah@pilatesstudio.com',
      phone: '(555) 123-4567',
      specializations: ['Classical Pilates', 'Reformer', 'Prenatal'],
      experience: 8,
      certification: 'PMA Certified',
      avatar: '👩‍🦱',
      bio: 'Sarah is a passionate Pilates instructor with over 8 years of experience. She specializes in classical Pilates and prenatal care.',
      rating: 4.9,
      status: 'active',
      joinDate: '2020-03-15'
    },
    {
      id: 2,
      name: 'Mike Chen',
      email: 'mike@pilatesstudio.com',
      phone: '(555) 234-5678',
      specializations: ['Power Pilates', 'Rehabilitation', 'Sports Conditioning'],
      experience: 6,
      certification: 'BASI Certified',
      avatar: '👨‍🦲',
      bio: 'Mike brings athletic training expertise to Pilates, focusing on strength building and injury rehabilitation.',
      rating: 4.8,
      status: 'active',
      joinDate: '2021-01-20'
    },
    {
      id: 3,
      name: 'Emma Wilson',
      email: 'emma@pilatesstudio.com',
      phone: '(555) 345-6789',
      specializations: ['Mat Pilates', 'Mindfulness', 'Senior Fitness'],
      experience: 12,
      certification: 'Romana\'s Pilates',
      avatar: '👩‍🦳',
      bio: 'Emma is our most experienced instructor, known for her gentle approach and focus on mind-body connection.',
      rating: 4.9,
      status: 'active',
      joinDate: '2018-09-10'
    },
    {
      id: 4,
      name: 'David Lee',
      email: 'david@pilatesstudio.com',
      phone: '(555) 456-7890',
      specializations: ['Contemporary Pilates', 'Flexibility', 'Meditation'],
      experience: 4,
      certification: 'Stott Pilates',
      avatar: '👨‍🦱',
      bio: 'David combines traditional Pilates with contemporary movement patterns and mindfulness practices.',
      rating: 4.7,
      status: 'active',
      joinDate: '2022-06-05'
    }
  ]);

  const [selectedTrainer, setSelectedTrainer] = useState<Trainer | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingTrainer, setEditingTrainer] = useState<Trainer | null>(null);

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    specializations: '',
    experience: 0,
    certification: '',
    bio: '',
    avatar: '👤'
  });

  // Sample schedule data
  const getTrainerSchedule = (trainerId: number): Schedule[] => {
    const schedules: { [key: number]: Schedule[] } = {
      1: [
        {
          day: 'Monday',
          classes: [
            { time: '08:00', className: 'Morning Flow', duration: 60 },
            { time: '10:30', className: 'Prenatal Pilates', duration: 45 }
          ]
        },
        {
          day: 'Wednesday',
          classes: [
            { time: '09:00', className: 'Reformer Basics', duration: 55 }
          ]
        },
        {
          day: 'Friday',
          classes: [
            { time: '08:00', className: 'Morning Flow', duration: 60 },
            { time: '15:00', className: 'Classical Pilates', duration: 50 }
          ]
        }
      ],
      2: [
        {
          day: 'Tuesday',
          classes: [
            { time: '10:30', className: 'Power Pilates', duration: 45 }
          ]
        },
        {
          day: 'Thursday',
          classes: [
            { time: '10:30', className: 'Power Pilates', duration: 45 },
            { time: '16:00', className: 'Sports Conditioning', duration: 60 }
          ]
        }
      ]
    };
    return schedules[trainerId] || [];
  };

  const handleAddTrainer = (e: React.FormEvent) => {
    e.preventDefault();
    const newTrainer: Trainer = {
      id: Math.max(...trainers.map(t => t.id)) + 1,
      ...formData,
      specializations: formData.specializations.split(',').map(s => s.trim()),
      rating: 0,
      status: 'active',
      joinDate: new Date().toISOString().split('T')[0]
    };
    setTrainers([...trainers, newTrainer]);
    resetForm();
  };

  const handleEditTrainer = (trainer: Trainer) => {
    setEditingTrainer(trainer);
    setFormData({
      name: trainer.name,
      email: trainer.email,
      phone: trainer.phone,
      specializations: trainer.specializations.join(', '),
      experience: trainer.experience,
      certification: trainer.certification,
      bio: trainer.bio,
      avatar: trainer.avatar
    });
    setShowAddForm(true);
  };

  const handleUpdateTrainer = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingTrainer) {
      setTrainers(trainers.map(trainer =>
        trainer.id === editingTrainer.id
          ? {
              ...trainer,
              ...formData,
              specializations: formData.specializations.split(',').map(s => s.trim())
            }
          : trainer
      ));
      resetForm();
    }
  };

  const handleDeleteTrainer = (id: number) => {
    if (window.confirm('Are you sure you want to delete this trainer?')) {
      setTrainers(trainers.filter(trainer => trainer.id !== id));
      if (selectedTrainer?.id === id) {
        setSelectedTrainer(null);
      }
    }
  };

  const resetForm = () => {
    setFormData({
      name: '',
      email: '',
      phone: '',
      specializations: '',
      experience: 0,
      certification: '',
      bio: '',
      avatar: '👤'
    });
    setEditingTrainer(null);
    setShowAddForm(false);
  };

  const toggleTrainerStatus = (id: number) => {
    setTrainers(trainers.map(trainer =>
      trainer.id === id
        ? { ...trainer, status: trainer.status === 'active' ? 'inactive' : 'active' }
        : trainer
    ));
  };

  return (
    <div className="trainer-page">
      <div className="page-header">
        <h1>Trainers</h1>
        <button 
          className="btn primary"
          onClick={() => {
            setShowAddForm(true);
            setEditingTrainer(null);
            resetForm();
          }}
        >
          Add New Trainer
        </button>
      </div>

      <div className="trainer-layout">
        <div className="trainers-list">
          <div className="trainers-grid">
            {trainers.map(trainer => (
              <div 
                key={trainer.id} 
                className={`trainer-card ${selectedTrainer?.id === trainer.id ? 'selected' : ''}`}
                onClick={() => setSelectedTrainer(trainer)}
              >
                <div className="trainer-avatar">
                  <span className="avatar-icon">{trainer.avatar}</span>
                  <span className={`status-dot ${trainer.status}`}></span>
                </div>
                <div className="trainer-info">
                  <h3>{trainer.name}</h3>
                  <p className="certification">{trainer.certification}</p>
                  <div className="experience">
                    {trainer.experience} years experience
                  </div>
                  <div className="rating">
                    {'⭐'.repeat(Math.floor(trainer.rating))} {trainer.rating}
                  </div>
                  <div className="specializations">
                    {trainer.specializations.slice(0, 2).map((spec, index) => (
                      <span key={index} className="spec-tag">{spec}</span>
                    ))}
                    {trainer.specializations.length > 2 && (
                      <span className="spec-tag more">+{trainer.specializations.length - 2} more</span>
                    )}
                  </div>
                </div>
                <div className="trainer-actions">
                  <button 
                    className="btn-icon edit"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleEditTrainer(trainer);
                    }}
                    title="Edit"
                  >
                    ✏️
                  </button>
                  <button 
                    className="btn-icon toggle"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleTrainerStatus(trainer.id);
                    }}
                    title={trainer.status === 'active' ? 'Deactivate' : 'Activate'}
                  >
                    {trainer.status === 'active' ? '⏸️' : '▶️'}
                  </button>
                  <button 
                    className="btn-icon delete"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteTrainer(trainer.id);
                    }}
                    title="Delete"
                  >
                    🗑️
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {selectedTrainer && (
          <div className="trainer-details">
            <div className="details-header">
              <div className="trainer-profile">
                <span className="large-avatar">{selectedTrainer.avatar}</span>
                <div>
                  <h2>{selectedTrainer.name}</h2>
                  <p className="title">{selectedTrainer.certification}</p>
                </div>
              </div>
              <span className={`status-badge ${selectedTrainer.status}`}>
                {selectedTrainer.status}
              </span>
            </div>

            <div className="contact-info">
              <h3>Contact Information</h3>
              <p>📧 {selectedTrainer.email}</p>
              <p>📞 {selectedTrainer.phone}</p>
              <p>📅 Joined: {selectedTrainer.joinDate}</p>
            </div>

            <div className="trainer-bio">
              <h3>About</h3>
              <p>{selectedTrainer.bio}</p>
            </div>

            <div className="specializations-section">
              <h3>Specializations</h3>
              <div className="specs-list">
                {selectedTrainer.specializations.map((spec, index) => (
                  <span key={index} className="spec-badge">{spec}</span>
                ))}
              </div>
            </div>

            <div className="schedule-section">
              <h3>Weekly Schedule</h3>
              <div className="schedule-grid">
                {getTrainerSchedule(selectedTrainer.id).map((schedule, index) => (
                  <div key={index} className="day-schedule">
                    <h4>{schedule.day}</h4>
                    <div className="classes">
                      {schedule.classes.map((classItem, classIndex) => (
                        <div key={classIndex} className="schedule-class">
                          <span className="class-time">{classItem.time}</span>
                          <span className="class-name">{classItem.className}</span>
                          <span className="class-duration">{classItem.duration}min</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {showAddForm && (
        <div className="modal-overlay">
          <div className="modal">
            <h2>{editingTrainer ? 'Edit Trainer' : 'Add New Trainer'}</h2>
            <form onSubmit={editingTrainer ? handleUpdateTrainer : handleAddTrainer}>
              <div className="form-grid">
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
                  <label>Experience (years):</label>
                  <input
                    type="number"
                    value={formData.experience}
                    onChange={(e) => setFormData({...formData, experience: parseInt(e.target.value)})}
                    min="0"
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Certification:</label>
                  <input
                    type="text"
                    value={formData.certification}
                    onChange={(e) => setFormData({...formData, certification: e.target.value})}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Avatar:</label>
                  <select
                    value={formData.avatar}
                    onChange={(e) => setFormData({...formData, avatar: e.target.value})}
                  >
                    <option value="👤">👤 Default</option>
                    <option value="👩‍🦱">👩‍🦱 Woman Curly Hair</option>
                    <option value="👨‍🦲">👨‍🦲 Man Bald</option>
                    <option value="👩‍🦳">👩‍🦳 Woman White Hair</option>
                    <option value="👨‍🦱">👨‍🦱 Man Curly Hair</option>
                    <option value="👩">👩 Woman</option>
                    <option value="👨">👨 Man</option>
                  </select>
                </div>
              </div>
              <div className="form-group full-width">
                <label>Specializations (comma separated):</label>
                <input
                  type="text"
                  value={formData.specializations}
                  onChange={(e) => setFormData({...formData, specializations: e.target.value})}
                  placeholder="Classical Pilates, Reformer, Prenatal"
                  required
                />
              </div>
              <div className="form-group full-width">
                <label>Bio:</label>
                <textarea
                  value={formData.bio}
                  onChange={(e) => setFormData({...formData, bio: e.target.value})}
                  rows={4}
                  placeholder="Brief description about the trainer..."
                  required
                />
              </div>
              <div className="form-actions">
                <button type="submit" className="btn primary">
                  {editingTrainer ? 'Update Trainer' : 'Add Trainer'}
                </button>
                <button type="button" className="btn secondary" onClick={resetForm}>
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default TrainerPage;