import React from 'react';
import './Dashboard.css';

interface StatsCardProps {
  title: string;
  value: string | number;
  icon: string;
  color: string;
}

const StatsCard: React.FC<StatsCardProps> = ({ title, value, icon, color }) => (
  <div className={`stats-card ${color}`}>
    <div className="stats-icon">{icon}</div>
    <div className="stats-content">
      <h3>{value}</h3>
      <p>{title}</p>
    </div>
  </div>
);

const Dashboard: React.FC = () => {
  const stats = [
    { title: 'Total Clients', value: 156, icon: '👥', color: 'blue' },
    { title: 'Active Classes', value: 12, icon: '🏃‍♀️', color: 'green' },
    { title: 'Trainers', value: 8, icon: '🧘‍♂️', color: 'purple' },
    { title: 'This Week Revenue', value: '$2,450', icon: '💰', color: 'orange' }
  ];

  const recentClasses = [
    { id: 1, name: 'Morning Flow', trainer: 'Sarah Johnson', time: '08:00 AM', attendees: 12 },
    { id: 2, name: 'Power Pilates', trainer: 'Mike Chen', time: '10:30 AM', attendees: 8 },
    { id: 3, name: 'Beginner Basics', trainer: 'Emma Wilson', time: '02:00 PM', attendees: 15 },
    { id: 4, name: 'Evening Stretch', trainer: 'David Lee', time: '06:30 PM', attendees: 10 }
  ];

  const upcomingClasses = [
    { id: 1, name: 'Reformer Class', trainer: 'Sarah Johnson', time: 'Tomorrow 09:00 AM' },
    { id: 2, name: 'Mat Pilates', trainer: 'Emma Wilson', time: 'Tomorrow 11:00 AM' },
    { id: 3, name: 'Core Focus', trainer: 'Mike Chen', time: 'Tomorrow 04:00 PM' }
  ];

  return (
    <div className="dashboard">
      <h1>Dashboard</h1>
      
      <div className="stats-grid">
        {stats.map((stat, index) => (
          <StatsCard key={index} {...stat} />
        ))}
      </div>

      <div className="dashboard-grid">
        <div className="dashboard-card">
          <h2>Today's Classes</h2>
          <div className="class-list">
            {recentClasses.map(classItem => (
              <div key={classItem.id} className="class-item">
                <div className="class-info">
                  <h4>{classItem.name}</h4>
                  <p>Trainer: {classItem.trainer}</p>
                  <p>Time: {classItem.time}</p>
                </div>
                <div className="class-attendees">
                  <span className="attendee-count">{classItem.attendees}</span>
                  <span className="attendee-label">attendees</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="dashboard-card">
          <h2>Upcoming Classes</h2>
          <div className="upcoming-list">
            {upcomingClasses.map(classItem => (
              <div key={classItem.id} className="upcoming-item">
                <h4>{classItem.name}</h4>
                <p>Trainer: {classItem.trainer}</p>
                <p className="upcoming-time">{classItem.time}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="dashboard-card full-width">
        <h2>Quick Actions</h2>
        <div className="quick-actions">
          <button className="action-btn primary">Add New Client</button>
          <button className="action-btn secondary">Schedule Class</button>
          <button className="action-btn secondary">Send Reminders</button>
          <button className="action-btn secondary">View Reports</button>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;