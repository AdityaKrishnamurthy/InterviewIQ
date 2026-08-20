const request = require('supertest');
const app = require('../src/app');
const { resumeStore, jdStore } = require('../src/db');

test('keeps resume, job description and session data scoped to the owner', async () => {
  vi.stubEnv('GROQ_API_KEY', '');
  vi.stubEnv('GEMINI_API_KEY', '');
  try {
    const makeUser = async (name) => (await request(app).post('/api/auth/register')
      .send({ name, email: `${name}@example.test`, password: 'test-password' }).expect(200)).body;
    const a = await makeUser('candidate-a');
    const b = await makeUser('candidate-b');
    const authA = `Bearer ${a.token}`;
    const authB = `Bearer ${b.token}`;
    const resume = await resumeStore.create({
      userId: a.user.id, filename: 'example.pdf',
      parsedData: { skills: ['Redis'], projects: [{ name: 'Owner-only project' }] },
    });
    const jd = await jdStore.create({
      userId: a.user.id, title: 'Owner Role',
      parsedData: { roleTitle: 'Owner Role', requiredSkills: ['Redis'] },
    });
    await request(app).get('/api/resume/latest').set('Authorization', authB).expect(404);
    await request(app).get('/api/jd/latest').set('Authorization', authB).expect(404);
    const context = { resumeId: resume.id, jdId: jd.id, companyPersona: 'Custom' };
    const other = await request(app).post('/api/session/start').set('Authorization', authB).send(context).expect(201);
    expect(other.body.session).toMatchObject({ resumeId: null, jdId: null, targetRole: 'Software Engineer' });
    expect(other.body.session.messages[0].content).not.toContain('Owner-only');

    const opened = await request(app).post('/api/session/start').set('Authorization', authA).send(context).expect(201);
    const id = opened.body.session._id;
    expect(opened.body.session).toMatchObject({ resumeId: resume.id, jdId: jd.id, targetRole: 'Owner Role' });
    await request(app).get(`/api/session/${id}`).set('Authorization', authB).expect(404);
    await request(app).get(`/api/session/${id}/report`).set('Authorization', authB).expect(404);
    await request(app).delete(`/api/session/${id}`).set('Authorization', authB).expect(404);
    await request(app).post('/api/session/answer').set('Authorization', authB)
      .send({ sessionId: id, answer: 'An unauthorized answer' }).expect(404);

    const answered = await request(app).post('/api/session/answer').set('Authorization', authA)
      .send({ sessionId: id, answer: 'Redis stores transient entries.' }).expect(200);
    expect(answered.body.evaluation.providerNotice).toMatch(/AI providers are unavailable/);
    const complete = await request(app).post(`/api/session/${id}/complete`).set('Authorization', authA).expect(200);
    expect(complete.body.session.status).toBe('completed');
    expect(complete.body.report.skillConfidence).toMatchObject([{ skill: 'Redis' }]);
  } finally {
    vi.unstubAllEnvs();
  }
});
