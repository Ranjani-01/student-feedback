/**
 * AI Sentiment Analysis Service
 * Rule-based NLP sentiment analysis (no external API required)
 * Analyzes feedback comments to classify as positive/neutral/negative
 */

const POSITIVE_WORDS = [
  'excellent', 'amazing', 'wonderful', 'fantastic', 'great', 'good', 'best',
  'outstanding', 'superb', 'brilliant', 'helpful', 'clear', 'engaging',
  'knowledgeable', 'inspiring', 'motivating', 'enthusiastic', 'patient',
  'dedicated', 'professional', 'efficient', 'effective', 'enjoy', 'love',
  'perfect', 'impressive', 'thorough', 'supportive', 'kind', 'friendly',
  'accessible', 'innovative', 'creative', 'well-organized', 'punctual',
  'responsive', 'understand', 'clear explanation', 'good teacher', 'very good',
  'appreciate', 'recommend', 'satisfied', 'happy', 'pleased'
];

const NEGATIVE_WORDS = [
  'bad', 'poor', 'terrible', 'awful', 'horrible', 'worst', 'boring',
  'unclear', 'confusing', 'difficult', 'hard to understand', 'not helpful',
  'unprepared', 'unprofessional', 'rude', 'late', 'absent', 'unfair',
  'disappointing', 'frustrated', 'useless', 'waste', 'never', 'fails',
  'cannot', 'does not', "doesn't", 'not good', 'not clear', 'no support',
  'ignored', 'skip', 'slow', 'monotone', 'boring', 'disrespectful',
  'incomplete', 'rush', 'careless', 'biased', 'fail', 'problem', 'issue',
  'concern', 'improve', 'lacks', 'missing', 'absent', 'not available'
];

const INTENSIFIERS = ['very', 'extremely', 'really', 'absolutely', 'totally', 'highly'];
const NEGATIONS = ['not', 'never', 'no', "don't", "doesn't", "didn't", "isn't", "wasn't", "aren't", "weren't"];

/**
 * Analyze sentiment of a text string
 * @param {string} text - The comment to analyze
 * @returns {object} - { label, score, keywords }
 */
const analyzeSentiment = (text) => {
  if (!text || text.trim().length < 5) {
    return { label: 'neutral', score: 0.5, keywords: [] };
  }

  const lower = text.toLowerCase();
  const words = lower.split(/\s+/);
  let positiveScore = 0;
  let negativeScore = 0;
  const foundKeywords = [];

  for (let i = 0; i < words.length; i++) {
    const word = words[i].replace(/[^a-z]/g, '');
    const prevWord = i > 0 ? words[i - 1].replace(/[^a-z]/g, '') : '';
    const isNegated = NEGATIONS.includes(prevWord);
    const isIntensified = INTENSIFIERS.includes(prevWord);
    const multiplier = isIntensified ? 1.5 : 1;

    if (POSITIVE_WORDS.some(pw => lower.includes(pw))) {
      const matchedPW = POSITIVE_WORDS.find(pw => word === pw || lower.includes(pw));
      if (matchedPW && POSITIVE_WORDS.includes(word)) {
        if (isNegated) {
          negativeScore += 1 * multiplier;
          foundKeywords.push(`-${word}`);
        } else {
          positiveScore += 1 * multiplier;
          foundKeywords.push(word);
        }
      }
    }

    if (NEGATIVE_WORDS.includes(word)) {
      if (isNegated) {
        positiveScore += 0.5 * multiplier;
      } else {
        negativeScore += 1 * multiplier;
        foundKeywords.push(word);
      }
    }
  }

  // Check multi-word phrases
  POSITIVE_WORDS.forEach(phrase => {
    if (phrase.includes(' ') && lower.includes(phrase)) {
      positiveScore += 1.5;
      foundKeywords.push(phrase);
    }
  });

  NEGATIVE_WORDS.forEach(phrase => {
    if (phrase.includes(' ') && lower.includes(phrase)) {
      negativeScore += 1.5;
      foundKeywords.push(phrase);
    }
  });

  const total = positiveScore + negativeScore;
  let score = 0.5;
  let label = 'neutral';

  if (total > 0) {
    score = positiveScore / total;
    if (score >= 0.65) label = 'positive';
    else if (score <= 0.35) label = 'negative';
    else label = 'neutral';
  }

  // Unique keywords only
  const uniqueKeywords = [...new Set(foundKeywords)].slice(0, 5);

  return {
    label,
    score: parseFloat(score.toFixed(2)),
    keywords: uniqueKeywords
  };
};

/**
 * Generate smart improvement suggestions based on ratings
 * @param {object} ratings - Rating object from feedback
 * @param {string} facultyName - Faculty name
 * @returns {string[]} - Array of suggestion strings
 */
const generateSuggestions = (ratings, facultyName = 'Faculty') => {
  const suggestions = [];
  const threshold = parseInt(process.env.LOW_RATING_THRESHOLD) || 3;

  if (ratings.teachingQuality <= threshold) {
    suggestions.push(`${facultyName} should improve teaching methodology and use more practical examples.`);
  }
  if (ratings.communication <= threshold) {
    suggestions.push(`${facultyName} needs to enhance communication skills and explain concepts more clearly.`);
  }
  if (ratings.subjectKnowledge <= threshold) {
    suggestions.push(`${facultyName} should strengthen subject knowledge and stay updated with latest developments.`);
  }
  if (ratings.labSupport <= threshold) {
    suggestions.push(`${facultyName} should provide better lab support and hands-on guidance.`);
  }
  if (ratings.overallRating <= threshold) {
    suggestions.push(`Overall performance requires significant improvement to meet student expectations.`);
  }

  return suggestions;
};

/**
 * Spam detection - detect repetitive/meaningless feedback
 * @param {string} comment - Comment text
 * @param {object[]} previousFeedbacks - Previous feedbacks from same student
 * @returns {number} - Spam score 0-1
 */
const detectSpam = (comment, previousFeedbacks = []) => {
  let spamScore = 0;

  if (!comment || comment.trim().length === 0) return 0;

  // Very short comment with perfect ratings is suspicious
  if (comment.length < 10) spamScore += 0.3;

  // Repeated characters (e.g., "aaaaaaa")
  if (/(.)\1{4,}/.test(comment)) spamScore += 0.4;

  // All same characters
  if (new Set(comment.replace(/\s/g, '')).size < 3) spamScore += 0.5;

  // Check for duplicate comments in previous feedbacks
  const duplicates = previousFeedbacks.filter(f =>
    f.comment && f.comment.toLowerCase().trim() === comment.toLowerCase().trim()
  );
  if (duplicates.length > 0) spamScore += 0.6;

  // Random keyboard smashing
  if (/^[asdfjkl;qwerty]+$/i.test(comment.replace(/\s/g, ''))) spamScore += 0.5;

  return Math.min(spamScore, 1);
};

/**
 * Calculate performance trend for faculty
 * @param {object[]} feedbackHistory - Array of feedbacks sorted by date
 * @returns {string} - 'improving' | 'stable' | 'declining'
 */
const calculateTrend = (feedbackHistory) => {
  if (feedbackHistory.length < 3) return 'stable';

  const recent = feedbackHistory.slice(-3);
  const older = feedbackHistory.slice(0, Math.max(1, feedbackHistory.length - 3));

  const recentAvg = recent.reduce((sum, f) => sum + f.averageRating, 0) / recent.length;
  const olderAvg = older.reduce((sum, f) => sum + f.averageRating, 0) / older.length;

  const diff = recentAvg - olderAvg;
  if (diff >= 0.3) return 'improving';
  if (diff <= -0.3) return 'declining';
  return 'stable';
};

module.exports = {
  analyzeSentiment,
  generateSuggestions,
  detectSpam,
  calculateTrend
};
