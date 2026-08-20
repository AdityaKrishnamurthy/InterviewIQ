const { generateCompletion } = require('../src/services/aiProvider');

const error = () => Response.json({ error: { message: 'Test provider rejected the request' } }, { status: 400 });
const successful = () => Response.json({
  candidates: [{ content: { parts: [{ text: '{"result":"gemini"}' }], role: 'model' }, finishReason: 'STOP' }],
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

test.each([false, true])('uses Gemini after Groq fails, Gemini error %s', async (geminiError) => {
  vi.stubEnv('GROQ_API_KEY', 'test-only-groq');
  vi.stubEnv('GEMINI_API_KEY', 'test-only-gemini');
  const hosts = [];
  vi.stubGlobal('fetch', vi.fn(async (input) => {
    const host = new URL(input.url || input).hostname;
    hosts.push(host);
    return host === 'api.groq.com' || geminiError ? error() : successful();
  }));
  const completion = generateCompletion({ userPrompt: 'Return a result', jsonMode: true });
  if (geminiError) await expect(completion).rejects.toThrow('No active AI provider available');
  else await expect(completion).resolves.toEqual({ result: 'gemini' });
  expect(hosts).toEqual(['api.groq.com', 'generativelanguage.googleapis.com']);
});
