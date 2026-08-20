const mongoose = require('mongoose');
const User = require('./models/User');
const Resume = require('./models/Resume');
const JobDescription = require('./models/JobDescription');
const Session = require('./models/Session');
const fs = require('fs');
const path = require('path');

// In-memory data structures with automatic JSON file persistence fallback
const memoryUsers = new Map();
const memoryResumes = new Map();
const memoryJobDescriptions = new Map();
const memorySessions = new Map();
const demoSessions = new Map();

function activeDemoSessions() {
  for (const [id, session] of demoSessions) {
    if (session.expiresAt <= Date.now()) demoSessions.delete(id);
  }
  return demoSessions;
}

const DB_FILE = path.join(__dirname, '../../.local_db.json');

const loadMemoryStore = () => {
  try {
    if (fs.existsSync(DB_FILE)) {
      const data = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
      if (Array.isArray(data.users)) {
        data.users.forEach((u) => {
          u.save = async function () {
            memoryUsers.set(this._id, this);
            saveMemoryStore();
            return this;
          };
          memoryUsers.set(u._id, u);
        });
      }
      if (Array.isArray(data.resumes)) {
        data.resumes.forEach((r) => {
          r.save = async function () {
            memoryResumes.set(this._id, this);
            saveMemoryStore();
            return this;
          };
          memoryResumes.set(r._id, r);
        });
      }
      if (Array.isArray(data.jobDescriptions)) {
        data.jobDescriptions.forEach((j) => {
          j.save = async function () {
            memoryJobDescriptions.set(this._id, this);
            saveMemoryStore();
            return this;
          };
          memoryJobDescriptions.set(j._id, j);
        });
      }
      if (Array.isArray(data.sessions)) {
        data.sessions.forEach((s) => {
          s.save = async function () {
            this.updatedAt = new Date();
            memorySessions.set(this._id, this);
            saveMemoryStore();
            return this;
          };
          memorySessions.set(s._id, s);
        });
      }
    }
  } catch (err) {
    console.warn('Could not load local_db.json:', err.message);
  }
};

const saveMemoryStore = () => {
  try {
    const data = {
      users: Array.from(memoryUsers.values()),
      resumes: Array.from(memoryResumes.values()),
      jobDescriptions: Array.from(memoryJobDescriptions.values()),
      sessions: Array.from(memorySessions.values()),
    };
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf8');
  } catch (err) {
    console.warn('Could not save local_db.json:', err.message);
  }
};

loadMemoryStore();

const isDbConnected = () => mongoose.connection.readyState === 1;

// User Store Adapter
const userStore = {
  findByEmail: async (email) => {
    if (!email) return null;
    const cleanEmail = email.trim().toLowerCase();
    if (isDbConnected()) {
      return await User.findOne({ email: cleanEmail });
    }
    for (const u of memoryUsers.values()) {
      if (u.email === cleanEmail) return u;
    }
    return null;
  },

  findById: async (id) => {
    if (!id) return null;
    if (isDbConnected()) {
      return await User.findById(id).select('-passwordHash');
    }
    const user = memoryUsers.get(id.toString());
    if (!user) return null;
    const { passwordHash, ...userWithoutPass } = user;
    return userWithoutPass;
  },

  create: async ({ name, email, passwordHash }) => {
    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanName = (name || '').trim();
    if (isDbConnected()) {
      const u = new User({ name: cleanName, email: cleanEmail, passwordHash });
      await u.save();
      return u;
    }
    const id = new mongoose.Types.ObjectId().toString();
    const user = {
      _id: id,
      name: cleanName,
      email: cleanEmail,
      passwordHash,
      createdAt: new Date(),
      save: async function () {
        memoryUsers.set(this._id, this);
        saveMemoryStore();
        return this;
      },
    };
    memoryUsers.set(id, user);
    saveMemoryStore();
    return user;
  },
};

// Resume Store Adapter
const resumeStore = {
  findById: async (id) => {
    if (!id) return null;
    if (isDbConnected()) {
      return await Resume.findById(id);
    }
    return memoryResumes.get(id.toString()) || null;
  },

  findByIdAndUserId: async (id, userId) => {
    if (!id || !userId) return null;
    if (isDbConnected()) {
      return await Resume.findOne({ _id: id, userId });
    }
    const r = memoryResumes.get(id.toString());
    if (r && r.userId.toString() === userId.toString()) return r;
    return null;
  },

  findLatestByUserId: async (userId) => {
    if (!userId) return null;
    if (isDbConnected()) {
      return await Resume.findOne({ userId }).sort({ createdAt: -1 });
    }
    const userResumes = Array.from(memoryResumes.values())
      .filter((r) => r.userId.toString() === userId.toString())
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    return userResumes[0] || null;
  },

  create: async ({ userId, filename, rawText, parsedData }) => {
    if (isDbConnected()) {
      const r = new Resume({ userId, filename, rawText, parsedData });
      await r.save();
      return r;
    }
    const id = new mongoose.Types.ObjectId().toString();
    const resume = {
      _id: id,
      userId: userId.toString(),
      filename,
      rawText,
      parsedData,
      createdAt: new Date(),
      save: async function () {
        memoryResumes.set(this._id, this);
        saveMemoryStore();
        return this;
      },
    };
    memoryResumes.set(id, resume);
    saveMemoryStore();
    return resume;
  },

  deleteLatestByUserId: async (userId) => {
    if (!userId) return false;
    if (isDbConnected()) {
      const res = await Resume.deleteMany({ userId });
      return res.deletedCount > 0;
    }
    let deleted = false;
    for (const [id, r] of memoryResumes.entries()) {
      if (r.userId.toString() === userId.toString()) {
        memoryResumes.delete(id);
        deleted = true;
      }
    }
    if (deleted) saveMemoryStore();
    return deleted;
  },

  deleteByIdAndUserId: async (id, userId) => {
    if (!id || !userId) return false;
    if (isDbConnected()) {
      const res = await Resume.deleteOne({ _id: id, userId });
      return res.deletedCount > 0;
    }
    const r = memoryResumes.get(id.toString());
    if (r && r.userId.toString() === userId.toString()) {
      memoryResumes.delete(id.toString());
      saveMemoryStore();
      return true;
    }
    return false;
  },
};

// Job Description Store Adapter
const jdStore = {
  findById: async (id) => {
    if (!id) return null;
    if (isDbConnected()) {
      return await JobDescription.findById(id);
    }
    return memoryJobDescriptions.get(id.toString()) || null;
  },

  findByIdAndUserId: async (id, userId) => {
    if (!id || !userId) return null;
    if (isDbConnected()) {
      return await JobDescription.findOne({ _id: id, userId });
    }
    const j = memoryJobDescriptions.get(id.toString());
    if (j && j.userId.toString() === userId.toString()) return j;
    return null;
  },

  findLatestByUserId: async (userId) => {
    if (!userId) return null;
    if (isDbConnected()) {
      return await JobDescription.findOne({ userId }).sort({ createdAt: -1 });
    }
    const userJDs = Array.from(memoryJobDescriptions.values())
      .filter((j) => j.userId.toString() === userId.toString())
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    return userJDs[0] || null;
  },

  create: async ({ userId, title, filename, rawText, parsedData }) => {
    if (isDbConnected()) {
      const jd = new JobDescription({ userId, title, filename, rawText, parsedData });
      await jd.save();
      return jd;
    }
    const id = new mongoose.Types.ObjectId().toString();
    const jd = {
      _id: id,
      userId: userId.toString(),
      title: title || 'Target Role',
      filename: filename || '',
      rawText: rawText || '',
      parsedData: parsedData || {},
      createdAt: new Date(),
      save: async function () {
        memoryJobDescriptions.set(this._id, this);
        saveMemoryStore();
        return this;
      },
    };
    memoryJobDescriptions.set(id, jd);
    saveMemoryStore();
    return jd;
  },

  deleteLatestByUserId: async (userId) => {
    if (!userId) return false;
    if (isDbConnected()) {
      const res = await JobDescription.deleteMany({ userId });
      return res.deletedCount > 0;
    }
    let deleted = false;
    for (const [id, j] of memoryJobDescriptions.entries()) {
      if (j.userId.toString() === userId.toString()) {
        memoryJobDescriptions.delete(id);
        deleted = true;
      }
    }
    if (deleted) saveMemoryStore();
    return deleted;
  },

  deleteByIdAndUserId: async (id, userId) => {
    if (!id || !userId) return false;
    if (isDbConnected()) {
      const res = await JobDescription.deleteOne({ _id: id, userId });
      return res.deletedCount > 0;
    }
    const j = memoryJobDescriptions.get(id.toString());
    if (j && j.userId.toString() === userId.toString()) {
      memoryJobDescriptions.delete(id.toString());
      saveMemoryStore();
      return true;
    }
    return false;
  },
};

// Session Store Adapter
const sessionStore = {
  findByIdAndUserId: async (id, userId) => {
    if (!id || !userId) return null;
    const guestSession = activeDemoSessions().get(id.toString());
    if (guestSession) return guestSession.userId === userId.toString() ? guestSession : null;
    if (isDbConnected()) {
      return await Session.findOne({ _id: id, userId });
    }
    const s = memorySessions.get(id.toString());
    if (s && s.userId.toString() === userId.toString()) {
      return s;
    }
    return null;
  },

  findByUserId: async (userId) => {
    if (!userId) return [];
    const guestSessions = Array.from(activeDemoSessions().values()).filter((session) => session.userId === userId.toString());
    if (guestSessions.length) return guestSessions;
    if (isDbConnected()) {
      return await Session.find({ userId }).sort({ updatedAt: -1 });
    }
    return Array.from(memorySessions.values())
      .filter((s) => s.userId.toString() === userId.toString())
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
  },

  create: async ({ userId, resumeId, jdId, companyPersona, targetRole, currentDifficulty, messages, topicHistory, expiresAt }) => {
    if (!expiresAt && isDbConnected()) {
      const s = new Session({
        userId,
        resumeId,
        jdId,
        companyPersona,
        targetRole,
        currentDifficulty,
        messages,
        topicHistory,
      });
      await s.save();
      return s;
    }
    const store = expiresAt ? activeDemoSessions() : memorySessions;
    if (expiresAt && store.size >= 128) return null;
    const id = new mongoose.Types.ObjectId().toString();
    const session = {
      _id: id,
      userId: userId.toString(),
      expiresAt,
      resumeId: resumeId ? resumeId.toString() : null,
      jdId: jdId ? jdId.toString() : null,
      companyPersona,
      targetRole,
      status: 'active',
      currentDifficulty: currentDifficulty || 'medium',
      messages: messages || [],
      topicHistory: topicHistory || [],
      weakPoints: [],
      skillConfidence: [],
      overallScore: 0,
      reportData: { strengths: [], weaknesses: [], roadmap: [], summary: '' },
      createdAt: new Date(),
      updatedAt: new Date(),
      save: async function () {
        this.updatedAt = new Date();
        if (!expiresAt) {
          memorySessions.set(this._id, this);
          saveMemoryStore();
        }
        return this;
      },
    };
    store.set(id, session);
    if (!expiresAt) saveMemoryStore();
    return session;
  },

  deleteByIdAndUserId: async (id, userId) => {
    if (!id || !userId) return false;
    const guestSession = activeDemoSessions().get(id.toString());
    if (guestSession) return guestSession.userId === userId.toString() && demoSessions.delete(id.toString());
    if (isDbConnected()) {
      const res = await Session.deleteOne({ _id: id, userId });
      return res.deletedCount > 0;
    }
    const s = memorySessions.get(id.toString());
    if (s && s.userId.toString() === userId.toString()) {
      memorySessions.delete(id.toString());
      saveMemoryStore();
      return true;
    }
    return false;
  },
};

module.exports = {
  isDbConnected,
  userStore,
  resumeStore,
  jdStore,
  sessionStore,
};
