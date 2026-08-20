const { calculateNextDifficulty, evaluateAndGenerateFollowup, generateInitialQuestion, PERSONAS } = require('../src/services/adaptiveEngine');

describe('calculateNextDifficulty', () => {
  it('escalates from easy to medium on a strong score', () => {
    expect(calculateNextDifficulty('easy', 4)).toBe('medium');
  });

  it('escalates from medium to hard on a strong score', () => {
    expect(calculateNextDifficulty('medium', 5)).toBe('hard');
  });

  it('stays at hard on a strong score', () => {
    expect(calculateNextDifficulty('hard', 4)).toBe('hard');
  });

  it('backs off from hard to medium on a weak score', () => {
    expect(calculateNextDifficulty('hard', 2)).toBe('medium');
  });

  it('backs off from medium to easy on a weak score', () => {
    expect(calculateNextDifficulty('medium', 1)).toBe('easy');
  });

  it('stays at easy on a weak score', () => {
    expect(calculateNextDifficulty('easy', 2)).toBe('easy');
  });

  it('holds difficulty steady on an average score', () => {
    expect(calculateNextDifficulty('medium', 3)).toBe('medium');
    expect(calculateNextDifficulty('easy', 3)).toBe('easy');
    expect(calculateNextDifficulty('hard', 3)).toBe('hard');
  });
});

describe('PERSONAS', () => {
  it('defines all personas referenced by the client including Custom', () => {
    expect(Object.keys(PERSONAS).sort()).toEqual(['Amazon', 'Custom', 'General', 'Google', 'Startup']);
  });

  it('gives every persona a name, description, and style', () => {
    Object.values(PERSONAS).forEach((persona) => {
      expect(persona.name).toBeTruthy();
      expect(persona.description).toBeTruthy();
      expect(persona.style).toBeTruthy();
    });
  });
});

const interview = {
  persona: 'Google', targetRole: 'Software Engineer', currentDifficulty: 'medium',
  previousQuestion: 'How does the cache work?', candidateAnswer: 'We set an expiration.',
};

test.each([[9, 5, 'hard'], [-2, 1, 'easy']])(
  'bounds score %s to %s and selects %s difficulty',
  async (raw, score, nextDifficulty) => {
    const result = await evaluateAndGenerateFollowup(interview, async () => ({ score: raw, nextQuestion: 'Follow-up?' }));
    expect(result).toMatchObject({ score, nextDifficulty, nextQuestion: 'Follow-up?' });
  },
);

test('uses a persona-specific opening prompt', async () => {
  const prompts = [];
  const complete = async ({ systemPrompt }) => {
    prompts.push(systemPrompt);
    return { greeting: 'Welcome', question: 'How did you build it?' };
  };
  await generateInitialQuestion({ ...interview, persona: 'Google' }, complete);
  await generateInitialQuestion({ ...interview, persona: 'Amazon' }, complete);
  expect(prompts[0]).toMatch(/algorithmic|complexity/i);
  expect(prompts[1]).toMatch(/STAR method/);
});

test('passes an earlier weak topic to the model for retesting', async () => {
  const result = await evaluateAndGenerateFollowup({
    ...interview,
    sessionHistory: [
      { role: 'candidate', score: 2, content: 'Not sure how JWT refresh tokens work', evaluation: 'Revisit JWT lifetimes.' },
      { role: 'candidate', score: 5, content: 'Database indexes reduce scans', evaluation: 'Good.' },
    ],
  }, async ({ systemPrompt }) => {
    expect(systemPrompt).toContain('Revisit JWT lifetimes.');
    expect(systemPrompt).toContain('circle back');
    expect(systemPrompt).not.toContain('Database indexes reduce scans');
    return { score: 3, nextQuestion: 'How would you rotate a JWT refresh token?', topic: 'JWT lifetimes' };
  });
  expect(result.nextQuestion).toContain('rotate a JWT refresh token');
});
