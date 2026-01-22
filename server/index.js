const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: ["http://localhost:5173", "http://localhost:5174"],
    methods: ["GET", "POST"]
  }
});

app.use(cors());
app.use(express.json());

// Load questions from JSON
const questionsPath = path.join(__dirname, 'questions.json');

function loadQuestions() {
  try {
    const data = fs.readFileSync(questionsPath, 'utf8');
    return JSON.parse(data);
  } catch (err) {
    console.error('Error loading questions:', err);
    return {};
  }
}

function saveQuestions(questions) {
  try {
    fs.writeFileSync(questionsPath, JSON.stringify(questions, null, 2), 'utf8');
    console.log('✅ Questions saved successfully');
    return true;
  } catch (err) {
    console.error('Error saving questions:', err);
    return false;
  }
}

let allQuestions = loadQuestions();

const games = {};

function generateGameCode() {
  return Math.floor(10000 + Math.random() * 90000).toString();
}

function getQuestionsForTopic(topic) {
  const topicQuestions = allQuestions[topic];
  if (!topicQuestions || topicQuestions.length === 0) {
    return allQuestions['Biology'] || [];
  }
  
  const shuffled = [...topicQuestions].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, 10);
}

io.on('connection', (socket) => {
  console.log('New client connected:', socket.id);

  // Send available topics
  socket.on('getTopics', () => {
    const topics = Object.keys(allQuestions);
    socket.emit('topicsList', topics);
  });

  // Import custom questions
  socket.on('importQuestions', (data) => {
    const { topic, questions } = data;
    
    if (!topic || !questions || questions.length === 0) {
      socket.emit('importError', 'Invalid topic or questions');
      return;
    }

    // Add/update the topic
    allQuestions[topic] = questions;
    
    // Save to file
    const saved = saveQuestions(allQuestions);
    
    if (saved) {
      socket.emit('importSuccess', { topic, count: questions.length });
      console.log(`📚 New topic added: ${topic} (${questions.length} questions)`);
    } else {
      socket.emit('importError', 'Failed to save questions');
    }
  });

  socket.on('createGame', (data) => {
    const code = generateGameCode();
    games[code] = {
      code,
      host: socket.id,
      topic: data.topic,
      mode: data.mode,
      playersPerTeam: data.playersPerTeam || 5,
      players: [],
      teams: data.mode === 'teams' ? {} : null,
      questions: getQuestionsForTopic(data.topic),
      currentQuestion: 0,
      currentAnswers: {},
      state: 'lobby'
    };
    
    socket.join(code);
    socket.emit('gameCreated', { code, game: games[code] });
    console.log(`Game created: ${code} | Topic: ${data.topic}`);
  });

  socket.on('joinGame', (data) => {
    const game = games[data.code];
    if (!game) {
      socket.emit('error', 'Game not found');
      return;
    }

    const player = {
      id: socket.id,
      name: data.name,
      score: 0
    };

    if (game.mode === 'teams') {
      player.team = 'Team 1';
      if (!game.teams['Team 1']) {
        game.teams['Team 1'] = [];
      }
      game.teams['Team 1'].push(player);
    }

    game.players.push(player);
    socket.join(data.code);
    
    io.to(data.code).emit('playerJoined', { player, game });
    socket.emit('joinedGame', { game });
    console.log(`${data.name} joined game ${data.code}`);
  });

  socket.on('startGame', (code) => {
    const game = games[code];
    if (!game || game.host !== socket.id) return;

    game.state = 'playing';
    sendQuestion(code);
  });

  socket.on('submitAnswer', (data) => {
    const game = games[data.code];
    if (!game) return;

    const question = game.questions[game.currentQuestion];
    const isCorrect = data.answer === question.correctAnswer;
    
    let points = 0;
    if (isCorrect) {
      const timeTaken = data.timeTaken;
      if (timeTaken <= 3) points = 300;
      else if (timeTaken <= 6) points = 250;
      else if (timeTaken <= 10) points = 200;
      else if (timeTaken <= 15) points = 150;
      else if (timeTaken <= 20) points = 100;
      else points = 50;
    }

    const player = game.players.find(p => p.id === socket.id);
    if (player) {
      player.score += points;
    }

    game.currentAnswers[socket.id] = {
      answer: data.answer,
      correct: isCorrect,
      points
    };

    io.to(data.code).emit('answerCount', {
      count: Object.keys(game.currentAnswers).length,
      total: game.players.length
    });

    if (Object.keys(game.currentAnswers).length === game.players.length) {
      setTimeout(() => processAnswers(data.code), 1000);
    }
  });

  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
    
    for (const code in games) {
      const game = games[code];
      const playerIndex = game.players.findIndex(p => p.id === socket.id);
      
      if (playerIndex !== -1) {
        const player = game.players[playerIndex];
        game.players.splice(playerIndex, 1);
        
        if (game.mode === 'teams' && player.team) {
          game.teams[player.team] = game.teams[player.team].filter(p => p.id !== socket.id);
        }
        
        io.to(code).emit('playerLeft', { playerId: socket.id, game });
      }
      
      if (game.host === socket.id) {
        delete games[code];
        io.to(code).emit('hostLeft');
      }
    }
  });
});

function sendQuestion(code) {
  const game = games[code];
  const question = game.questions[game.currentQuestion];
  
  game.currentAnswers = {};
  
  io.to(code).emit('newQuestion', {
    questionNumber: game.currentQuestion + 1,
    totalQuestions: game.questions.length,
    question: {
      text: question.text,
      options: question.options
    }
  });
}

function processAnswers(code) {
  const game = games[code];
  const question = game.questions[game.currentQuestion];
  
  io.to(code).emit('questionResults', {
    correctAnswer: question.correctAnswer,
    explanation: question.explanation,
    answers: game.currentAnswers
  });
  
  setTimeout(() => showLeaderboard(code), 3000);
}

function showLeaderboard(code) {
  const game = games[code];
  
  let leaderboard;
  if (game.mode === 'teams') {
    leaderboard = Object.keys(game.teams).map(teamName => {
      const teamPlayers = game.teams[teamName];
      const totalScore = teamPlayers.reduce((sum, p) => sum + p.score, 0);
      const avgScore = teamPlayers.length > 0 ? totalScore / teamPlayers.length : 0;
      return {
        team: teamName,
        score: Math.round(avgScore),
        players: teamPlayers.length
      };
    }).sort((a, b) => b.score - a.score);
  } else {
    leaderboard = [...game.players]
      .sort((a, b) => b.score - a.score)
      .slice(0, 10);
  }
  
  io.to(code).emit('leaderboardUpdate', { leaderboard });
  
  setTimeout(() => {
    game.currentQuestion++;
    if (game.currentQuestion < game.questions.length) {
      sendQuestion(code);
    } else {
      endGame(code);
    }
  }, 5000);
}

function endGame(code) {
  const game = games[code];
  
  let finalLeaderboard;
  if (game.mode === 'teams') {
    finalLeaderboard = Object.keys(game.teams).map(teamName => {
      const teamPlayers = game.teams[teamName];
      const totalScore = teamPlayers.reduce((sum, p) => sum + p.score, 0);
      const avgScore = teamPlayers.length > 0 ? totalScore / teamPlayers.length : 0;
      return {
        team: teamName,
        score: Math.round(avgScore),
        players: teamPlayers.length
      };
    }).sort((a, b) => b.score - a.score);
  } else {
    finalLeaderboard = [...game.players]
      .sort((a, b) => b.score - a.score);
  }
  
  io.to(code).emit('gameEnded', { 
    leaderboard: finalLeaderboard,
    mode: game.mode
  });
  
  setTimeout(() => {
    delete games[code];
  }, 30000);
}

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`🚀 QuizBlitz server running on port ${PORT}`);
  console.log(`📚 Loaded ${Object.keys(allQuestions).length} topics`);
});