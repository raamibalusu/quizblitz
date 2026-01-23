import { useState, useEffect } from 'react';
import io from 'socket.io-client';
import { Trophy, Users, Zap, Brain, Clock, CheckCircle, XCircle } from 'lucide-react';

const socket = io('https://quizblitz-server.onrender.com');

function App() {
  const [page, setPage] = useState('home');
  const [gameCode, setGameCode] = useState('');
  const [game, setGame] = useState(null);
  const [currentQuestion, setCurrentQuestion] = useState(null);
  const [results, setResults] = useState(null);

  useEffect(() => {
    socket.on('gameCreated', (data) => {
      console.log('Game created:', data);
      setGameCode(data.code);
      setGame(data.game);
      setPage('lobby');
    });

    socket.on('joinedGame', (data) => {
      console.log('Joined game:', data);
      setGame(data.game);
      setGameCode(data.game.code);
      setPage('lobby');
    });

    socket.on('playerJoined', (data) => {
      console.log('Player joined:', data);
      setGame(prev => ({ ...prev, players: data.players }));
    });

    socket.on('gameStarted', () => {
      console.log('Game started!');
      setPage('waiting');
    });

    socket.on('newQuestion', (data) => {
      console.log('New question received:', data);
      setCurrentQuestion(data.question);
      setResults(null);
      setPage('game');
    });

    socket.on('questionResults', (data) => {
      console.log('Question results:', data);
      setResults(data);
      setGame(prev => ({
        ...prev,
        players: prev.players.map(p => {
          const result = data.results.find(r => r.playerId === p.id);
          return result ? { ...p, score: result.score } : p;
        })
      }));
      setPage('results');
    });

    socket.on('gameEnded', (data) => {
      console.log('Game ended:', data);
      setGame(prev => ({ ...prev, finalScores: data.scores }));
      setPage('leaderboard');
    });

    socket.on('joinError', (data) => {
      alert(data.message);
    });

    socket.on('hostLeft', () => {
      alert('Host left the game!');
      setPage('home');
      setGame(null);
      setGameCode('');
    });

    return () => {
      socket.off('gameCreated');
      socket.off('joinedGame');
      socket.off('playerJoined');
      socket.off('gameStarted');
      socket.off('newQuestion');
      socket.off('questionResults');
      socket.off('gameEnded');
      socket.off('joinError');
      socket.off('hostLeft');
    };
  }, []);

  if (page === 'home') return <HomePage setPage={setPage} />;
  if (page === 'create') return <CreateGame setPage={setPage} />;
  if (page === 'join') return <JoinGame setPage={setPage} />;
  if (page === 'import') return <ImportQuestions setPage={setPage} />;
  if (page === 'lobby') return <Lobby game={game} gameCode={gameCode} setPage={setPage} />;
  if (page === 'waiting') return <WaitingScreen />;
  if (page === 'game') return <GamePlay game={game} question={currentQuestion} />;
  if (page === 'results') return <ResultsScreen game={game} results={results} />;
  if (page === 'leaderboard') return <Leaderboard game={game} setPage={setPage} />;

  return null;
}

function HomePage({ setPage }) {
  return (
    <div className="container">
      <div className="card">
        <div className="icon-large">
          <Zap size={64} />
        </div>
        <h1 className="title">QuizBlitz</h1>
        <p style={{ textAlign: 'center', opacity: 0.9, marginBottom: '2rem' }}>
          Real-time multiplayer trivia • Speed-based scoring
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', width: '100%' }}>
          <button className="btn btn-primary" onClick={() => setPage('create')}>
            Create Game
          </button>
          <button className="btn btn-secondary" onClick={() => setPage('join')}>
            Join Game
          </button>
          <button className="btn btn-secondary" onClick={() => setPage('import')}>
            Import Custom Questions
          </button>
        </div>
      </div>
    </div>
  );
}

function CreateGame({ setPage }) {
  const [playerName, setPlayerName] = useState('');
  const [topic, setTopic] = useState('');
  const [topics, setTopics] = useState([]);
  const [mode, setMode] = useState('classic');
  const [numQuestions, setNumQuestions] = useState(5);

  useEffect(() => {
    socket.emit('getTopics');
    socket.on('topics', (data) => {
      setTopics(data);
      if (data.length > 0) setTopic(data[0]);
    });

    return () => socket.off('topics');
  }, []);

  const handleCreate = () => {
    if (!playerName.trim()) {
      alert('Please enter your name!');
      return;
    }
    socket.emit('createGame', { playerName, topic, mode, numQuestions });
  };

  return (
    <div className="container">
      <div className="card">
        <h2 className="title">Create Game</h2>

        <div style={{ width: '100%' }}>
          <label className="label">Your Name</label>
          <input
            type="text"
            className="input"
            value={playerName}
            onChange={(e) => setPlayerName(e.target.value)}
            placeholder="Enter your name"
            maxLength={20}
          />
        </div>

        <div style={{ width: '100%' }}>
          <label className="label">Topic</label>
          <select className="input" value={topic} onChange={(e) => setTopic(e.target.value)}>
            {topics.map(t => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>

        <div style={{ width: '100%' }}>
          <label className="label">Game Mode</label>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button
              className={`mode-btn ${mode === 'classic' ? 'active' : ''}`}
              onClick={() => setMode('classic')}
            >
              Classic
            </button>
            <button
              className={`mode-btn ${mode === 'speed' ? 'active' : ''}`}
              onClick={() => setMode('speed')}
            >
              Speed Round
            </button>
          </div>
        </div>

        <div style={{ width: '100%' }}>
          <label className="label">Number of Questions: {numQuestions}</label>
          <input
            type="range"
            min="3"
            max="10"
            value={numQuestions}
            onChange={(e) => setNumQuestions(parseInt(e.target.value))}
            style={{ width: '100%' }}
          />
        </div>

        <div style={{ display: 'flex', gap: '1rem', width: '100%' }}>
          <button className="btn btn-secondary" onClick={() => setPage('home')}>
            Back
          </button>
          <button className="btn btn-primary" onClick={handleCreate}>
            Create Game
          </button>
        </div>
      </div>
    </div>
  );
}

function JoinGame({ setPage }) {
  const [playerName, setPlayerName] = useState('');
  const [code, setCode] = useState('');

  const handleJoin = () => {
    if (!playerName.trim()) {
      alert('Please enter your name!');
      return;
    }
    if (code.length !== 5) {
      alert('Game code must be 5 digits!');
      return;
    }
    socket.emit('joinGame', { code, playerName });
  };

  return (
    <div className="container">
      <div className="card">
        <h2 className="title">Join Game</h2>

        <div style={{ width: '100%' }}>
          <label className="label">Your Name</label>
          <input
            type="text"
            className="input"
            value={playerName}
            onChange={(e) => setPlayerName(e.target.value)}
            placeholder="Enter your name"
            maxLength={20}
          />
        </div>

        <div style={{ width: '100%' }}>
          <label className="label">Game Code</label>
          <input
            type="text"
            className="input"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            placeholder="12345"
            maxLength={5}
            style={{ fontSize: '2rem', textAlign: 'center', letterSpacing: '0.5rem' }}
          />
        </div>

        <div style={{ display: 'flex', gap: '1rem', width: '100%' }}>
          <button className="btn btn-secondary" onClick={() => setPage('home')}>
            Back
          </button>
          <button className="btn btn-primary" onClick={handleJoin}>
            Join Game
          </button>
        </div>
      </div>
    </div>
  );
}

function ImportQuestions({ setPage }) {
  const [topic, setTopic] = useState('');
  const [numQuestions, setNumQuestions] = useState(5);
  const [questions, setQuestions] = useState([]);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    const initialQuestions = Array.from({ length: numQuestions }, () => ({
      text: '',
      options: ['', '', '', ''],
      correctAnswer: 0,
      explanation: ''
    }));
    setQuestions(initialQuestions);
  }, [numQuestions]);

  useEffect(() => {
    socket.on('importSuccess', (data) => {
      alert(`✅ Successfully imported ${data.count} questions for topic: ${data.topic}`);
      setPage('home');
      setImporting(false);
    });

    socket.on('importError', (data) => {
      alert(`❌ Error: ${data.message}`);
      setImporting(false);
    });

    return () => {
      socket.off('importSuccess');
      socket.off('importError');
    };
  }, [setPage]);

  const updateQuestion = (index, field, value) => {
    const updated = [...questions];
    updated[index] = { ...updated[index], [field]: value };
    setQuestions(updated);
  };

  const updateOption = (qIndex, oIndex, value) => {
    const updated = [...questions];
    updated[qIndex].options[oIndex] = value;
    setQuestions(updated);
  };

  const handleImport = () => {
    if (!topic.trim()) {
      alert('Please enter a topic name!');
      return;
    }

    const invalid = questions.some(q =>
      !q.text.trim() ||
      q.options.some(o => !o.trim()) ||
      !q.explanation.trim()
    );

    if (invalid) {
      alert('Please fill out all questions, options, and explanations!');
      return;
    }

    setImporting(true);
    socket.emit('importQuestions', { topic, questions });
  };

  return (
    <div className="container">
      <div className="card" style={{ maxWidth: '800px' }}>
        <h2 className="title">Import Questions</h2>

        <div style={{ width: '100%' }}>
          <label className="label">Topic Name</label>
          <input
            type="text"
            className="input"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="e.g., Space Exploration"
          />
        </div>

        <div style={{ width: '100%' }}>
          <label className="label">Number of Questions: {numQuestions}</label>
          <input
            type="range"
            min="3"
            max="15"
            value={numQuestions}
            onChange={(e) => setNumQuestions(parseInt(e.target.value))}
            style={{ width: '100%' }}
          />
        </div>

        <div style={{
          width: '100%',
          maxHeight: '65vh',
          overflowY: 'auto',
          padding: '1rem',
          background: 'rgba(255,255,255,0.05)',
          borderRadius: '12px'
        }}>
          {questions.map((q, qIdx) => (
            <div key={qIdx} style={{
              background: 'rgba(255,255,255,0.08)',
              padding: '1.5rem',
              borderRadius: '12px',
              marginBottom: '1.5rem'
            }}>
              <h3 style={{ marginBottom: '1rem', color: '#fff' }}>Question #{qIdx + 1}</h3>

              <label className="label">Question Text</label>
              <input
                type="text"
                className="input"
                value={q.text}
                onChange={(e) => updateQuestion(qIdx, 'text', e.target.value)}
                placeholder="Enter your question..."
                style={{ marginBottom: '1rem' }}
              />

              <label className="label">Answer Choices</label>
              {q.options.map((opt, oIdx) => (
                <div key={oIdx} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                  <span style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '50%',
                    background: q.correctAnswer === oIdx ? '#10b981' : '#6366f1',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 'bold',
                    color: '#fff'
                  }}>
                    {String.fromCharCode(65 + oIdx)}
                  </span>
                  <input
                    type="text"
                    className="input"
                    value={opt}
                    onChange={(e) => updateOption(qIdx, oIdx, e.target.value)}
                    placeholder={`Option ${String.fromCharCode(65 + oIdx)}`}
                    style={{ flex: 1, marginBottom: 0 }}
                  />
                </div>
              ))}

              <label className="label" style={{ marginTop: '1rem' }}>Correct Answer</label>
              <select
                className="input"
                value={q.correctAnswer}
                onChange={(e) => updateQuestion(qIdx, 'correctAnswer', parseInt(e.target.value))}
                style={{ marginBottom: '1rem' }}
              >
                {q.options.map((_, idx) => (
                  <option key={idx} value={idx}>
                    {String.fromCharCode(65 + idx)} - {q.options[idx] || '(empty)'}
                  </option>
                ))}
              </select>

              <label className="label">Explanation</label>
              <textarea
                className="input"
                value={q.explanation}
                onChange={(e) => updateQuestion(qIdx, 'explanation', e.target.value)}
                placeholder="Explain why this answer is correct..."
                rows={3}
                style={{ resize: 'vertical' }}
              />
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', gap: '1rem', width: '100%' }}>
          <button className="btn btn-secondary" onClick={() => setPage('home')}>
            Back
          </button>
          <button
            className="btn btn-primary"
            onClick={handleImport}
            disabled={importing}
          >
            {importing ? '⏳ Importing...' : '✅ Import Questions'}
          </button>
        </div>
      </div>
    </div>
  );
}

function Lobby({ game, gameCode, setPage }) {
  const isHost = game && socket.id === game.host;

  const handleStart = () => {
    console.log('Starting game with code:', gameCode);
    socket.emit('startGame', { code: gameCode });
  };

  return (
    <div className="container">
      <div className="card">
        <h2 className="title">Game Lobby</h2>

        <div style={{
          fontSize: '3rem',
          fontWeight: 'bold',
          letterSpacing: '1rem',
          textAlign: 'center',
          padding: '1rem',
          background: 'rgba(255,255,255,0.1)',
          borderRadius: '12px',
          marginBottom: '2rem'
        }}>
          {gameCode}
        </div>

        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <p style={{ fontSize: '1.2rem', opacity: 0.9 }}>
            <Brain size={20} style={{ verticalAlign: 'middle', marginRight: '0.5rem' }} />
            {game?.topic}
          </p>
          <p style={{ opacity: 0.7 }}>
            {game?.mode === 'classic' ? '⏱️ Classic Mode' : '⚡ Speed Round'} • {game?.numQuestions} Questions
          </p>
        </div>

        <div style={{ width: '100%', marginBottom: '2rem' }}>
          <h3 style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Users size={20} />
            Players ({game?.players?.length || 0})
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {game?.players?.map((player, idx) => (
              <div key={idx} className="player-badge">
                {player.name}
                {player.id === game.host && ' 👑'}
              </div>
            ))}
          </div>
        </div>

        {isHost ? (
          <button
            className="btn btn-primary"
            onClick={handleStart}
            disabled={!game?.players || game.players.length < 1}
          >
            Start Game
          </button>
        ) : (
          <p style={{ textAlign: 'center', opacity: 0.7 }}>
            Waiting for host to start the game...
          </p>
        )}

        <button className="btn btn-secondary" onClick={() => setPage('home')} style={{ marginTop: '1rem' }}>
          Leave Game
        </button>
      </div>
    </div>
  );
}

function WaitingScreen() {
  return (
    <div className="container">
      <div className="card">
        <div style={{ textAlign: 'center' }}>
          <Zap size={64} style={{ marginBottom: '1rem', animation: 'pulse 1.5s infinite' }} />
          <h2 className="title">Get Ready!</h2>
          <p style={{ opacity: 0.7 }}>Loading first question...</p>
        </div>
      </div>
    </div>
  );
}

function GamePlay({ game, question }) {
  const [selectedAnswer, setSelectedAnswer] = useState(null);
  const [startTime] = useState(Date.now());
  const [timeLeft, setTimeLeft] = useState(15);

  useEffect(() => {
    setSelectedAnswer(null);
    setTimeLeft(15);

    const timer = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [question]);

  const handleAnswer = (answerIndex) => {
    if (selectedAnswer !== null) return;

    setSelectedAnswer(answerIndex);
    const responseTime = Date.now() - startTime;

    socket.emit('submitAnswer', {
      code: game.code,
      answer: answerIndex,
      responseTime
    });
  };

  if (!question) {
    return (
      <div className="container">
        <div className="card">
          <p style={{ textAlign: 'center' }}>Loading question...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="container">
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
          <span style={{ opacity: 0.7 }}>
            Question {question.index + 1} / {question.total}
          </span>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            fontSize: '1.5rem',
            fontWeight: 'bold',
            color: timeLeft <= 5 ? '#ef4444' : '#10b981'
          }}>
            <Clock size={24} />
            {timeLeft}s
          </div>
        </div>

        <h2 className="question-text">{question.text}</h2>

        <div className="answer-grid">
          {question.options.map((option, idx) => (
            <button
              key={idx}
              className={`answer-btn ${selectedAnswer === idx ? 'selected' : ''}`}
              onClick={() => handleAnswer(idx)}
              disabled={selectedAnswer !== null}
            >
              <span className="answer-letter">{String.fromCharCode(65 + idx)}</span>
              <span>{option}</span>
            </button>
          ))}
        </div>

        {selectedAnswer !== null && (
          <p style={{ textAlign: 'center', marginTop: '1rem', opacity: 0.7 }}>
            ✅ Answer submitted! Waiting for others...
          </p>
        )}
      </div>
    </div>
  );
}

function ResultsScreen({ game, results }) {
  const isHost = game && socket.id === game.host;

  const handleNext = () => {
    socket.emit('nextQuestion', { code: game.code });
  };

  if (!results) {
    return (
      <div className="container">
        <div className="card">
          <p style={{ textAlign: 'center' }}>Loading results...</p>
        </div>
      </div>
    );
  }

  const myResult = results.results.find(r => r.playerId === socket.id);

  return (
    <div className="container">
      <div className="card">
        <div style={{
          textAlign: 'center',
          padding: '2rem',
          background: myResult?.correct ? 'rgba(16, 185, 129, 0.1)' : 'rgba(239, 68, 68, 0.1)',
          borderRadius: '12px',
          marginBottom: '2rem'
        }}>
          {myResult?.correct ? (
            <>
              <CheckCircle size={64} color="#10b981" style={{ marginBottom: '1rem' }} />
              <h2 style={{ color: '#10b981', marginBottom: '0.5rem' }}>Correct!</h2>
              <p style={{ fontSize: '2rem', fontWeight: 'bold', color: '#10b981' }}>
                +{myResult.points} points
              </p>
              <p style={{ opacity: 0.7, marginTop: '0.5rem' }}>
                <Clock size={16} style={{ verticalAlign: 'middle' }} /> {(myResult.responseTime / 1000).toFixed(2)}s
              </p>
            </>
          ) : (
            <>
              <XCircle size={64} color="#ef4444" style={{ marginBottom: '1rem' }} />
              <h2 style={{ color: '#ef4444' }}>Incorrect</h2>
              <p style={{ opacity: 0.7, marginTop: '0.5rem' }}>
                <Clock size={16} style={{ verticalAlign: 'middle' }} /> {myResult?.responseTime ? (myResult.responseTime / 1000).toFixed(2) : '0.00'}s
              </p>
            </>
          )}
        </div>

        <div style={{
          background: 'rgba(99, 102, 241, 0.1)',
          padding: '1.5rem',
          borderRadius: '12px',
          marginBottom: '2rem'
        }}>
          <h3 style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Brain size={20} />
            Explanation
          </h3>
          <p style={{ lineHeight: '1.6', opacity: 0.9' }}>
            {results.explanation}
          </p>
        </div>

        <div style={{ marginBottom: '2rem' }}>
          <h3 style={{ marginBottom: '1rem' }}>Player Results</h3>
          {results.results
            .sort((a, b) => b.score - a.score)
            .map((result, idx) => (
              <div key={idx} className="leaderboard-item">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  {result.correct ? (
                    <CheckCircle size={20} color="#10b981" />
                  ) : (
                    <XCircle size={20} color="#ef4444" />
                  )}
                  <span>{result.playerName}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                  <span style={{ opacity: 0.7, fontSize: '0.9rem' }}>
                    {(result.responseTime / 1000).toFixed(2)}s
                  </span>
                  <span style={{ fontWeight: 'bold' }}>
                    {result.correct ? `+${result.points}` : '0'} pts
                  </span>
                  <span style={{ opacity: 0.7 }}>
                    Total: {result.score}
                  </span>
                </div>
              </div>
            ))}
        </div>

        {isHost ? (
          <button className="btn btn-primary" onClick={handleNext}>
            Next Question ▶️
          </button>
        ) : (
          <p style={{ textAlign: 'center', opacity: 0.7 }}>
            Waiting for host to continue...
          </p>
        )}
      </div>
    </div>
  );
}

function Leaderboard({ game, setPage }) {
  const scores = game?.finalScores || [];

  return (
    <div className="container">
      <div className="card">
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <Trophy size={64} color="#fbbf24" style={{ marginBottom: '1rem' }} />
          <h2 className="title">Game Over!</h2>
        </div>

        <div style={{ width: '100%', marginBottom: '2rem' }}>
          {scores.map((player, idx) => (
            <div
              key={idx}
              className="leaderboard-item"
              style={{
                background: idx === 0 ? 'rgba(251, 191, 36, 0.2)' : undefined,
                border: idx === 0 ? '2px solid #fbbf24' : undefined
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                <span style={{ fontSize: '2rem', fontWeight: 'bold', minWidth: '3rem' }}>
                  {idx === 0 ? '👑' : `#${idx + 1}`}
                </span>
                <span style={{ fontSize: '1.2rem' }}>{player.name}</span>
              </div>
              <span style={{ fontSize: '1.5rem', fontWeight: 'bold', color: '#fbbf24' }}>
                {player.score}
              </span>
            </div>
          ))}
        </div>

        <button className="btn btn-primary" onClick={() => setPage('home')}>
          Back to Home
        </button>
      </div>
    </div>
  );
}

export default App;