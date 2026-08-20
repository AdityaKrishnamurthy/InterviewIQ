const { generateCompletion } = require('./aiProvider');

const PERSONAS = {
  Google: {
    name: 'Google Technical Interviewer',
    description: 'Algorithms-heavy, focuses on data structures, algorithmic complexity (Big-O), system trade-offs, and edge cases.',
    style: 'Analytical, inquisitive about time/space complexity, asks deep questions about optimization.',
  },
  Amazon: {
    name: 'Amazon Leadership & System Design Interviewer',
    description: 'Focuses on Leadership Principles (Customer Obsession, Ownership, Deep Dive) using STAR method and scalable architecture.',
    style: 'Structured, demands concrete examples of past technical decisions and failure recovery.',
  },
  Startup: {
    name: 'High-Growth Startup Tech Lead',
    description: 'Projects-heavy, focuses on rapid delivery, architecture choices, real-world trade-offs, and tech stack mastery.',
    style: 'Pragmatic, fast-paced, asks deep questions on candidate resume projects and production bugs.',
  },
  General: {
    name: 'Senior Full-Stack Engineer',
    description: 'Balanced technical interview covering CS fundamentals, coding, system design, and resume projects.',
    style: 'Encouraging, clear, structured technical evaluation.',
  },
  Custom: {
    name: 'Role & Profile Tailored Interviewer',
    description: 'Custom interviewer tailored to your uploaded Job Description and Resume, specifically evaluating your qualifications for this exact position.',
    style: 'Role-focused, rigorous, directly cross-examining candidate resume projects against the requirements and responsibilities in the Job Description.',
  },
};

/**
 * Calculates next difficulty level based on candidate score (1-5)
 */
const calculateNextDifficulty = (currentDifficulty, score) => {
  if (score >= 4) {
    if (currentDifficulty === 'easy') return 'medium';
    if (currentDifficulty === 'medium') return 'hard';
    return 'hard';
  } else if (score <= 2) {
    if (currentDifficulty === 'hard') return 'medium';
    if (currentDifficulty === 'medium') return 'easy';
    return 'easy';
  }
  return currentDifficulty;
};

/**
 * Generates initial greeting and first interview question tailored to persona, resume deep-dive, and target JD
 */
const generateInitialQuestion = async ({ persona, targetRole, resumeData, jdData }, complete = generateCompletion) => {
  const personaInfo = PERSONAS[persona] || PERSONAS.General;

  const skillsText = resumeData?.skills?.join(', ') || 'General Software Engineering';
  const projectsText =
    resumeData?.projects
      ?.map((p) => `Project "${p.name}": ${p.description} (Tech: ${p.techStack?.join(', ') || 'N/A'})`)
      .join('\n') || 'No projects listed';

  const jdContext = jdData ? `
Target Job Description (JD) Requirements:
- Position: ${jdData.roleTitle || targetRole}
- Required Tech Stack & Skills: ${jdData.requiredSkills?.join(', ') || 'N/A'}
- Key Responsibilities: ${jdData.responsibilities?.join('; ') || 'N/A'}
- Experience Level: ${jdData.experienceLevel || 'N/A'}
` : '';

  const systemPrompt = `You are a ${personaInfo.name} interviewing a candidate for a ${targetRole} position.
Style: ${personaInfo.style}
Focus: ${personaInfo.description}

Candidate Resume Profile:
- Demonstrated Skills: ${skillsText}
- Resume Projects for Deep Dive:
${projectsText}
${jdContext}
Task:
Generate the opening turn of this technical interview.
${jdData ? 'You MUST cross-reference the candidate\'s resume projects against the Target Job Description (JD) requirements, tailoring the initial deep-dive question to assess how the candidate\'s past projects match the JD\'s core technical demands.' : 'You MUST conduct a Resume Deep Dive on one of their projects.'}
1. Provide a warm 1-sentence welcome for the ${targetRole} interview.
2. Select one specific project or core skill from their resume (aligning with the JD requirements if provided) and ask a deep-dive question about architecture, design trade-offs, or implementation choices (Difficulty: Medium).

Return ONLY a JSON object:
{
  "greeting": "Welcome to your ${targetRole} technical interview...",
  "question": "Your deep-dive question here...",
  "topic": "Project or Skill Topic Name"
}`;

  const userPrompt = `Generate initial greeting and first resume deep-dive question for ${targetRole}.`;

  try {
    const parsed = await complete({
      systemPrompt,
      userPrompt,
      jsonMode: true,
    });

    return {
      content: `${parsed.greeting}\n\n${parsed.question}`,
      topic: parsed.topic || 'Resume Deep Dive',
    };
  } catch (err) {
    console.warn('AI initial question warning, using fallback:', err.message);
    const firstProject = resumeData?.projects?.[0]?.name || 'your latest technical project';
    return {
      content: `Welcome to your ${targetRole} technical interview with the ${personaInfo.name} persona!\n\nTo kick off our resume deep-dive, walk me through the architecture of ${firstProject}. What key technical trade-offs did you make during implementation?`,
      topic: firstProject,
    };
  }
};

/**
 * Evaluates candidate answer and generates adaptive follow-up question with Interview Memory & JD Context
 */
const evaluateAndGenerateFollowup = async ({
  persona,
  targetRole,
  resumeData,
  jdData,
  currentDifficulty,
  previousQuestion,
  candidateAnswer,
  sessionHistory = [],
  useAI = true,
}, complete = generateCompletion) => {
  const personaInfo = PERSONAS[persona] || PERSONAS.General;

  // Extract interview memory: weak points (candidate turns where score <= 2)
  const weakMemory = sessionHistory
    .filter((m) => m.role === 'candidate' && typeof m.score === 'number' && m.score <= 2)
    .map((m) => `Topic: ${m.topic || 'Earlier question'}, Response snippet: "${m.content.slice(0, 80)}...", Feedback: "${m.evaluation}"`);

  const memoryContext =
    weakMemory.length > 0
      ? `\nInterview Memory (Candidate's Earlier Weak Points in Session):\n- ${weakMemory.join('\n- ')}\n`
      : '';

  const jdContext = jdData ? `
Target Job Description (JD) Requirements:
- Position: ${jdData.roleTitle || targetRole}
- Required Tech Stack & Skills: ${jdData.requiredSkills?.join(', ') || 'N/A'}
- Key Responsibilities: ${jdData.responsibilities?.join('; ') || 'N/A'}
` : '';

  const systemPrompt = `You are a ${personaInfo.name} interviewing a candidate for a ${targetRole} role.
Style: ${personaInfo.style}
Focus: ${personaInfo.description}
Current Difficulty: ${currentDifficulty}

Previous Question Asked:
"${previousQuestion}"

Candidate Answer:
"${candidateAnswer}"

Candidate Resume Context:
Skills: ${resumeData?.skills?.join(', ') || 'N/A'}
Projects: ${resumeData?.projects?.map((p) => p.name).join(', ') || 'N/A'}
${jdContext}
${memoryContext}
Tasks:
1. Evaluate the candidate's answer on a 1-5 scale (1 = poor, 3 = average, 5 = exceptional).
2. Write a 2-sentence feedback evaluation detailing technical strengths or gaps (referencing JD requirements where appropriate).
3. Generate the NEXT follow-up question adapting difficulty dynamically:
   - If score >= 4: Increase challenge (e.g. scaling, edge cases, failure recovery).
   - If score <= 2: Simplify or pivot to core fundamentals.
   - If score == 3: Explore deeper or move to a lateral technical topic.
   - If a Job Description is provided, align questions to evaluate required competencies from the JD.
   - INTERVIEW MEMORY INSTRUCTION: If candidate struggled earlier in this session on a specific topic (see Interview Memory), occasionally circle back to re-test their understanding of that concept in a new context.

Return ONLY raw JSON:
{
  "score": 4,
  "evaluation": "Clear explanation of backend architecture, but lacked specifics on database indexing.",
  "nextQuestion": "Follow-up question string...",
  "topic": "System Scalability"
}`;

  const userPrompt = `Evaluate candidate answer and generate next adaptive question.`;

  if (!useAI) return fallbackFollowup(candidateAnswer, currentDifficulty);
  try {
    const parsed = await complete({
      systemPrompt,
      userPrompt,
      jsonMode: true,
    });

    const score = Math.max(1, Math.min(5, Number(parsed.score) || 3));
    const nextDifficulty = calculateNextDifficulty(currentDifficulty, score);

    return {
      score,
      evaluation: parsed.evaluation || 'Answer evaluated.',
      nextQuestion: parsed.nextQuestion || 'How would you optimize this implementation further?',
      nextDifficulty,
      topic: parsed.topic || 'Technical Deep-Dive',
    };
  } catch (err) {
    console.warn('AI evaluation warning, using fallback:', err.message);
    return { ...fallbackFollowup(candidateAnswer, currentDifficulty), providerUnavailable: true };
  }
};

function fallbackFollowup(candidateAnswer, currentDifficulty) {
  const wordCount = candidateAnswer.trim().split(/\s+/).filter(Boolean).length;
  const score = wordCount > 30 ? 4 : wordCount < 10 ? 2 : 3;
  const nextDifficulty = calculateNextDifficulty(currentDifficulty, score);
  const questions = {
    hard: 'How would you scale this design to handle 100x traffic while maintaining sub-50ms latency?',
    medium: 'What potential failure modes or memory leaks could occur, and how would you prevent them?',
    easy: 'Could you explain the core fundamentals and time complexity of your approach?',
  };
  return {
    score,
    evaluation: 'Practice score based on answer length. Explain your reasoning and the trade-offs you considered.',
    nextQuestion: questions[nextDifficulty],
    nextDifficulty,
    topic: 'Technical Deep-Dive',
  };
}

module.exports = {
  PERSONAS,
  calculateNextDifficulty,
  generateInitialQuestion,
  evaluateAndGenerateFollowup,
};
