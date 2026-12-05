import { generateStructuredJson, getConfiguredModel, isGeminiConfigured } from '../services/geminiService.js';
import { evaluateQuiz } from '../tools/quizEvaluator.js';
import { assessmentQuestionsResponseSchema } from '../utils/validation.js';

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

function buildDemoQuiz(topic, language) {
  const langNote =
    language && language !== 'English'
      ? ` (Demo mode: displayed in English; live Gemini mode generates ${language} explanations.)`
      : '';
  return {
    isFallback: true,
    fallbackReason: 'Demo mode or GEMINI_API_KEY not configured',
    disclaimer: `Short 5-question diagnostic check (not a scientifically validated assessment).${langNote}`,
    questions: [
      {
        id: 'q1',
        concept: 'For-loop iteration',
        question: `In Python, what sequence of numbers does range(4) generate in a for-loop on "${topic}"?`,
        options: ['0, 1, 2, 3', '1, 2, 3, 4', '0, 1, 2, 3, 4', '1, 2, 3'],
        correctIndex: 0,
        explanation: 'range(4) starts at 0 by default and stops before 4, yielding 0, 1, 2, 3.',
      },
      {
        id: 'q2',
        concept: 'While-loop termination',
        question: 'When does a Python while-loop stop executing?',
        options: [
          'After running 5 times',
          'When its boolean condition evaluates to False',
          'When a variable reaches 100',
          'Immediately after the first iteration',
        ],
        correctIndex: 1,
        explanation: 'A while-loop repeats as long as its condition is True and stops when it becomes False.',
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
    return buildDemoQuiz(topic, language);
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
}

export function evaluateDiagnosticQuiz({ questions, answers, subject, topic }) {
  const result = evaluateQuiz(questions, answers);
  return {
    subject: subject || '',
    topic: topic || '',
    ...result,
  };
}
