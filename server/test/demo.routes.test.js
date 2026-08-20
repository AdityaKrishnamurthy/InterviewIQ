const request = require('supertest');
const app = require('../src/app');

test('health probe is public and bypasses caching', async () => {
  const response = await request(app).get('/api/ping').expect(200);
  expect(response.body).toEqual({ status: 'ok' });
  expect(response.headers['cache-control']).toBe('no-store');
});

test('starts a private guest interview and generates the sample report', async () => {
  const first = (await request(app).post('/api/session/demo').expect(201)).body;
  const second = (await request(app).post('/api/session/demo').expect(201)).body;
  expect(first.user.id).not.toBe(second.user.id);
  expect(first.session.messages[0].content).toContain('Volunteer Shift Scheduler');
  expect(first.session.targetRole).toBe('Backend Engineer');
  const auth = `Bearer ${first.token}`;
  const other = `Bearer ${second.token}`;
  const url = `/api/session/${first.session._id}`;
  await request(app).get('/api/auth/me').set('Authorization', auth).expect(200);
  await request(app).get(`${url}/report`).set('Authorization', other).expect(404);
  await request(app).post('/api/jd/upload').set('Authorization', auth).send({}).expect(403);
  const answered = await request(app).post('/api/session/answer').set('Authorization', auth)
    .send({ sessionId: first.session._id, answer: 'A database constraint.' }).expect(200);
  expect(answered.body.evaluation.newDifficulty).toBe('easy');
  const completed = await request(app).post(`${url}/complete`).set('Authorization', auth).expect(200);
  expect(completed.body.report.skillConfidence.map((entry) => entry.skill))
    .toEqual(['JavaScript', 'PostgreSQL', 'REST APIs']);
});
