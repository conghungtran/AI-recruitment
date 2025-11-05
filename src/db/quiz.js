// src/db/quiz.js
const db = require('./index');

function quizSessionCreate(data) {
  const stmt = db.prepare(`
    INSERT INTO quiz_sessions (id, cv_id, total_questions, time_per_question, status, created_at)
    VALUES (@id, @cv_id, @total_questions, @time_per_question, @status, @created_at)
  `);
  stmt.run(data);
}

function quizSessionGet(sessionId) {
  return db.prepare('SELECT * FROM quiz_sessions WHERE id = ?').get(sessionId);
}

function quizSessionGetByCvId(cvId) {
  return db.prepare('SELECT * FROM quiz_sessions WHERE cv_id = ? ORDER BY created_at DESC LIMIT 1').get(cvId);
}

function quizSessionUpdateStatus(sessionId, status, extraData = {}) {
  const updates = ['status = @status'];
  const params = { sessionId, status, ...extraData };
  
  if (extraData.started_at) updates.push('started_at = @started_at');
  if (extraData.completed_at) updates.push('completed_at = @completed_at');
  if (extraData.score !== undefined) updates.push('score = @score');
  
  const stmt = db.prepare(`UPDATE quiz_sessions SET ${updates.join(', ')} WHERE id = @sessionId`);
  stmt.run(params);
}

function quizQuestionInsert(data) {
  const stmt = db.prepare(`
    INSERT INTO quiz_questions (session_id, question_text, question_order)
    VALUES (@session_id, @question_text, @question_order)
  `);
  return stmt.run(data);
}

function quizQuestionsGetBySession(sessionId) {
  return db.prepare('SELECT * FROM quiz_questions WHERE session_id = ? ORDER BY question_order ASC').all(sessionId);
}

function quizQuestionUpdateAnswer(questionId, answer, timeTaken) {
  const stmt = db.prepare(`
    UPDATE quiz_questions 
    SET answer = @answer, submitted_at = @submitted_at, time_taken = @time_taken
    WHERE id = @questionId
  `);
  stmt.run({
    questionId,
    answer,
    submitted_at: new Date().toISOString(),
    time_taken: timeTaken
  });
}

function cvUpdateStatus(cvId, cvStatus) {
  const stmt = db.prepare('UPDATE cv_uploads SET cv_status = ? WHERE id = ?');
  stmt.run(cvStatus, cvId);
}

function cvGetStatus(cvId) {
  const row = db.prepare('SELECT cv_status FROM cv_uploads WHERE id = ?').get(cvId);
  return row ? row.cv_status : null;
}

module.exports = {
  quizSessionCreate,
  quizSessionGet,
  quizSessionGetByCvId,
  quizSessionUpdateStatus,
  quizQuestionInsert,
  quizQuestionsGetBySession,
  quizQuestionUpdateAnswer,
  cvUpdateStatus,
  cvGetStatus,
};
