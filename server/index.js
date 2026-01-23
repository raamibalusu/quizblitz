const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
app.use(cors());

const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

// Load questions from JSON file
const questionsPath = path.join(__dirname, 'questions.json');
let questionsData = {};

try {
  const data = fs.readFileSync(questionsPath, 'utf8');
  questionsData = JSON.parse(data);
  console.log(`📚 Loaded ${Object.keys(questionsData).length} topics`);
} catch (error) {
  console.error('❌ Error loading questions:', error);
  questionsData = {};
}

// Store active games
const games = new Map();
const questionTimers = new Map();

// Generate 5-digit code
function generateGameCode() {
  return Math.floor(10000 + Math.random() * 90000).toString();
}

// Calculate score based on speed (in milliseconds)
function calculateScore(responseTime, isCorrect) {
  if (!isCorrect) return 0;
  
  const seconds = responseTime / 1000;
  
  if (seconds <= 3) return 1000;      // Super fast!
  if (seconds <= 6) return 750;       // Fast
  if (seconds <= 10) return 500;      // Good
  return 250;                         // Slow but correct
}

// Auto-advance to next question after 15 seconds
function startQuestionTimer(code) {
  // Clear existing timer if any
  if (questionTimers.has(code)) {
    clearTimeout(questionTimers.get(code));
  }

  // Set 15 second timer
  const timer = setTimeout(() => {
    const game = games.get(code);
    if (!game) return;

    console.log(`⏰ Time's up for game ${code}! Auto-advancing...`);
    
    // Auto-submit for players who haven't answered
    game.players.forEach(player => {
      const hasAnswered = player.answers.length > game.currentQuestion;
      if (!hasAnswered) {
        player.answers.push({
          questionIndex: game.currentQuestion,
          answer: -1,
          correct: false,
          responseTime: 15000,
          points: 0
        });
        console.log(`🤖 Auto-submitted for ${player.name} (no answer)`);
      }
    });

    // Send results
    sendQuestionResults(code);
  }, 15000); // 15 seconds

  questionTimers.set(code, timer);
}

function sendQuestionResults(code) {
  const game = games.get(code);
  if (!game) return;

  const currentQ = game.questions[game.currentQuestion];
  
  // Send results with explanation
  const results = game.players.map(p => {
    const playerAnswer = p.answers[game.currentQuestion];
    return {
      playerId: p.id,
      playerName: p.name,
      answer: playerAnswer?.answer ?? -1,
      correct: playerAnswer?.correct || false,
      points: playerAnswer?.points || 0,
      responseTime: playerAnswer?.responseTime || 15000,
      score: p.score
    };
  });

  io.to(code).emit('questionResults', {
    correctAnswer: currentQ.correctAnswer,
    explanation: currentQ.explanation,
    results
  });

  // Wait 5 seconds, then send next question or end game
  setTimeout(() => {
    game.currentQuestion++;

    if (game.currentQuestion >= game.questions.length) {
      // Game over
      const finalScores = game.players
        .map(p => ({ name: p.name, score: p.score }))
        .sort((a, b) => b.score - a.score);

      io.to(code).emit('gameEnded', { scores: finalScores });
      
      // Clean up timer
      if (questionTimers.has(code)) {
        clearTimeout(questionTimers.get(code));
        questionTimers.delete(code);
      }
      
      console.log(`🏁 Game ${code} ended`);
    } else {
      // Next question
      game.questionStartTime = Date.now();
      const question = {
        text: game.questions[game.currentQuestion].text,
        options: game.questions[game.currentQuestion].options,
        correctAnswer: game.questions[game.currentQuestion].correctAnswer,
        index: game.currentQuestion,
        total: game.questions.length
      };

      io.to(code).emit('newQuestion', { question });
      console.log(`➡️ Game ${code} - Question ${game.currentQuestion + 1} sent`);
      
      // Start timer for next question
      startQuestionTimer(code);
    }
  }, 5000);
}

io.on('connection', (socket) => {
  console.log('👤 User connected:', socket.id);

  // Get available topics
  socket.on('getTopics', () => {
    const topics = Object.keys(questionsData);
    socket.emit('topics', topics);
  });

  // Create game
  socket.on('createGame', ({ playerName, topic, mode, numQuestions }) => {
    const code = generateGameCode();
    const topicQuestions = questionsData[topic] || [];
    
    // Shuffle and select questions
    const shuffled = [...topicQuestions].sort(() => Math.random() - 0.5);
    const selectedQuestions = shuffled.slice(0, Math.min(numQuestions, shuffled.length));

    const game = {
      code,
      host: socket.id,
      topic,
      mode,
      numQuestions,
      questions: selectedQuestions,
      currentQuestion: -1,
      players: [{
        id: socket.id,
        name: playerName,
        score: 0,
        answers: []
      }],
      questionStartTime: null,
      started: false
    };

    games.set(code, game);
    socket.join(code);

    socket.emit('gameCreated', { code, game });
    console.log(`🎮 Game created: ${code} (${topic})`);
  });

  // Join game
  socket.on('joinGame', ({ code, playerName }) => {
    const game = games.get(code);

    if (!game) {
      socket.emit('joinError', { message: 'Game not found' });
      return;
    }

    if (game.started) {
      socket.emit('joinError', { message: 'Game already started' });
      return;
    }

    const player = {
      id: socket.id,
      name: playerName,
      score: 0,
      answers: []
    };

    game.players.push(player);
    socket.join(code);

    io.to(code).emit('playerJoined', { player, players: game.players });
    socket.emit('joinedGame', { game });

    console.log(`👋 ${playerName} joined game ${code}`);
  });

  // Start game
  socket.on('startGame', ({ code }) => {
    const game = games.get(code);
    if (!game || game.host !== socket.id) return;

    game.started = true;
    game.currentQuestion = 0;
    game.questionStartTime = Date.now();

    const question = {
      text: game.questions[0].text,
      options: game.questions[0].options,
      correctAnswer: game.questions[0].correctAnswer,
      index: 0,
      total: game.questions.length
    };

    io.to(code).emit('gameStarted');
    
    // Small delay to ensure page transition happens first
    setTimeout(() => {
      io.to(code).emit('newQuestion', { question });
      console.log(`▶️ Game ${code} started - Question 1 sent`);
      
      // Start 15-second timer
      startQuestionTimer(code);
    }, 500);
  });

  // Submit answer with response time
  socket.on('submitAnswer', ({ code, answer, responseTime }) => {
    const game = games.get(code);
    if (!game) return;

    const player = game.players.find(p => p.id === socket.id);
    if (!player) return;

    // Check if player already answered this question
    const hasAnswered = player.answers.length > game.currentQuestion;
    if (hasAnswered) {
      console.log(`⚠️ ${player.name} tried to answer twice - ignored`);
      return;
    }

    const currentQ = game.questions[game.currentQuestion];
    const isCorrect = answer === currentQ.correctAnswer;
    const points = calculateScore(responseTime, isCorrect);

    player.score += points;
    player.answers.push({
      questionIndex: game.currentQuestion,
      answer,
      correct: isCorrect,
      responseTime,
      points
    });

    console.log(`📝 ${player.name} answered: ${isCorrect ? '✅' : '❌'} (+${points} pts, ${(responseTime/1000).toFixed(2)}s)`);

    // Check if all players have answered
    const allAnswered = game.players.every(p => p.answers.length > game.currentQuestion);
    
    if (allAnswered) {
      console.log(`✅ All players answered! Showing results for game ${code}`);
      
      // Cancel auto-advance timer
      if (questionTimers.has(code)) {
        clearTimeout(questionTimers.get(code));
      }
      
      // Send results immediately
      sendQuestionResults(code);
    }
  });

  // Next question (host only - manual advance)
  socket.on('nextQuestion', ({ code }) => {
    const game = games.get(code);
    if (!game || game.host !== socket.id) return;

    // Host manually advancing - this is handled by auto-timer now
    // But we keep this for backwards compatibility
    console.log(`⏭️ Host manually advancing game ${code}`);
  });

  // Import questions
  socket.on('importQuestions', ({ topic, questions }) => {
    try {
      questionsData[topic] = questions;
      fs.writeFileSync(questionsPath, JSON.stringify(questionsData, null, 2));
      socket.emit('importSuccess', { topic, count: questions.length });
      console.log(`📥 Imported ${questions.length} questions for topic: ${topic}`);
    } catch (error) {
      socket.emit('importError', { message: 'Failed to import questions' });
      console.error('❌ Import error:', error);
    }
  });

  socket.on('disconnect', () => {
    console.log('👋 User disconnected:', socket.id);
    
    // Clean up games where user was host
    games.forEach((game, code) => {
      if (game.host === socket.id) {
        io.to(code).emit('hostLeft');
        games.delete(code);
        
        // Clear timer
        if (questionTimers.has(code)) {
          clearTimeout(questionTimers.get(code));
          questionTimers.delete(code);
        }
        
        console.log(`🗑️ Game ${code} deleted (host left)`);
      }
    });
  });
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`🚀 QuizBlitz server running on port ${PORT}`);
});
