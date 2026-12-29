import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import HeroScene3D from './components/HeroScene3D.jsx';
import HandDiagramSVG from './components/HandDiagramSVG.jsx';
import { SIGNS, SIGN_MAP, ALIAS, PRESETS, DEMO_IDS, BONES } from './data/signs.js';
import { CFG, createHybridRuntime, classifyFrame, pushVote } from './engine/classifier.js';

gsap.registerPlugin(ScrollTrigger, useGSAP);

const STORAGE_CALIB = 'signtalk_calib_v2';
const STORAGE_HIST = 'signtalk_history_v2';
const STORAGE_THEME = 'signtalk_theme_v2';
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const CDN_SOURCES = [
  {
    mod: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/vision_bundle.mjs',
    wasm: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm'
  },
  {
    mod: 'https://unpkg.com/@mediapipe/tasks-vision@0.10.35/vision_bundle.mjs',
    wasm: 'https://unpkg.com/@mediapipe/tasks-vision@0.10.35/wasm'
  },
  {
    mod: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs',
    wasm: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'
  }
];

const TABS = [
  { id: 'kamus', label: 'Kamus' },
  { id: 'latihan', label: 'Latihan' },
  { id: 'kalimat', label: 'Kalimat' },
  { id: 'kalibrasi', label: 'Kalibrasi' },
  { id: 'riwayat', label: 'Riwayat' }
];

const FILTERS = [
  { id: 'all', label: 'Semua' },
  { id: 'static', label: 'Statis' },
  { id: 'motion', label: 'Gerak' }
];

const FINGER_NAMES = [
  { key: 'thumb', label: 'Jempol' },
  { key: 'index', label: 'Telunjuk' },
  { key: 'middle', label: 'Tengah' },
  { key: 'ring', label: 'Manis' },
  { key: 'pinky', label: 'Kelingking' }
];

function safeReadJson(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function tokenizeSentence(text) {
  const cleaned = text
    .toLowerCase()
    .replace(/[.,!?;:"'()]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const steps = [];
  for (const token of cleaned) {
    let matchedId = null;
    for (const sign of SIGNS) {
      if (sign.id === token || sign.word.toLowerCase() === token) {
        matchedId = sign.id;
        break;
      }
    }
    if (!matchedId) {
      for (const [id, aliases] of Object.entries(ALIAS)) {
        if (aliases.includes(token)) {
          matchedId = id;
          break;
        }
      }
    }
    if (matchedId) {
      steps.push({ id: matchedId });
    } else {
      steps.push({ note: `Kata "${token}" belum tersedia di daftar isyarat.` });
    }
  }
  return steps;
}

function Sparkline({ values }) {
  const w = 96;
  const h = 24;
  if (!values.length) return null;
  const max = Math.max(30, ...values);
  const pts = values
    .map((v, i) => {
      const x = values.length === 1 ? w : (i / (values.length - 1)) * w;
      const y = h - Math.min(1, v / max) * (h - 4) - 2;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <polyline points={pts} fill="none" stroke="#7ec4f7" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export default function App() {
  const rootRef = useRef(null);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const studioRef = useRef(null);
  const settingsRef = useRef(null);
  const streamRef = useRef(null);
  const landmarkerRef = useRef(null);
  const rafRef = useRef(null);
  const runtimeRef = useRef(createHybridRuntime());
  const lastFrameRef = useRef(0);
  const lastVecRef = useRef(null);
  const holdStartRef = useRef(null);
  const holdIdRef = useRef(null);
  const lastCommitRef = useRef({ id: null, t: 0 });
  const fpsSamplesRef = useRef([]);
  const toastSeqRef = useRef(0);

  const [menuOpen, setMenuOpen] = useState(false);
  const [stageHovered, setStageHovered] = useState(false);
  const [mode, setMode] = useState('idle');
  const [loadingCam, setLoadingCam] = useState(false);
  const [camError, setCamError] = useState('');
  const [mirror, setMirror] = useState(true);
  const [lightsOn, setLightsOn] = useState(true);
  const [lightIntensity, setLightIntensity] = useState(0.85);
  const [lightTheme, setLightTheme] = useState(() => safeReadJson(STORAGE_THEME, false));
  const [activeTab, setActiveTab] = useState('kamus');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState('all');
  const [toasts, setToasts] = useState([]);

  const [liveWord, setLiveWord] = useState(null);
  const [liveConf, setLiveConf] = useState(0);
  const [stability, setStability] = useState(0);
  const [candidates, setCandidates] = useState([]);
  const [fingerState, setFingerState] = useState({ thumb: false, index: false, middle: false, ring: false, pinky: false });
  const [fps, setFps] = useState(0);
  const [fpsSeries, setFpsSeries] = useState([]);

  const [sentence, setSentence] = useState([]);
  const [demoId, setDemoId] = useState(DEMO_IDS[0]);
  const [practiceId, setPracticeId] = useState('halo');
  const [practiceSuccess, setPracticeSuccess] = useState(0);
  const [presetIdx, setPresetIdx] = useState(0);
  const [customSentence, setCustomSentence] = useState('');
  const [sentenceSteps, setSentenceSteps] = useState(PRESETS[0].steps);
  const [stepIndex, setStepIndex] = useState(0);

  const [calib, setCalib] = useState(() => safeReadJson(STORAGE_CALIB, {}));
  const [calibTarget, setCalibTarget] = useState('halo');
  const [history, setHistory] = useState(() => safeReadJson(STORAGE_HIST, []));

  const calibRef = useRef(calib);
  useEffect(() => {
    calibRef.current = calib;
    try {
      window.localStorage.setItem(STORAGE_CALIB, JSON.stringify(calib));
    } catch {
      return;
    }
  }, [calib]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_HIST, JSON.stringify(history.slice(0, 60)));
    } catch {
      return;
    }
  }, [history]);

  const pushToast = useCallback((msg, tone = 'info') => {
    const id = ++toastSeqRef.current;
    setToasts((prev) => [...prev.slice(-3), { id, msg, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3000);
  }, []);

  useEffect(() => {
    const onOutside = (e) => {
      if (menuOpen && settingsRef.current && !settingsRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', onOutside);
    return () => document.removeEventListener('pointerdown', onOutside);
  }, [menuOpen]);

  useEffect(() => {
    document.body.classList.toggle('mode-live', mode === 'live');
    document.body.classList.toggle('mode-demo', mode === 'demo');
    document.body.classList.toggle('lights-paused', !lightsOn);
    document.body.classList.toggle('theme-light', lightTheme);
    document.documentElement.style.setProperty('--light-intensity', String(lightIntensity));
    try {
      window.localStorage.setItem(STORAGE_THEME, JSON.stringify(lightTheme));
    } catch {
      return;
    }
  }, [mode, lightsOn, lightIntensity, lightTheme]);

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !lightsOn) return undefined;
    const onMove = (e) => {
      const x = `${((e.clientX / window.innerWidth) * 100).toFixed(1)}%`;
      const y = `${((e.clientY / window.innerHeight) * 100).toFixed(1)}%`;
      document.documentElement.style.setProperty('--mx', x);
      document.documentElement.style.setProperty('--my', y);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [lightsOn]);

  useGSAP(
    () => {
      const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (prefersReduced) return;

      gsap.from('.kinetic-line-inner', {
        yPercent: 110,
        opacity: 0,
        duration: 0.95,
        ease: 'power4.out',
        stagger: 0.1
      });

      gsap.from('.hero-copy-reveal', {
        y: 26,
        opacity: 0,
        duration: 0.8,
        ease: 'power3.out',
        stagger: 0.12,
        delay: 0.25
      });

      gsap.to('.beam-1', {
        yPercent: 28,
        xPercent: -8,
        ease: 'none',
        scrollTrigger: {
          trigger: rootRef.current,
          start: 'top top',
          end: 'bottom bottom',
          scrub: 0.6
        }
      });

      gsap.to('.beam-2', {
        yPercent: -24,
        xPercent: 10,
        ease: 'none',
        scrollTrigger: {
          trigger: rootRef.current,
          start: 'top top',
          end: 'bottom bottom',
          scrub: 0.8
        }
      });

      gsap.to('.stage-3d', {
        y: 44,
        scale: 0.95,
        ease: 'none',
        scrollTrigger: {
          trigger: '.hero',
          start: 'top top',
          end: 'bottom top',
          scrub: 0.5
        }
      });

      gsap.from('.studio .panel', {
        y: 38,
        opacity: 0,
        duration: 0.8,
        ease: 'power3.out',
        stagger: 0.12,
        scrollTrigger: {
          trigger: '.studio',
          start: 'top 86%',
          once: true
        }
      });
    },
    { scope: rootRef }
  );

  const commitSign = useCallback(
    (id, score, source) => {
      const sign = SIGN_MAP[id];
      if (!sign) return;
      const now = Date.now();
      if (lastCommitRef.current.id === id && now - lastCommitRef.current.t < 1500) return;
      lastCommitRef.current = { id, t: now };
      setSentence((prev) => [...prev, sign.word]);
      const timeStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      setHistory((prev) => [{ word: sign.word, id, score, source, time: timeStr }, ...prev].slice(0, 60));

      if (activeTab === 'latihan' && id === practiceId) {
        setPracticeSuccess((n) => n + 1);
        pushToast(`Cocok: ${sign.word}`, 'ok');
      }
      if (activeTab === 'kalimat') {
        const cur = sentenceSteps[stepIndex];
        if (cur && cur.id === id) {
          setStepIndex((i) => Math.min(sentenceSteps.length, i + 1));
          pushToast(`Langkah tepat: ${sign.word}`, 'ok');
        }
      }
    },
    [activeTab, practiceId, sentenceSteps, stepIndex, pushToast]
  );

  const stopCamera = useCallback(
    (notify = false) => {
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((tr) => tr.stop());
        streamRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
      const ctx = canvasRef.current?.getContext('2d');
      if (ctx && canvasRef.current) {
        ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
      }
      setStability(0);
      setLiveWord(null);
      setLiveConf(0);
      setCandidates([]);
      setFps(0);
      setMode((m) => (m === 'live' ? 'idle' : m));
      if (notify) pushToast('Kamera dimatikan.', 'info');
    },
    [pushToast]
  );

  const loadLandmarker = useCallback(async () => {
    if (landmarkerRef.current) return landmarkerRef.current;
    let lastErr = null;
    for (const src of CDN_SOURCES) {
      try {
        const dynamicImport = new Function('u', 'return import(u)');
        const mod = await dynamicImport(src.mod);
        const fileset = await mod.FilesetResolver.forVisionTasks(src.wasm);
        try {
          const lm = await mod.HandLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: MODEL_URL, delegate: 'GPU' },
            runningMode: 'VIDEO',
            numHands: 1,
            minHandDetectionConfidence: 0.6,
            minHandPresenceConfidence: 0.6,
            minTrackingConfidence: 0.55
          });
          landmarkerRef.current = lm;
          return lm;
        } catch {
          const lm = await mod.HandLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: MODEL_URL, delegate: 'CPU' },
            runningMode: 'VIDEO',
            numHands: 1,
            minHandDetectionConfidence: 0.6,
            minHandPresenceConfidence: 0.6,
            minTrackingConfidence: 0.55
          });
          landmarkerRef.current = lm;
          return lm;
        }
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error('Gagal memuat model deteksi.');
  }, []);

  const runLoop = useCallback(() => {
    const loop = (now) => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const lm = landmarkerRef.current;
      if (!video || !canvas || !lm || !streamRef.current) return;

      if (video.readyState >= 2 && video.currentTime > 0) {
        const vw = video.videoWidth || 640;
        const vh = video.videoHeight || 480;
        if (canvas.width !== vw || canvas.height !== vh) {
          canvas.width = vw;
          canvas.height = vh;
        }
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, vw, vh);

        const dt = now - (lastFrameRef.current || now);
        lastFrameRef.current = now;
        if (dt > 0) {
          const curFps = Math.min(120, 1000 / dt);
          fpsSamplesRef.current.push(curFps);
          if (fpsSamplesRef.current.length > 24) fpsSamplesRef.current.shift();
          if (Math.random() < 0.14) {
            const avg = Math.round(fpsSamplesRef.current.reduce((a, b) => a + b, 0) / fpsSamplesRef.current.length);
            setFps(avg);
            setFpsSeries([...fpsSamplesRef.current]);
          }
        }

        const res = lm.detectForVideo(video, now);
        const landmarks = res.landmarks?.[0];
        const world = res.worldLandmarks?.[0];

        if (landmarks && world) {
          ctx.lineWidth = 2.4;
          ctx.strokeStyle = 'rgba(126, 196, 247, 0.85)';
          for (const [a, b] of BONES) {
            ctx.beginPath();
            ctx.moveTo(landmarks[a].x * vw, landmarks[a].y * vh);
            ctx.lineTo(landmarks[b].x * vw, landmarks[b].y * vh);
            ctx.stroke();
          }
          for (let i = 0; i < landmarks.length; i++) {
            const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
            ctx.beginPath();
            ctx.arc(landmarks[i].x * vw, landmarks[i].y * vh, isTip ? 5 : 3.2, 0, Math.PI * 2);
            ctx.fillStyle = isTip ? '#f2f7fc' : '#4c95cc';
            ctx.fill();
          }

          const out = classifyFrame(runtimeRef.current, world, landmarks, now, calibRef.current, SIGN_MAP);
          lastVecRef.current = out.vec;
          setFingerState(out.fstate);
          setCandidates(out.candidates);

          const voted = pushVote(runtimeRef.current, out.best ? out.best.id : null, now);
          if (voted.id && voted.ratio >= CFG.voteAgreement) {
            const pct = Math.round((out.best?.score ?? voted.ratio) * 100);
            setLiveWord(SIGN_MAP[voted.id]?.word || voted.id);
            setLiveConf(pct);
            if (holdIdRef.current !== voted.id) {
              holdIdRef.current = voted.id;
              holdStartRef.current = now;
            }
            const progress = Math.min(1, (now - holdStartRef.current) / CFG.holdMs);
            setStability(progress);
            if (progress >= 1) {
              commitSign(voted.id, pct, out.best?.source || 'cam');
            }
          } else {
            holdIdRef.current = null;
            holdStartRef.current = null;
            setStability(0);
          }
        } else {
          setStability(0);
          setCandidates([]);
        }
      }
      rafRef.current = window.requestAnimationFrame(loop);
    };
    rafRef.current = window.requestAnimationFrame(loop);
  }, [commitSign]);

  const startCamera = useCallback(async () => {
    setCamError('');
    setLoadingCam(true);
    pushToast('Menyiapkan kamera...', 'info');
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Peramban tidak mendukung akses kamera.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 540 } },
        audio: false
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      await loadLandmarker();
      runtimeRef.current = createHybridRuntime();
      setMode('live');
      runLoop();
      pushToast('Kamera nyala.', 'ok');
      studioRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) {
      stopCamera(false);
      const msg =
        err?.name === 'NotAllowedError'
          ? 'Izin kamera ditolak. Aktifkan izin kamera pada peramban.'
          : err?.message || 'Kamera gagal dijalankan.';
      setCamError(msg);
      pushToast(msg, 'err');
    } finally {
      setLoadingCam(false);
    }
  }, [loadLandmarker, runLoop, pushToast, stopCamera]);

  const toggleDemo = useCallback(() => {
    if (mode === 'demo') {
      setMode('idle');
      setLiveWord(null);
      setLiveConf(0);
      setCandidates([]);
      pushToast('Mode demo ditutup.', 'info');
      return;
    }
    stopCamera(false);
    setCamError('');
    setMode('demo');
    const sign = SIGN_MAP[demoId];
    if (sign) {
      setLiveWord(sign.word);
      setLiveConf(94);
      setCandidates([
        { id: sign.id, score: 0.94, source: 'demo' },
        { id: 'stop', score: 0.42, source: 'demo' },
        { id: 'satu', score: 0.28, source: 'demo' }
      ]);
    }
    pushToast('Mode demo aktif.', 'ok');
    studioRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [mode, demoId, stopCamera, pushToast]);

  useEffect(() => {
    if (mode !== 'demo') return;
    const sign = SIGN_MAP[demoId];
    if (!sign) return;
    setLiveWord(sign.word);
    setLiveConf(94);
    setCandidates([
      { id: sign.id, score: 0.94, source: 'demo' },
      { id: 'stop', score: 0.42, source: 'demo' },
      { id: 'satu', score: 0.28, source: 'demo' }
    ]);
    setFingerState({
      thumb: sign.t < 0.5,
      index: sign.f[0] < 0.5,
      middle: sign.f[1] < 0.5,
      ring: sign.f[2] < 0.5,
      pinky: sign.f[3] < 0.5
    });
  }, [mode, demoId]);

  const captureCalib = useCallback(() => {
    if (!lastVecRef.current) {
      pushToast('Arahkan tangan ke kamera sebelum merekam sampel.', 'err');
      return;
    }
    setCalib((prev) => {
      const list = prev[calibTarget] ? [...prev[calibTarget]] : [];
      list.push(lastVecRef.current);
      return { ...prev, [calibTarget]: list.slice(-8) };
    });
    pushToast(`Sampel tersimpan: ${SIGN_MAP[calibTarget]?.word || calibTarget}.`, 'ok');
  }, [calibTarget, pushToast]);

  const toggleTheme = useCallback(() => {
    setLightTheme((prev) => {
      const next = !prev;
      pushToast(next ? 'Mode terang aktif.' : 'Mode gelap aktif.', 'info');
      return next;
    });
  }, [pushToast]);

  const toggleLights = useCallback(() => {
    setLightsOn((prev) => {
      const next = !prev;
      pushToast(next ? 'Efek cahaya aktif.' : 'Efek cahaya dijeda.', 'info');
      return next;
    });
  }, [pushToast]);

  const toggleMirror = useCallback(() => {
    setMirror((prev) => {
      const next = !prev;
      pushToast(next ? 'Cermin aktif.' : 'Cermin nonaktif.', 'info');
      return next;
    });
  }, [pushToast]);

  useEffect(() => {
    const onKey = (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (mode === 'live') stopCamera(true);
        else startCamera();
      } else if (e.key === 'f' || e.key === 'F') {
        toggleMirror();
      } else if (e.key === 'c' || e.key === 'C') {
        if (mode === 'live') captureCalib();
      } else if (e.key === 'Escape') {
        setMenuOpen(false);
        if (mode === 'demo') {
          setMode('idle');
          pushToast('Mode demo ditutup.', 'info');
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, startCamera, stopCamera, toggleMirror, captureCalib, pushToast]);

  useEffect(() => () => stopCamera(false), [stopCamera]);

  const filteredSigns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return SIGNS.filter((s) => {
      if (filterMode === 'static' && s.motion) return false;
      if (filterMode === 'motion' && !s.motion) return false;
      if (!q) return true;
      return (
        s.word.toLowerCase().includes(q) ||
        s.art.toLowerCase().includes(q) ||
        s.how.toLowerCase().includes(q)
      );
    });
  }, [searchQuery, filterMode]);

  const speakSentence = () => {
    if (!sentence.length) return;
    if (!('speechSynthesis' in window)) {
      pushToast('Suara tidak tersedia di peramban ini.', 'err');
      return;
    }
    const utter = new SpeechSynthesisUtterance(sentence.join(' '));
    utter.lang = 'id-ID';
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utter);
    pushToast('Suara nyala: membaca kalimat.', 'ok');
  };

  const copySentence = async () => {
    if (!sentence.length) return;
    try {
      await navigator.clipboard.writeText(sentence.join(' '));
      pushToast('Kalimat disalin.', 'ok');
    } catch {
      pushToast('Gagal menyalin kalimat.', 'err');
    }
  };

  const ringCirc = 2 * Math.PI * 19;
  const ringOffset = ringCirc * (1 - Math.max(0, Math.min(100, liveConf)) / 100);
  const demoSign = SIGN_MAP[demoId];
  const practiceSign = SIGN_MAP[practiceId];

  return (
    <div ref={rootRef}>
      <div className="atmo-bg" aria-hidden="true">
        <div className="beam beam-1" />
        <div className="beam beam-2" />
        <div className="beam beam-3" />
      </div>
      <div className="cursor-light" aria-hidden="true" />

      <header className="site-header">
        <div className="site-header-inner">
          <a href="#top" className="brand">SignTalk AI</a>

          <div className="settings-wrap" ref={settingsRef}>
            <button
              type="button"
              className="settings-trigger"
              aria-expanded={menuOpen}
              aria-controls="display-popover"
              onClick={() => setMenuOpen((v) => !v)}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <line x1="4" y1="6" x2="20" y2="6" />
                <circle cx="9" cy="6" r="2" fill="var(--bg-obsidian)" />
                <line x1="4" y1="12" x2="20" y2="12" />
                <circle cx="15" cy="12" r="2" fill="var(--bg-obsidian)" />
                <line x1="4" y1="18" x2="20" y2="18" />
                <circle cx="11" cy="18" r="2" fill="var(--bg-obsidian)" />
              </svg>
              <span>Tampilan</span>
            </button>

            {menuOpen && (
              <div id="display-popover" className="settings-popover" role="dialog" aria-label="Pengaturan tampilan">
                <div className="popover-head">
                  <span>Pengaturan Tampilan</span>
                  <span className="mono" style={{ color: 'var(--ink-muted)', fontSize: '.74rem' }}>
                    {Math.round(lightIntensity * 100)}%
                  </span>
                </div>
                <button
                  type="button"
                  className={`popover-toggle ${lightTheme ? 'is-on' : ''}`}
                  onClick={toggleTheme}
                  aria-pressed={lightTheme}
                >
                  <span>Mode Terang</span>
                  <span>{lightTheme ? 'Aktif' : 'Nonaktif'}</span>
                </button>
                <button
                  type="button"
                  className={`popover-toggle ${lightsOn ? 'is-on' : ''}`}
                  onClick={toggleLights}
                  aria-pressed={lightsOn}
                >
                  <span>Efek Cahaya</span>
                  <span>{lightsOn ? 'Aktif' : 'Nonaktif'}</span>
                </button>
                <label className="popover-row" htmlFor="light-intensity">
                  <span>Intensitas Cahaya</span>
                  <input
                    id="light-intensity"
                    type="range"
                    min="0.2"
                    max="1"
                    step="0.05"
                    value={lightIntensity}
                    onChange={(e) => setLightIntensity(Number(e.target.value))}
                  />
                </label>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="shell">
        <main id="top">
          <section className="hero">
            <div>
              <h1 className="hero-title">
                <span className="kinetic-mask">
                  <span className="kinetic-line-inner">Terjemahkan bahasa</span>
                </span>
                <span className="kinetic-mask">
                  <span className="kinetic-line-inner">isyarat dengan presisi</span>
                </span>
                <span className="kinetic-mask">
                  <span className="kinetic-line-inner">visual secara langsung.</span>
                </span>
              </h1>

              <div className="hero-actions hero-copy-reveal">
                <button
                  type="button"
                  className="pill-cta"
                  onClick={mode === 'live' ? () => stopCamera(true) : startCamera}
                  disabled={loadingCam}
                >
                  <span>{loadingCam ? 'Menyiapkan Kamera...' : mode === 'live' ? 'Hentikan Kamera' : 'Mulai Kamera'}</span>
                  <span className="cta-orb" aria-hidden="true">&gt;</span>
                </button>

                <button
                  type="button"
                  className="pill-btn"
                  onClick={toggleDemo}
                >
                  <span className="pill-dot" aria-hidden="true" />
                  <span>{mode === 'demo' ? 'Tutup Mode Demo' : 'Coba Mode Demo'}</span>
                </button>
              </div>

              <div className="hero-notes hero-copy-reveal">
                <span><span className="kbd-hint mono">Space</span> kamera</span>
                <span><span className="kbd-hint mono">F</span> cermin</span>
                <span><span className="kbd-hint mono">C</span> kalibrasi</span>
                <span><span className="kbd-hint mono">Esc</span> tutup</span>
              </div>
            </div>

            <div
              className="stage-3d reticle"
              onMouseEnter={() => setStageHovered(true)}
              onMouseLeave={() => setStageHovered(false)}
            >
              <HeroScene3D mode={mode} lightsOn={lightsOn} hovered={stageHovered} />
              <div className="stage-3d-hint">Klik untuk putar</div>
            </div>
          </section>

          <section ref={studioRef} id="studio" className="studio" aria-label="Ruang deteksi dan kamus">
            <div className="panel reticle">
              <div className="camera-frame">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  style={{ transform: mirror ? 'scaleX(-1)' : 'none' }}
                  width="960"
                  height="540"
                />
                <canvas
                  ref={canvasRef}
                  style={{ transform: mirror ? 'scaleX(-1)' : 'none' }}
                />

                {loadingCam && (
                  <div className="cam-loader" role="status" aria-live="polite">
                    <strong>Menyiapkan kamera...</strong>
                  </div>
                )}

                {camError && (
                  <div className="cam-loader is-error" role="alert">
                    <strong>Kamera tidak bisa dimulai</strong>
                    <span>{camError}</span>
                    <button type="button" className="ctrl-btn" onClick={toggleDemo}>
                      Gunakan Mode Demo
                    </button>
                  </div>
                )}

                {!loadingCam && !camError && mode === 'idle' && (
                  <div className="cam-loader">
                    <strong>Kamera nonaktif</strong>
                    <span>Tekan Mulai Kamera atau pilih Mode Demo.</span>
                  </div>
                )}

                {(liveWord || mode === 'demo') && (
                  <div className="gest-overlay-chip">
                    <div className="ring-wrap">
                      <svg viewBox="0 0 46 46" width="46" height="46" aria-hidden="true">
                        <circle className="ring-bg" cx="23" cy="23" r="19" />
                        <circle
                          className="ring-fg"
                          cx="23"
                          cy="23"
                          r="19"
                          strokeDasharray={ringCirc}
                          strokeDashoffset={ringOffset}
                        />
                      </svg>
                      <span className="ring-num mono">{liveConf}%</span>
                    </div>
                    <div className="gest-word">{liveWord || 'Menunggu'}</div>
                  </div>
                )}
              </div>

              <div className="stability-track" aria-label="Stabilitas deteksi">
                <div className="stability-fill" style={{ width: `${Math.round(stability * 100)}%` }} />
              </div>

              {mode === 'demo' && (
                <div className="demo-bar">
                  <div className="demo-bar-head">
                    <span className="panel-label">Pilih isyarat simulasi</span>
                    <button
                      type="button"
                      className="ctrl-btn"
                      onClick={() => {
                        commitSign(demoId, 94, 'demo');
                        pushToast(`Ditambahkan: ${SIGN_MAP[demoId]?.word}`, 'ok');
                      }}
                    >
                      Masukkan ke kalimat
                    </button>
                  </div>
                  <div className="inline-row">
                    <div className="demo-svg-box">
                      <HandDiagramSVG sign={demoSign} maxSize={88} />
                    </div>
                    <div className="demo-chips">
                      {DEMO_IDS.map((id) => (
                        <button
                          key={id}
                          type="button"
                          className={`filter-pill ${demoId === id ? 'is-active' : ''}`}
                          onClick={() => setDemoId(id)}
                        >
                          {SIGN_MAP[id]?.word}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              <div className="studio-controls">
                <button
                  type="button"
                  className="ctrl-btn primary-sm"
                  onClick={mode === 'live' ? () => stopCamera(true) : startCamera}
                  disabled={loadingCam}
                >
                  {mode === 'live' ? 'Hentikan Kamera' : 'Mulai Kamera'}
                </button>
                <button type="button" className="ctrl-btn" onClick={toggleMirror}>
                  Cermin: {mirror ? 'Aktif' : 'Nonaktif'}
                </button>
                <button type="button" className="ctrl-btn" onClick={toggleDemo}>
                  {mode === 'demo' ? 'Tutup Demo' : 'Mode Demo'}
                </button>
              </div>

              <div className="telemetry-row">
                <div className="metric-tile">
                  <span className="panel-label">Kecepatan</span>
                  <div className="metric-val mono">{mode === 'live' ? `${fps} FPS` : 'Siap'}</div>
                  <Sparkline values={fpsSeries} />
                </div>
                <div className="metric-tile">
                  <span className="panel-label">Kalibrasi</span>
                  <div className="metric-val mono">{Object.keys(calib).length} label</div>
                  <span className="metric-sub">Tersimpan di peramban</span>
                </div>
              </div>

              <div className="finger-strip" aria-label="Status bukaan lima jari">
                {FINGER_NAMES.map((f) => {
                  const on = !!fingerState[f.key];
                  return (
                    <div key={f.key} className={`finger-item ${on ? 'is-on' : ''}`}>
                      <span className="fdot" aria-hidden="true" />
                      <span>{f.label}</span>
                    </div>
                  );
                })}
              </div>

              {candidates.length > 0 && (
                <div className="candidates">
                  <span className="panel-label">Kandidat teratas</span>
                  {candidates.map((c) => {
                    const pct = Math.round(c.score * 100);
                    return (
                      <div key={c.id} className="cand-row">
                        <span className="cand-name">{SIGN_MAP[c.id]?.word || c.id}</span>
                        <div className="cand-bar">
                          <div style={{ width: `${pct}%` }} />
                        </div>
                        <span className="cand-pct mono">{pct}%</span>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="sentence-panel">
                <div className="now-head">
                  <span className="panel-label">Rangkaian kalimat</span>
                  <div className="sentence-actions">
                    <button type="button" className="ctrl-btn" onClick={speakSentence} disabled={!sentence.length}>
                      Baca
                    </button>
                    <button type="button" className="ctrl-btn" onClick={copySentence} disabled={!sentence.length}>
                      Salin
                    </button>
                    <button
                      type="button"
                      className="ctrl-btn"
                      onClick={() => {
                        setSentence([]);
                        pushToast('Kalimat dibersihkan.', 'info');
                      }}
                      disabled={!sentence.length}
                    >
                      Bersihkan
                    </button>
                  </div>
                </div>
                <div className={`sentence-output ${sentence.length ? '' : 'is-empty'}`}>
                  {sentence.length ? sentence.join(' ') : 'Kata yang ditahan stabil akan muncul di sini.'}
                </div>
              </div>
            </div>

            <div className="panel side-stack">
              <div className="tab-bar" role="tablist" aria-label="Menu latihan dan kamus">
                {TABS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === t.id}
                    className={`tab-btn ${activeTab === t.id ? 'is-active' : ''}`}
                    onClick={() => setActiveTab(t.id)}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div key={activeTab} className="tab-pane">
                {activeTab === 'kamus' && (
                  <div className="stack-sm">
                    <label htmlFor="kamus-search" className="sr-only">Cari kata isyarat</label>
                    <input
                      id="kamus-search"
                      type="search"
                      className="field-input"
                      placeholder="Cari kata, arti, atau cara gerak..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                    <div className="filter-pills">
                      {FILTERS.map((fl) => (
                        <button
                          key={fl.id}
                          type="button"
                          className={`filter-pill ${filterMode === fl.id ? 'is-active' : ''}`}
                          onClick={() => setFilterMode(fl.id)}
                        >
                          {fl.label}
                        </button>
                      ))}
                    </div>
                    <div className="kamus-list">
                      {filteredSigns.length === 0 ? (
                        <div className="empty-state">Tidak ada isyarat yang cocok dengan kata kunci tersebut.</div>
                      ) : (
                        filteredSigns.map((s) => (
                          <article key={s.id} className="sign-card">
                            <div className="sign-thumb">
                              <HandDiagramSVG sign={s} maxSize={62} />
                            </div>
                            <div>
                              <div className="sign-title">{s.word}</div>
                              <div className="sign-meta">{s.art}</div>
                              <p className="sign-how">{s.how}</p>
                            </div>
                          </article>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {activeTab === 'latihan' && (
                  <div className="stack-sm">
                    <label htmlFor="practice-select" className="panel-label">Pilih target latihan</label>
                    <select
                      id="practice-select"
                      className="field-select"
                      value={practiceId}
                      onChange={(e) => setPracticeId(e.target.value)}
                    >
                      {SIGNS.map((s) => (
                        <option key={s.id} value={s.id}>{s.word} ({s.art})</option>
                      ))}
                    </select>
                    <div className="sign-card">
                      <div className="sign-thumb">
                        <HandDiagramSVG sign={practiceSign} maxSize={62} />
                      </div>
                      <div>
                        <div className="now-word">{practiceSign?.word}</div>
                        <div className="now-art">{practiceSign?.art}</div>
                        <p className="sign-how">{practiceSign?.how}</p>
                      </div>
                    </div>
                    <div className="metric-tile">
                      <span className="panel-label">Jumlah kecocokan sesi ini</span>
                      <div className="metric-val mono">{practiceSuccess}x</div>
                      <span className="metric-sub">Tahan isyarat sampai indikator penuh untuk mencatat kecocokan.</span>
                    </div>
                  </div>
                )}

                {activeTab === 'kalimat' && (
                  <div className="stack-sm">
                    <div className="filter-pills">
                      {PRESETS.map((p, idx) => (
                        <button
                          key={p.name}
                          type="button"
                          className={`filter-pill ${presetIdx === idx ? 'is-active' : ''}`}
                          onClick={() => {
                            setPresetIdx(idx);
                            setSentenceSteps(p.steps);
                            setStepIndex(0);
                          }}
                        >
                          Preset {idx + 1}
                        </button>
                      ))}
                    </div>
                    <label htmlFor="custom-sentence" className="panel-label">Ubah kalimat sendiri</label>
                    <div className="inline-row">
                      <input
                        id="custom-sentence"
                        type="text"
                        className="field-input"
                        placeholder="Contoh: halo ya oke"
                        value={customSentence}
                        onChange={(e) => setCustomSentence(e.target.value)}
                      />
                      <button
                        type="button"
                        className="ctrl-btn primary-sm"
                        onClick={() => {
                          const built = tokenizeSentence(customSentence);
                          if (!built.length) return;
                          setSentenceSteps(built);
                          setStepIndex(0);
                          setPresetIdx(-1);
                        }}
                      >
                        Susun
                      </button>
                    </div>
                    <div className="step-dots" aria-label="Progres langkah kalimat">
                      {sentenceSteps.map((_, idx) => (
                        <span
                          key={idx}
                          className={`sdot ${idx < stepIndex ? 'done' : idx === stepIndex ? 'cur' : ''}`}
                        />
                      ))}
                    </div>
                    <div className="step-list">
                      {sentenceSteps.map((st, idx) => (
                        <div key={idx} className={`sign-card is-step ${idx === stepIndex ? 'is-locked' : ''}`}>
                          <div>
                            <div className="sign-title">
                              {idx + 1}. {st.id ? SIGN_MAP[st.id]?.word : 'Catatan'}
                            </div>
                            <p className="sign-how">{st.id ? SIGN_MAP[st.id]?.how : st.note}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {activeTab === 'kalibrasi' && (
                  <div className="stack-sm">
                    <label htmlFor="calib-select" className="panel-label">Label yang ingin dikalibrasi</label>
                    <select
                      id="calib-select"
                      className="field-select"
                      value={calibTarget}
                      onChange={(e) => setCalibTarget(e.target.value)}
                    >
                      {SIGNS.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.word} ({calib[s.id]?.length || 0} sampel)
                        </option>
                      ))}
                    </select>
                    <div className="inline-row">
                      <button type="button" className="ctrl-btn primary-sm" onClick={captureCalib}>
                        Rekam Sampel
                      </button>
                      <button
                        type="button"
                        className="ctrl-btn"
                        onClick={() => {
                          setCalib((prev) => {
                            const next = { ...prev };
                            delete next[calibTarget];
                            return next;
                          });
                          pushToast('Sampel label dihapus.', 'info');
                        }}
                      >
                        Hapus Label
                      </button>
                      <button
                        type="button"
                        className="ctrl-btn"
                        onClick={() => {
                          setCalib({});
                          pushToast('Seluruh kalibrasi direset.', 'info');
                        }}
                      >
                        Reset Semua
                      </button>
                    </div>
                    <p className="sign-how">
                      Arahkan tangan sesuai isyarat lalu tekan Rekam Sampel atau tombol C untuk menyimpan contoh pribadi.
                    </p>
                    <div className="history-list">
                      {Object.keys(calib).length === 0 ? (
                        <div className="empty-state">Belum ada sampel kalibrasi tersimpan.</div>
                      ) : (
                        Object.entries(calib).map(([id, vecs]) => (
                          <div key={id} className="history-item">
                            <span>{SIGN_MAP[id]?.word || id}</span>
                            <span className="time mono">{vecs.length} sampel</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {activeTab === 'riwayat' && (
                  <div className="stack-sm">
                    <div className="now-head">
                      <span className="panel-label">Riwayat deteksi</span>
                      <button
                        type="button"
                        className="ctrl-btn"
                        onClick={() => {
                          setHistory([]);
                          pushToast('Riwayat dihapus.', 'info');
                        }}
                        disabled={!history.length}
                      >
                        Hapus Riwayat
                      </button>
                    </div>
                    <div className="history-list">
                      {history.length === 0 ? (
                        <div className="empty-state">Belum ada kata yang tercatat pada sesi ini.</div>
                      ) : (
                        history.map((item, idx) => (
                          <div key={`${item.id}-${idx}`} className="history-item">
                            <span>
                              <strong>{item.word}</strong> ({item.score}%)
                            </span>
                            <span className="time mono">{item.time}</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>
        </main>

        <footer className="site-footer">
          <span>SignTalk AI v2: alat bantu belajar isyarat dasar untuk latihan pribadi.</span>
          <span className="mono">Three.js 0.187.0 · R3F 9.8.2 · GSAP 3.15.1</span>
        </footer>
      </div>

      <div className="toast-stack" role="status" aria-live="polite">
        {toasts.map((item) => (
          <div key={item.id} className={`toast-item ${item.tone}`}>
            <span className="toast-dot" aria-hidden="true" />
            <span>{item.msg}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
