import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Game } from './game/engine.js';
import {
  initSDK, loadingStart, loadingStop, gameplayStart, gameplayStop,
  happytime, requestAd, loadNumber, saveNumber,
} from './sdk.js';

const BEST_KEY = 'neondash_best';
const COINS_KEY = 'neondash_coins';

export default function App() {
  const canvasRef = useRef(null);
  const gameRef = useRef(null);

  const [screen, setScreen] = useState('menu'); // menu | playing | over
  const [score, setScore] = useState(0);
  const [coins, setCoins] = useState(0);
  const [combo, setCombo] = useState(1);
  const [power, setPower] = useState({ shield: 0, magnet: 0 });
  const [best, setBest] = useState(0);
  const [totalCoins, setTotalCoins] = useState(0);
  const [result, setResult] = useState(null);
  const [newBest, setNewBest] = useState(false);
  const [muted, setMuted] = useState(false);
  const [canRevive, setCanRevive] = useState(true);
  const [busy, setBusy] = useState(false);

  const bestRef = useRef(0);
  const totalCoinsRef = useRef(0);

  // boot: SDK + saved data + engine
  useEffect(() => {
    let game;
    let cancelled = false;
    (async () => {
      loadingStart();
      await initSDK();
      if (cancelled) return;
      const b = loadNumber(BEST_KEY, 0);
      const c = loadNumber(COINS_KEY, 0);
      bestRef.current = b;
      totalCoinsRef.current = c;
      setBest(b);
      setTotalCoins(c);

      game = new Game(canvasRef.current, {
        onScore: (s, c2) => { setScore(s); setCoins(c2); },
        onCombo: setCombo,
        onPower: (p) => setPower((old) => (
          Math.ceil(old.shield) === Math.ceil(p.shield) && Math.ceil(old.magnet) === Math.ceil(p.magnet) ? old : p
        )),
        onGameOver: (r) => {
          gameplayStop();
          const isBest = r.score > bestRef.current;
          if (isBest) {
            bestRef.current = r.score;
            setBest(r.score);
            saveNumber(BEST_KEY, r.score);
            happytime();
          }
          totalCoinsRef.current += r.coins;
          setTotalCoins(totalCoinsRef.current);
          saveNumber(COINS_KEY, totalCoinsRef.current);
          setNewBest(isBest);
          setResult(r);
          // short delay so the explosion is visible before the panel appears
          setTimeout(() => setScreen('over'), 650);
        },
      });
      gameRef.current = game;
      loadingStop();
    })();
    return () => { cancelled = true; game?.destroy(); };
  }, []);

  // pause when the tab is hidden
  useEffect(() => {
    const onVis = () => {
      const g = gameRef.current;
      if (!g) return;
      if (document.hidden) g.pause(); else g.resume();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const begin = useCallback(() => {
    const g = gameRef.current;
    if (!g) return;
    g.start();
    setCanRevive(true);
    setScreen('playing');
    gameplayStart();
  }, []);

  // midgame ad at the natural break between runs, then start
  const playAgain = useCallback(() => {
    if (busy) return;
    setBusy(true);
    const g = gameRef.current;
    requestAd('midgame', {
      onStart: () => g?.setMuted(true),
      onDone: () => {
        g?.setMuted(muted);
        setBusy(false);
        begin();
      },
    });
  }, [begin, busy, muted]);

  const revive = useCallback(() => {
    if (busy) return;
    setBusy(true);
    const g = gameRef.current;
    requestAd('rewarded', {
      onStart: () => g?.setMuted(true),
      onDone: (ok) => {
        g?.setMuted(muted);
        setBusy(false);
        if (ok) {
          g.revive();
          setCanRevive(false);
          setScreen('playing');
          gameplayStart();
        } else {
          setCanRevive(false);
        }
      },
    });
  }, [busy, muted]);

  const toggleMute = () => {
    setMuted((m) => { gameRef.current?.setMuted(!m); return !m; });
  };

  return (
    <div className="app">
      <canvas ref={canvasRef} className="stage" />

      {screen === 'playing' && (
        <div className="hud">
          <div className="hud-left">
            <div className="score">{score}</div>
            <div className="sub">★ {coins}</div>
          </div>
          <div className="hud-right">
            {combo > 1 && <div className="combo" key={combo}>x{combo}</div>}
            {power.shield > 0 && <div className="pill shield">SHIELD {Math.ceil(power.shield)}</div>}
            {power.magnet > 0 && <div className="pill magnet">MAGNET {Math.ceil(power.magnet)}</div>}
          </div>
        </div>
      )}

      <button className="mute" onClick={toggleMute} aria-label="Toggle sound">
        {muted ? '🔇' : '🔊'}
      </button>

      {screen === 'menu' && (
        <div className="panel">
          <h1 className="title">NEON<br />DASH</h1>
          <p className="tag">Dodge. Collect. Chain combos.</p>
          <button className="btn primary" onClick={begin}>PLAY</button>
          <div className="stats">
            <span>Best <b>{best}</b></span>
            <span>★ Total <b>{totalCoins}</b></span>
          </div>
          <ul className="help">
            <li>Move with mouse, touch or ← → / A D</li>
            <li>Grab coins to build your combo (up to x8)</li>
            <li>Brush past danger for CLOSE! bonuses</li>
          </ul>
        </div>
      )}

      {screen === 'over' && result && (
        <div className="panel">
          <h2 className="over">CRASHED</h2>
          {newBest && <div className="newbest">NEW BEST!</div>}
          <div className="big">{result.score}</div>
          <div className="stats">
            <span>Best <b>{best}</b></span>
            <span>★ <b>{result.coins}</b></span>
            <span>Time <b>{Math.floor(result.time)}s</b></span>
          </div>
          {canRevive && (
            <button className="btn revive" onClick={revive} disabled={busy}>
              ▶ WATCH AD TO CONTINUE
            </button>
          )}
          <button className="btn primary" onClick={playAgain} disabled={busy}>
            {busy ? 'LOADING…' : 'PLAY AGAIN'}
          </button>
        </div>
      )}
    </div>
  );
}
