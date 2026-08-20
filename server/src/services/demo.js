const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');

const resume = {
  skills: ['JavaScript', 'PostgreSQL', 'REST APIs'],
  projects: [{
    name: 'Volunteer Shift Scheduler',
    description: 'Built an API that prevents overlapping bookings and sends shift reminders.',
    techStack: ['JavaScript', 'PostgreSQL'],
  }],
};
const jd = {
  roleTitle: 'Backend Engineer',
  requiredSkills: ['REST APIs', 'PostgreSQL'],
  responsibilities: ['Design reliable scheduling APIs', 'Prevent duplicate bookings'],
};

function guest() {
  const user = {
    id: new mongoose.Types.ObjectId().toString(),
    name: 'Demo candidate',
    email: 'guest@example.test',
    demo: true,
  };
  const secret = process.env.JWT_SECRET || 'fallback_secret_interviewiq';
  return { user, token: jwt.sign({ user }, secret, { expiresIn: '1h' }) };
}

module.exports = { guest, resume, jd };
