// src/routes/quiz.js
const axios = require('axios');
const { QUIZ_COMPLETED_WEBHOOK_URL } = require('../config/env');

const {
  quizSessionCreate,
  quizSessionGet,
  quizSessionGetByCvId,
  quizSessionUpdateStatus,
  quizQuestionInsert,
  quizQuestionsGetBySession,
  quizQuestionUpdateAnswer,
  cvUpdateStatus,
  cvGetStatus,
} = require('../db/quiz');

function registerQuizRoutes(app) {
  // N8N endpoint - Update CV status (checking, approved, rejected)
  app.post('/api/cv/:id/status', (req, res) => {
    try {
      const cvId = req.params.id;
      const { cv_status } = req.body;
      
      if (!cv_status) {
        return res.status(400).json({ success: false, message: 'Missing cv_status' });
      }
      
      cvUpdateStatus(cvId, cv_status);
      
      // Emit socket event
      const io = req.app.get('io');
      if (io) io.emit('cv:status_update', { cv_id: cvId, cv_status });
      
      res.json({ success: true, message: 'CV status updated', cv_status });
    } catch (e) {
      console.error(e);
      res.status(500).json({ success: false, message: 'Error updating CV status' });
    }
  });

  // N8N endpoint - Create quiz session with questions
  app.post('/api/quiz/create', (req, res) => {
    try {
      const { cv_id, questions, time_per_question } = req.body;
      
      if (!cv_id || !questions || !Array.isArray(questions)) {
        return res.status(400).json({ 
          success: false, 
          message: 'Missing cv_id or questions array' 
        });
      }
      
      const sessionId = Date.now();
      
      // Create quiz session
      quizSessionCreate({
        id: sessionId,
        cv_id,
        total_questions: questions.length,
        time_per_question: time_per_question || 60,
        status: 'pending',
        created_at: new Date().toISOString(),
      });
      
      // Insert questions
      questions.forEach((q, index) => {
        quizQuestionInsert({
          session_id: sessionId,
          question_text: q.question || q,
          question_order: index + 1,
        });
      });
      
      // Update CV status to quiz_ready
      cvUpdateStatus(cv_id, 'quiz_ready');
      
      // Emit socket event
      const io = req.app.get('io');
      if (io) io.emit('quiz:ready', { cv_id, session_id: sessionId });
      
      res.json({ 
        success: true, 
        message: 'Quiz created', 
        session_id: sessionId,
        total_questions: questions.length
      });
    } catch (e) {
      console.error(e);
      res.status(500).json({ success: false, message: 'Error creating quiz' });
    }
  });

  // Frontend endpoint - Get CV processing status
  app.get('/api/cv/:id/processing-status', (req, res) => {
    try {
      const cvId = req.params.id;
      const cvStatus = cvGetStatus(cvId);
      const quizSession = quizSessionGetByCvId(cvId);
      
      res.json({
        success: true,
        cv_status: cvStatus || 'checking',
        quiz_session: quizSession || null,
      });
    } catch (e) {
      console.error(e);
      res.status(500).json({ success: false, message: 'Error getting status' });
    }
  });

  // Frontend endpoint - Get quiz questions
  app.get('/api/quiz/session/:sessionId', (req, res) => {
    try {
      const sessionId = req.params.sessionId;
      const session = quizSessionGet(sessionId);
      
      if (!session) {
        return res.status(404).json({ success: false, message: 'Quiz session not found' });
      }
      
      const questions = quizQuestionsGetBySession(sessionId);
      
      res.json({
        success: true,
        session,
        questions: questions.map(q => ({
          id: q.id,
          question: q.question_text,
          order: q.question_order,
          answer: q.answer || null,
        })),
      });
    } catch (e) {
      console.error(e);
      res.status(500).json({ success: false, message: 'Error getting quiz' });
    }
  });

  // Frontend endpoint - Start quiz
  app.post('/api/quiz/session/:sessionId/start', (req, res) => {
    try {
      const sessionId = req.params.sessionId;
      
      quizSessionUpdateStatus(sessionId, 'in_progress', {
        started_at: new Date().toISOString(),
      });
      
      res.json({ success: true, message: 'Quiz started' });
    } catch (e) {
      console.error(e);
      res.status(500).json({ success: false, message: 'Error starting quiz' });
    }
  });

  // Frontend endpoint - Submit answer for a question
  app.post('/api/quiz/question/:questionId/answer', (req, res) => {
    try {
      const questionId = req.params.questionId;
      const { answer, time_taken } = req.body;
      
      quizQuestionUpdateAnswer(questionId, answer, time_taken);
      
      res.json({ success: true, message: 'Answer submitted' });
    } catch (e) {
      console.error(e);
      res.status(500).json({ success: false, message: 'Error submitting answer' });
    }
  });

  // Frontend endpoint - Complete quiz
  app.post('/api/quiz/session/:sessionId/complete', (req, res) => {
    console.log("Completed quiz")
    try {
      const sessionId = req.params.sessionId;
      
      quizSessionUpdateStatus(sessionId, 'completed', {
        completed_at: new Date().toISOString(),
      });
      
      // Get session and questions to send to n8n for evaluation
      const session = quizSessionGet(sessionId);
      const questions = quizQuestionsGetBySession(sessionId);
      
      // Send data to quiz completed webhook
      if (QUIZ_COMPLETED_WEBHOOK_URL) {
        axios.post(QUIZ_COMPLETED_WEBHOOK_URL, {
          session,
          answers: questions.map(q => ({
            question: q.question_text,
            answer: q.answer,
            time_taken: q.time_taken,
          })),
        }).catch((err) => {
          console.error('Error calling QUIZ_COMPLETED_WEBHOOK_URL', err.message || err);
        });
      }
      
      // Update CV status
      cvUpdateStatus(session.cv_id, 'quiz_completed');
      
      // Emit socket event
      const io = req.app.get('io');
      if (io) io.emit('quiz:completed', { 
        session_id: sessionId, 
        cv_id: session.cv_id 
      });
      
      res.json({ 
        success: true, 
        message: 'Quiz completed',
        answers: questions.map(q => ({
          question: q.question_text,
          answer: q.answer,
          time_taken: q.time_taken,
        }))
      });
    } catch (e) {
      console.error(e);
      res.status(500).json({ success: false, message: 'Error completing quiz' });
    }
  });
}

module.exports = { registerQuizRoutes };
