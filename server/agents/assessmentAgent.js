import { generateStructuredJson, getConfiguredModel, isGeminiConfigured } from '../services/geminiService.js';
import { evaluateQuiz } from '../tools/quizEvaluator.js';
import { assessmentQuestionsResponseSchema } from '../utils/validation.js';
import { logger } from '../utils/logger.js';

const QUIZ_JSON_SCHEMA = {
  type: 'object',
  properties: {
    disclaimer: { type: 'string' },
    questions: {
      type: 'array',
      minItems: 5,
      maxItems: 5,
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          concept: { type: 'string' },
          question: { type: 'string' },
          options: { type: 'array', items: { type: 'string' }, minItems: 4, maxItems: 4 },
          correctIndex: { type: 'integer', minimum: 0, maximum: 3 },
          explanation: { type: 'string' },
        },
        required: ['id', 'concept', 'question', 'options', 'correctIndex', 'explanation'],
      },
    },
  },
  required: ['questions'],
};

function buildFallbackQuiz({ subject, topic, language, reason }) {
  const cleanTopic = (topic || subject || 'this topic').trim();
  const lower = `${subject} ${cleanTopic}`.toLowerCase();
  const langNote =
    language && language !== 'English'
      ? ` (Fallback quiz shown in English because live Gemini generation was unavailable for ${language}.)`
      : '';
  const disclaimer = `Short 5-question diagnostic check (not a scientifically validated assessment). Fallback questions used because: ${reason}.${langNote}`;

  if (lower.includes('conditional') || lower.includes('if') || lower.includes('else') || lower.includes('branch')) {
    return {
      isFallback: true,
      fallbackReason: reason,
      disclaimer,
      questions: [
        {
          id: 'q1',
          concept: 'if-statement syntax & truthiness',
          question: `In ${cleanTopic}, when does the body of an \`if\` statement execute?`,
          options: [
            'Only when its condition evaluates to True',
            'Every time the program starts',
            'Only when the condition is False',
            'Only inside a loop',
          ],
          correctIndex: 0,
          explanation: 'An if-block executes only when its boolean condition evaluates to True.',
        },
        {
          id: 'q2',
          concept: 'if-else branching',
          question: 'When does the `else` branch execute in an `if / else` block?',
          options: [
            'Always after the if block',
            'Only when the preceding if/elif conditions are False',
            'Only when the if condition is True',
            'Before the if condition is checked',
          ],
          correctIndex: 1,
          explanation: 'The else branch acts as the default fallback when all preceding conditions are False.',
        },
        {
          id: 'q3',
          concept: 'elif / else-if chaining',
          question: 'Why do we use `elif` (or `else if`) instead of multiple independent `if` statements?',
          options: [
            'To make the program run slower',
            'To stop checking remaining branches once one condition matches',
            'Because `if` cannot compare numbers',
            'To repeat the block multiple times',
          ],
          correctIndex: 1,
          explanation: 'Chained elif branches are mutually exclusive: only the first matching branch runs.',
        },
        {
          id: 'q4',
          concept: 'Logical operators (and / or)',
          question: 'If `x = 7`, what does `(x > 5 and x < 10)` evaluate to?',
          options: ['False', 'True', '7', 'Error'],
          correctIndex: 1,
          explanation: 'Both `7 > 5` and `7 < 10` are True, so `and` returns True.',
        },
        {
          id: 'q5',
          concept: 'Nested conditionals & boundary checks',
          question: 'What is a common mistake when writing conditions like `if score >= 60:` followed by `elif score >= 80:`?',
          options: [
            'Checking the broader condition first prevents the stricter 80+ branch from ever running',
            'Using >= instead of == causes syntax errors',
            'elif requires a loop',
            'There is no issue with ordering',
          ],
          correctIndex: 0,
          explanation: 'A score of 85 matches `score >= 60` first, so the `>= 80` check must come before `>= 60`.',
        },
      ],
    };
  }

  if (lower.includes('loop') || lower.includes('iteration') || lower.includes('for') || lower.includes('while')) {
    return {
      isFallback: true,
      fallbackReason: reason,
      disclaimer,
      questions: [
        {
          id: 'q1',
          concept: 'For-loop iteration',
          question: `In Python, what sequence of numbers does range(4) generate in a for-loop on "${cleanTopic}"?`,
          options: ['0, 1, 2, 3', '1, 2, 3, 4', '0, 1, 2, 3, 4', '1, 2, 3'],
          correctIndex: 0,
          explanation: 'range(4) starts at 0 by default and stops before 4, yielding 0, 1, 2, 3.',
        },
        {
          id: 'q2',
          concept: 'While-loop termination',
          question: 'When does a while-loop stop executing?',
          options: [
            'After running 5 times',
            'When its boolean condition evaluates to False',
            'When a variable reaches 100',
            'Immediately after the first iteration',
          ],
          correctIndex: 1,
          explanation: 'A while-loop repeats while its condition is True and stops when it becomes False.',
        },
        {
          id: 'q3',
          concept: 'Loop control (break)',
          question: 'What does the `break` statement do inside a loop?',
          options: [
            'Skips only the current iteration',
            'Restarts the loop from the beginning',
            'Exits the loop immediately',
            'Pauses the loop for 1 second',
          ],
          correctIndex: 2,
          explanation: '`break` terminates the innermost loop immediately.',
        },
        {
          id: 'q4',
          concept: 'Loop control (continue)',
          question: 'What does the `continue` statement do inside a for-loop?',
          options: [
            'Ends the program',
            'Skips the rest of the current iteration and moves to the next item',
            'Exits the loop permanently',
            'Creates an infinite loop',
          ],
          correctIndex: 1,
          explanation: '`continue` jumps to the next iteration of the loop.',
        },
        {
          id: 'q5',
          concept: 'Accumulator pattern',
          question: 'If `total = 0` and we run `for x in [2, 4, 6]: total += x`, what is `total`?',
          options: ['6', '10', '12', '24'],
          correctIndex: 2,
          explanation: '2 + 4 + 6 equals 12.',
        },
      ],
    };
  }

  return {
    isFallback: true,
    fallbackReason: reason,
    disclaimer,
    questions: [
      {
        id: 'q1',
        concept: `Core definitions in ${cleanTopic}`,
        question: `What is the best first step when building a strong foundation in ${cleanTopic}?`,
        options: [
          'Understand the core definitions and simple examples before complex problems',
          'Memorize advanced formulas without examples',
          'Skip foundational concepts completely',
          'Avoid checking mistakes after practice',
        ],
        correctIndex: 0,
        explanation: 'Understanding core definitions and simple examples builds a reliable mental model.',
      },
      {
        id: 'q2',
        concept: `Worked examples in ${cleanTopic}`,
        question: `How do worked examples help you master ${cleanTopic}?`,
        options: [
          'They show each step and why a rule applies',
          'They replace the need for any practice',
          'They only help experts',
          'They hide edge cases',
        ],
        correctIndex: 0,
        explanation: 'Tracing worked examples reveals how concepts apply step by step.',
      },
      {
        id: 'q3',
        concept: `Common mistakes in ${cleanTopic}`,
        question: `When solving a problem in ${cleanTopic} and getting the wrong output, what should you check first?`,
        options: [
          'Delete everything immediately',
          'Trace inputs, assumptions, and boundary conditions step by step',
          'Guess a random answer',
          'Skip the topic permanently',
        ],
        correctIndex: 1,
        explanation: 'Tracing inputs and boundary conditions quickly reveals conceptual gaps.',
      },
      {
        id: 'q4',
        concept: `Guided practice in ${cleanTopic}`,
        question: `Which study habit leads to stronger retention in ${cleanTopic}?`,
        options: [
          'Passive re-reading only once',
          'Short daily sessions combining explanation, active exercises, and revision',
          'Cramming once a month',
          'Never testing yourself',
        ],
        correctIndex: 1,
        explanation: 'Combining explanation with active practice and spaced revision improves recall.',
      },
      {
        id: 'q5',
        concept: `Applying ${cleanTopic}`,
        question: `Once you score 80%+ on basic ${cleanTopic} exercises, what is a good next step?`,
        options: [
          'Try applied multi-step problems or progress to the next related concept',
          'Stop studying completely',
          'Repeat only the easiest question forever',
          'Ignore feedback',
        ],
        correctIndex: 0,
        explanation: 'Advancing to applied problems consolidates understanding.',
      },
    ],
  };
}

export async function generateDiagnosticQuiz({
  subject,
  topic,
  learningGoal,
  weakAreas,
  educationLevel,
  language = 'English',
  demoMode = false,
}) {
  if (demoMode || !isGeminiConfigured()) {
    return buildFallbackQuiz({
      subject,
      topic,
      language,
      reason: demoMode ? 'Demo mode active' : 'GEMINI_API_KEY not configured',
    });
  }

  const systemInstruction = [
    'You are the Assessment Agent for ShikshaSetu AI, an educational assistant for students.',
    'Generate exactly 5 multiple-choice diagnostic questions tailored to the student level and topic.',
    `Write question text and explanations in ${language} if appropriate, while keeping technical keywords, code snippets, and identifiers accurate.`,
    'If translation of a technical term is uncertain, keep the English technical term in parentheses.',
    'Never claim this 5-question quiz is a scientifically validated assessment.',
  ].join(' ');

  const prompt = [
    `Subject: ${subject}`,
    `Topic: ${topic}`,
    `Student Education Level: ${educationLevel || 'High School'}`,
    `Learning Goal: ${learningGoal}`,
    `Reported Difficulty / Weak Areas: ${weakAreas || 'None specified'}`,
    `Preferred Language: ${language}`,
    'Create 5 diagnostic multiple-choice questions (id: q1..q5), each testing a distinct sub-concept with 4 options and 1 correctIndex (0-3).',
  ].join('\n');

  try {
    const result = await generateStructuredJson({
      systemInstruction,
      prompt,
      jsonSchema: QUIZ_JSON_SCHEMA,
      zodSchema: assessmentQuestionsResponseSchema,
    });

    return {
      isFallback: false,
      modelUsed: getConfiguredModel(),
      disclaimer:
        result.disclaimer ||
        'This 5-question diagnostic check helps identify initial focus areas and is not a scientifically validated assessment.',
      questions: result.questions,
    };
  } catch (err) {
    logger.warn('Assessment Agent falling back after Gemini error', { error: err.message });
    return buildFallbackQuiz({
      subject,
      topic,
      language,
      reason: err.message,
    });
  }
}

export function evaluateDiagnosticQuiz({ questions, answers, subject, topic }) {
  const result = evaluateQuiz(questions, answers);
  return {
    subject: subject || '',
    topic: topic || '',
    ...result,
  };
}
