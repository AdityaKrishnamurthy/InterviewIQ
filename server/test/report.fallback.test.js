const { fallbackReport, generateTruthfulnessAndReport } = require('../src/services/report');

describe('fallbackReport', () => {
  it('converts an average 1-5 score into a 0-100 overall score', () => {
    const qaPairs = [{ score: 5 }, { score: 5 }, { score: 5 }];
    const result = fallbackReport({ claimedSkills: ['React'], qaPairs });
    expect(result.overallScore).toBe(100);
  });

  it('produces 20 when every answer scored the minimum', () => {
    const qaPairs = [{ score: 1 }, { score: 1 }];
    const result = fallbackReport({ claimedSkills: ['React'], qaPairs });
    expect(result.overallScore).toBe(20);
  });

  it('falls back to a neutral 3.5 average when no scores are present', () => {
    const result = fallbackReport({ claimedSkills: ['React'], qaPairs: [] });
    expect(result.overallScore).toBe(70);
  });

  it('ignores qa pairs without a numeric score', () => {
    const qaPairs = [{ score: 5 }, { score: undefined }, { score: 5 }];
    const result = fallbackReport({ claimedSkills: ['React'], qaPairs });
    expect(result.overallScore).toBe(100);
  });

  it('produces one skillConfidence entry per claimed skill', () => {
    const claimedSkills = ['React', 'Node.js', 'MongoDB'];
    const result = fallbackReport({ claimedSkills, qaPairs: [{ score: 4 }] });
    expect(result.skillConfidence).toHaveLength(3);
    result.skillConfidence.forEach((entry) => {
      expect(claimedSkills).toContain(entry.skill);
      expect(['strong', 'moderate', 'weak']).toContain(entry.status);
    });
  });

  it('always returns the required report shape', () => {
    const result = fallbackReport({ claimedSkills: ['React'], qaPairs: [] });
    expect(result).toHaveProperty('overallScore');
    expect(result).toHaveProperty('summary');
    expect(Array.isArray(result.strengths)).toBe(true);
    expect(Array.isArray(result.weaknesses)).toBe(true);
    expect(Array.isArray(result.roadmap)).toBe(true);
  });
});

test('lowers confidence for missing claims and raises it for consistent scored answers', async () => {
  const report = await generateTruthfulnessAndReport({
    resumeData: { skills: ['PostgreSQL', 'React', 'C++'] },
    sessionMessages: [
      { role: 'interviewer', content: 'How did you store records?' },
      { role: 'candidate', content: 'PostgreSQL enforces a unique index.', score: 4 },
      { role: 'interviewer', content: 'How do concurrent writes work?' },
      { role: 'candidate', content: 'PostgreSQL handles conflicts at the transaction boundary.', score: 5 },
      { role: 'interviewer', content: 'What about C++?' },
      { role: 'candidate', content: 'I used C for this project.', score: 2 },
    ],
    useAI: false,
  });
  expect(report.skillConfidence.map(({ skill, score, status }) => [skill, score, status]))
    .toEqual([['PostgreSQL', 5, 'strong'], ['React', 1, 'weak'], ['C++', 1, 'weak']]);
});

test('keeps the auditor report shape when a model omits optional sections', async () => {
  const report = await generateTruthfulnessAndReport({
    resumeData: { skills: ['React'] },
    sessionMessages: [
      { role: 'interviewer', content: 'What did you build with React?' },
      { role: 'candidate', content: 'A reporting UI with memoized selectors.', score: 4 },
    ],
  }, async ({ systemPrompt }) => {
    expect(systemPrompt).toContain('Claimed Resume Skills');
    expect(systemPrompt).toContain('memoized selectors');
    return { summary: 'Reviewed React trade-offs.' };
  });
  expect(report).toEqual({
    overallScore: 80, summary: 'Reviewed React trade-offs.',
    skillConfidence: [], strengths: [], weaknesses: [], roadmap: [],
  });
});
