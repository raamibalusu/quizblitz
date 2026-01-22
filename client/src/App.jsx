import { useState, useEffect } from 'react';
import io from 'socket.io-client';
import { Trophy, Users, Zap, Brain } from 'lucide-react';

const socket = io('https://quizblitz-server.onrender.com');

function App() {
  const [page, setPage] = useState('home');
  const [gameCode, setGameCode] = useState('');
  const [game, setGame] = useState(null);

  useEffect(() => {
    socket.on('gameCreated', (data) => {
      setGameCode(data.code);
      setGame(data.game);
      setPage('lobby');
    });

    socket.on('joinedGame', (data) => {
      setGame(data.game);
      setGameCode(data.game.code);
      setPage('lobby');
    });

    socket.on('playerJoined', (data) => {
      setGame(data.game);
    });

    socket.on('newQuestion', () => {
      setPage('game');
    });

    socket.on('gameEnded', () => {
      setPage('home');
    });

    return () => {
      socket.off('gameCreated');
      socket.off('joinedGame');
      socket.off('playerJoined');
      socket.off('newQuestion');
      socket.off('gameEnded');
    };
  }, []);

  return (
    <div className="container">
      {page === 'home' && <HomePage setPage={setPage} />}
      {page === 'create' && <CreateGame setPage={setPage} />}
      {page === 'join' && <JoinGame setPage={setPage} />}
      {page === 'import' && <ImportQuestions setPage={setPage} />}
      {page === 'lobby' && <Lobby game={game} gameCode={gameCode} />}
      {page === 'game' && <GamePlay gameCode={gameCode} />}
    </div>
  );
}

function HomePage({ setPage }) {
  return (
    <div className="card">
      <h1 className="title">🎮 QuizBlitz</h1>
      <p style={{ textAlign: 'center', fontSize: '1.8rem', color: '#666', marginBottom: '40px' }}>
        Real-time quiz competition with AI-powered questions
      </p>
      
      <div style={{ display: 'flex', gap: '20px', marginBottom: '40px' }}>
        <button className="btn btn-primary" onClick={() => setPage('create')}>
          🎯 Create Game
        </button>
        <button className="btn btn-secondary" onClick={() => setPage('join')}>
          🚀 Join Game
        </button>
      </div>

      <button 
        className="btn" 
        onClick={() => setPage('import')}
        style={{ 
          background: '#10b981', 
          color: 'white',
          width: '100%',
          marginBottom: '40px'
        }}
      >
        📚 Import Custom Questions
      </button>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '20px' }}>
        <FeatureCard icon={<Zap />} title="Speed Scoring" desc="Answer faster, earn more points" />
        <FeatureCard icon={<Users />} title="Team Mode" desc="Compete in teams or solo" />
        <FeatureCard icon={<Trophy />} title="Live Leaderboard" desc="Track rankings in real-time" />
        <FeatureCard icon={<Brain />} title="Smart Questions" desc="Multiple topics & difficulty" />
      </div>
    </div>
  );
}

function FeatureCard({ icon, title, desc }) {
  return (
    <div style={{ 
      background: '#f3f4f6', 
      padding: '30px', 
      borderRadius: '12px',
      textAlign: 'center'
    }}>
      <div style={{ fontSize: '3rem', marginBottom: '15px' }}>{icon}</div>
      <h3 style={{ fontSize: '1.8rem', marginBottom: '10px' }}>{title}</h3>
      <p style={{ color: '#666', fontSize: '1.3rem' }}>{desc}</p>
    </div>
  );
}

function ImportQuestions({ setPage }) {
  const [topic, setTopic] = useState('');
  const [numQuestions, setNumQuestions] = useState(5);
  const [questions, setQuestions] = useState([]);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    const newQuestions = Array(numQuestions).fill(null).map(() => ({
      text: '',
      options: ['', '', '', ''],
      correctAnswer: 0,
      explanation: ''
    }));
    setQuestions(newQuestions);
  }, [numQuestions]);

  useEffect(() => {
    socket.on('importSuccess', (data) => {
      alert(`✅ Successfully imported ${data.count} questions for topic: ${data.topic}`);
      setImporting(false);
      setPage('home');
    });

    socket.on('importError', (error) => {
      alert(`❌ Error: ${error}`);
      setImporting(false);
    });

    return () => {
      socket.off('importSuccess');
      socket.off('importError');
    };
  }, [setPage]);

  const updateQuestion = (index, field, value) => {
    const updated = [...questions];
    updated[index][field] = value;
    setQuestions(updated);
  };

  const updateOption = (qIndex, oIndex, value) => {
    const updated = [...questions];
    updated[qIndex].options[oIndex] = value;
    setQuestions(updated);
  };

  const handleImport = () => {
    if (!topic.trim()) {
      alert('Please enter a topic name');
      return;
    }

    const invalid = questions.some(q => 
      !q.text.trim() || 
      q.options.some(o => !o.trim()) ||
      !q.explanation.trim()
    );

    if (invalid) {
      alert('Please fill out all questions, answers, and explanations');
      return;
    }

    setImporting(true);
    socket.emit('importQuestions', { topic, questions });
  };

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', padding: '40px' }}>
      <h1 className="title" style={{ marginBottom: '30px' }}>📚 Import Questions</h1>
      
      <div style={{ marginBottom: '25px' }}>
        <label className="label">Topic Name *</label>
        <input
          className="input"
          type="text"
          placeholder="e.g., Space Exploration"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
        />
      </div>

      <div style={{ marginBottom: '25px' }}>
        <label className="label">Number of Questions (1-20)</label>
        <input
          className="input"
          type="number"
          min="1"
          max="20"
          value={numQuestions}
          onChange={(e) => setNumQuestions(Math.min(20, Math.max(1, parseInt(e.target.value) || 5)))}
        />
      </div>

      <div style={{ 
        flexGrow: 1,
        minHeight: '60vh',
        maxHeight: '65vh',
        overflowY: 'auto', 
        marginBottom: '25px',
        padding: '30px',
        background: '#f3f4f6',
        borderRadius: '16px'
      }}>
        {questions.map((q, qIdx) => (
          <div key={qIdx} style={{ 
            background: 'white', 
            padding: '40px', 
            borderRadius: '16px',
            marginBottom: '35px',
            boxShadow: '0 2px 12px rgba(0,0,0,0.1)'
          }}>
            <h3 style={{ marginBottom: '25px', color: '#667eea', fontSize: '2.5rem', fontWeight: 'bold' }}>
              Question #{qIdx + 1}
            </h3>
            
            <label className="label" style={{ fontSize: '1.8rem' }}>Question Text *</label>
            <input
              className="input"
              type="text"
              placeholder="Enter your question"
              value={q.text}
              onChange={(e) => updateQuestion(qIdx, 'text', e.target.value)}
              style={{ marginBottom: '25px', fontSize: '1.6rem', padding: '20px' }}
            />

            <label className="label" style={{ fontSize: '1.8rem' }}>Answer Choices *</label>
            {q.options.map((opt, oIdx) => (
              <div key={oIdx} style={{ display: 'flex', gap: '20px', marginBottom: '20px', alignItems: 'center' }}>
                <span style={{ 
                  minWidth: '60px',
                  height: '70px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: oIdx === q.correctAnswer ? '#10b981' : '#e5e7eb',
                  color: oIdx === q.correctAnswer ? 'white' : '#666',
                  borderRadius: '12px',
                  fontWeight: 'bold',
                  fontSize: '2rem'
                }}>
                  {String.fromCharCode(65 + oIdx)}
                </span>
                <input
                  className="input"
                  type="text"
                  placeholder={`Answer ${String.fromCharCode(65 + oIdx)}`}
                  value={opt}
                  onChange={(e) => updateOption(qIdx, oIdx, e.target.value)}
                  style={{ flex: 1, fontSize: '1.6rem', padding: '20px' }}
                />
              </div>
            ))}

            <label className="label" style={{ marginTop: '25px', fontSize: '1.8rem' }}>Correct Answer *</label>
            <select
              className="input"
              value={q.correctAnswer}
              onChange={(e) => updateQuestion(qIdx, 'correctAnswer', parseInt(e.target.value))}
              style={{ marginBottom: '25px', fontSize: '1.6rem', padding: '20px' }}
            >
              {q.options.map((_, idx) => (
                <option key={idx} value={idx}>
                  {String.fromCharCode(65 + idx)} - {q.options[idx] || '(empty)'}
                </option>
              ))}
            </select>

            <label className="label" style={{ fontSize: '1.8rem' }}>Explanation *</label>
            <input
              className="input"
              type="text"
              placeholder="Explain why this answer is correct"
              value={q.explanation}
              onChange={(e) => updateQuestion(qIdx, 'explanation', e.target.value)}
              style={{ fontSize: '1.6rem', padding: '20px' }}
            />
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', gap: '20px', paddingTop: '10px' }}>
        <button className="btn btn-secondary" onClick={() => setPage('home')} style={{ fontSize: '1.8rem', padding: '25px 40px' }}>
          ← Back
        </button>
        <button 
          className="btn btn-primary" 
          onClick={handleImport}
          disabled={importing}
          style={{ flex: 1, fontSize: '1.8rem', padding: '25px 40px' }}
        >
          {importing ? '⏳ Importing...' : '✅ Import Questions'}
        </button>
      </div>
    </div>
  );
}

function CreateGame({ setPage }) {
  const [topic, setTopic] = useState('Biology');
  const [topics, setTopics] = useState([]);
  const [mode, setMode] = useState('individual');
  const [playersPerTeam, setPlayersPerTeam] = useState(5);

  useEffect(() => {
    socket.emit('getTopics');
    
    socket.on('topicsList', (topicsList) => {
      setTopics(topicsList);
      if (topicsList.length > 0) {
        setTopic(topicsList[0]);
      }
    });

    return () => {
      socket.off('topicsList');
    };
  }, []);

  const handleCreate = () => {
    socket.emit('createGame', { topic, mode, playersPerTeam });
  };

  return (
    <div className="card">
      <h1 className="title">🎯 Create Game</h1>
      
      <div style={{ marginBottom: '30px' }}>
        <label className="label">Topic</label>
        <select className="input" value={topic} onChange={(e) => setTopic(e.target.value)}>
          {topics.map(t => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
      </div>

      <div style={{ marginBottom: '30px' }}>
        <label className="label">Game Mode</label>
        <div style={{ display: 'flex', gap: '15px' }}>
          <button
            className={mode === 'individual' ? 'mode-btn active' : 'mode-btn'}
            onClick={() => setMode('individual')}
          >
            👤 Individual
          </button>
          <button
            className={mode === 'teams' ? 'mode-btn active' : 'mode-btn'}
            onClick={() => setMode('teams')}
          >
            👥 Teams
          </button>
        </div>
      </div>

      {mode === 'teams' && (
        <div style={{ marginBottom: '30px' }}>
          <label className="label">Players per Team (2-10)</label>
          <input
            className="input"
            type="number"
            min="2"
            max="10"
            value={playersPerTeam}
            onChange={(e) => setPlayersPerTeam(parseInt(e.target.value))}
          />
        </div>
      )}

      <div style={{ display: 'flex', gap: '15px' }}>
        <button className="btn btn-secondary" onClick={() => setPage('home')}>
          ← Back
        </button>
        <button className="btn btn-primary" onClick={handleCreate} style={{ flex: 1 }}>
          Create Game
        </button>
      </div>
    </div>
  );
}

function JoinGame({ setPage }) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');

  const handleJoin = () => {
    if (code && name) {
      socket.emit('joinGame', { code, name });
    }
  };

  return (
    <div className="card">
      <h1 className="title">🚀 Join Game</h1>
      
      <div style={{ marginBottom: '30px' }}>
        <label className="label">Game Code</label>
        <input
          className="input"
          type="text"
          placeholder="Enter 5-digit code"
          maxLength="5"
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
      </div>

      <div style={{ marginBottom: '30px' }}>
        <label className="label">Your Name</label>
        <input
          className="input"
          type="text"
          placeholder="Enter your name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>

      <div style={{ display: 'flex', gap: '15px' }}>
        <button className="btn btn-secondary" onClick={() => setPage('home')}>
          ← Back
        </button>
        <button className="btn btn-primary" onClick={handleJoin} style={{ flex: 1 }}>
          Join Game
        </button>
      </div>
    </div>
  );
}

function Lobby({ game, gameCode }) {
  if (!game) return null;

  const handleStart = () => {
    socket.emit('startGame', gameCode);
  };

  const isHost = socket.id === game.host;

  return (
    <div className="card">
      <h1 className="title">🎮 Game Lobby</h1>
      
      <div style={{ 
        background: '#667eea', 
        color: 'white', 
        padding: '30px', 
        borderRadius: '16px',
        textAlign: 'center',
        marginBottom: '40px'
      }}>
        <div style={{ fontSize: '1.5rem', marginBottom: '10px' }}>Game Code</div>
        <div style={{ fontSize: '4rem', fontWeight: 'bold', letterSpacing: '10px' }}>
          {gameCode}
        </div>
        <div style={{ fontSize: '1.5rem', marginTop: '15px' }}>
          Topic: {game.topic} | Mode: {game.mode}
        </div>
      </div>

      <div style={{ marginBottom: '40px' }}>
        <h3 style={{ marginBottom: '20px', fontSize: '2rem' }}>
          Players ({game.players.length})
        </h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '15px' }}>
          {game.players.map((player, idx) => (
            <div key={idx} className="player-badge">
              {player.name}
            </div>
          ))}
        </div>
      </div>

      {isHost && (
        <button className="btn btn-primary" onClick={handleStart} style={{ width: '100%' }}>
          🚀 Start Game
        </button>
      )}

      {!isHost && (
        <div style={{ textAlign: 'center', color: '#666', fontSize: '1.8rem' }}>
          Waiting for host to start...
        </div>
      )}
    </div>
  );
}

function GamePlay({ gameCode }) {
  const [question, setQuestion] = useState(null);
  const [timeLeft, setTimeLeft] = useState(30);
  const [selectedAnswer, setSelectedAnswer] = useState(null);
  const [submitted, setSubmitted] = useState(false);
  const [results, setResults] = useState(null);
  const [leaderboard, setLeaderboard] = useState(null);

  useEffect(() => {
    socket.on('newQuestion', (data) => {
      setQuestion(data.question);
      setTimeLeft(30);
      setSelectedAnswer(null);
      setSubmitted(false);
      setResults(null);
      setLeaderboard(null);
    });

    socket.on('questionResults', (data) => {
      setResults(data);
    });

    socket.on('leaderboardUpdate', (data) => {
      setLeaderboard(data.leaderboard);
    });

    socket.on('gameEnded', (data) => {
      setLeaderboard(data.leaderboard);
      setQuestion(null);
    });

    return () => {
      socket.off('newQuestion');
      socket.off('questionResults');
      socket.off('leaderboardUpdate');
      socket.off('gameEnded');
    };
  }, []);

  useEffect(() => {
    if (question && !submitted && timeLeft > 0) {
      const timer = setInterval(() => {
        setTimeLeft(prev => prev - 1);
      }, 1000);
      return () => clearInterval(timer);
    }
  }, [question, submitted, timeLeft]);

  const handleSubmit = () => {
    if (selectedAnswer !== null && !submitted) {
      setSubmitted(true);
      socket.emit('submitAnswer', {
        code: gameCode,
        answer: selectedAnswer,
        timeTaken: 30 - timeLeft
      });
    }
  };

  if (leaderboard && !question) {
    return (
      <div className="card">
        <h1 className="title">🏆 Final Rankings</h1>
        <div style={{ marginTop: '40px' }}>
          {leaderboard.slice(0, 5).map((entry, idx) => (
            <div key={idx} className="leaderboard-item">
              <span style={{ fontSize: '2.5rem' }}>
                {idx === 0 ? '👑' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`}
              </span>
              <span style={{ flex: 1, fontSize: '2rem' }}>
                {entry.name || entry.team}
              </span>
              <span style={{ fontSize: '2.5rem', fontWeight: 'bold', color: '#667eea' }}>
                {entry.score}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!question) {
    return (
      <div className="card">
        <h1 className="title">Loading...</h1>
      </div>
    );
  }

  if (leaderboard) {
    return (
      <div className="card">
        <h1 className="title">📊 Leaderboard</h1>
        <div style={{ marginTop: '40px' }}>
          {leaderboard.map((entry, idx) => (
            <div key={idx} className="leaderboard-item">
              <span style={{ fontSize: '2rem' }}>#{idx + 1}</span>
              <span style={{ flex: 1, fontSize: '1.8rem' }}>
                {entry.name || entry.team}
              </span>
              <span style={{ fontSize: '2rem', fontWeight: 'bold', color: '#667eea' }}>
                {entry.score}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (results) {
    const colors = ['#ef4444', '#f59e0b', '#10b981', '#3b82f6'];
    return (
      <div className="card">
        <h1 className="title">📝 Results</h1>
        <div className="question-text">{question.text}</div>
        <div className="answer-grid">
          {question.options.map((option, idx) => (
            <button
              key={idx}
              className="answer-btn"
              style={{
                background: idx === results.correctAnswer ? '#10b981' : colors[idx],
                opacity: idx === results.correctAnswer ? 1 : 0.5,
                cursor: 'default'
              }}
            >
              {option}
              {idx === results.correctAnswer && ' ✓'}
            </button>
          ))}
        </div>
        <div style={{ 
          background: '#f3f4f6', 
          padding: '30px', 
          borderRadius: '16px',
          marginTop: '30px',
          fontSize: '1.8rem'
        }}>
          <strong>Explanation:</strong> {results.explanation}
        </div>
      </div>
    );
  }

  const colors = ['#ef4444', '#f59e0b', '#10b981', '#3b82f6'];

  return (
    <div className="card">
      <div style={{ 
        display: 'flex', 
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '40px'
      }}>
        <h2 style={{ fontSize: '2.5rem' }}>⏱️ Time: {timeLeft}s</h2>
        {submitted && (
          <div style={{ 
            background: '#10b981', 
            color: 'white', 
            padding: '15px 30px',
            borderRadius: '12px',
            fontSize: '1.8rem'
          }}>
            ✓ Answer Submitted!
          </div>
        )}
      </div>

      <div className="question-text">{question.text}</div>

      <div className="answer-grid">
        {question.options.map((option, idx) => (
          <button
            key={idx}
            className="answer-btn"
            style={{
              background: colors[idx],
              opacity: selectedAnswer === idx ? 1 : (selectedAnswer === null ? 1 : 0.6),
              transform: selectedAnswer === idx ? 'scale(1.05)' : 'scale(1)',
              border: selectedAnswer === idx ? '5px solid white' : 'none'
            }}
            onClick={() => !submitted && setSelectedAnswer(idx)}
            disabled={submitted}
          >
            {option}
          </button>
        ))}
      </div>

      {selectedAnswer !== null && !submitted && (
        <button 
          className="btn btn-primary" 
          onClick={handleSubmit}
          style={{ 
            width: '100%',
            marginTop: '30px',
            fontSize: '2rem',
            padding: '30px'
          }}
        >
          ✅ Submit Answer
        </button>
      )}
    </div>
  );
}

export default App;