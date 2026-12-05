/**
 * Deterministic quiz evaluator.
 * Evaluates student answers against the stored diagnostic/practice questions,
 * identifies weak and strong concepts, and applies transparent adjustable learning heuristics.
 */
export function evaluateQuiz(questions, answers) {
  if (!Array.isArray(questions) || questions.length === 0) {
    throw new Error('Cannot evaluate quiz: no questions provided');
  }

  let correctCount = 0;
  const weakConceptSet = new Set();
  const strongConceptSet = new Set();
  const breakdown = [];

  for (const q of questions) {
    const selectedIndex = answers?.[q.id];
    const isCorrect = Number(selectedIndex) === Number(q.correctIndex);
    if (isCorrect) {
      correctCount += 1;
      if (q.concept) strongConceptSet.add(q.concept);
    } else if (q.concept) {
      weakConceptSet.add(q.concept);
    }

    breakdown.push({
      questionId: q.id,
      concept: q.concept,
      selectedIndex: selectedIndex ?? null,
      correctIndex: q.correctIndex,
      isCorrect,
      explanation: q.explanation || '',
    });
  }

  // If a concept appeared in both correct and incorrect questions, keep it in weakConcepts only
  for (const weak of weakConceptSet) {
    strongConceptSet.delete(weak);
  }

  const totalQuestions = questions.length;
  const score = Math.round((correctCount / totalQuestions) * 100);
  const weakConcepts = Array.from(weakConceptSet);
  const strongConcepts = Array.from(strongConceptSet);

  let heuristicBand = 'foundation';
  let recommendedNextStep = '';
  let recommendation = '';

  if (score < 60) {
    heuristicBand = 'foundation';
    recommendedNextStep = 'Foundational revision with beginner-friendly examples';
    recommendation =
      'Score below 60%: Foundational revision recommended — start with beginner-friendly explanations and guided examples before attempting harder problems. (Adjustable product heuristic, not a scientifically validated threshold.)';
  } else if (score < 80) {
    heuristicBand = 'practice';
    recommendedNextStep = 'Additional guided practice on weak concepts';
    recommendation =
      'Score 60%–79%: Additional guided practice recommended — review missed concepts and complete targeted exercises. (Adjustable product heuristic, not a scientifically validated threshold.)';
  } else {
    heuristicBand = 'advance';
    recommendedNextStep = 'Progress to the next concept or applied challenges';
    recommendation =
      'Score 80% or above: Strong grasp! Suggested next step is progressing to the next concept or tackling applied challenges. (Adjustable product heuristic, not a scientifically validated threshold.)';
  }

  return {
    score,
    correctCount,
    totalQuestions,
    weakConcepts,
    strongConcepts,
    heuristicBand,
    recommendedNextStep,
    feedback: recommendation,
    breakdown,
  };
}
