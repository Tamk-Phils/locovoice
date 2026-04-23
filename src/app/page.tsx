'use client';
/**
 * LOCO - Neural Intelligence Layer
 * Redesigned for maximum performance and premium aesthetics.
 */

import React, { useState, useRef, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Send, Loader2, Sparkles, User, Bot, Command, Mic, MicOff, Volume2, VolumeX, 
  Cpu, Zap, Shield, ChevronRight, Settings, Sliders, ZapOff, Activity, Headphones, 
  BrainCircuit, Globe, Lock
} from 'lucide-react';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

const SUGGESTIONS = [
  'Architect a microservices layout for a fintech app',
  'Write a philosophical essay on the nature of reality',
  'Optimize this Python script for memory efficiency',
  'Translate "Innovation is key" into 5 different languages'
];

const PERSONALITIES = [
  { id: 'creative', label: 'Creative', icon: Sparkles },
  { id: 'precise', label: 'Precise', icon: BrainCircuit },
  { id: 'witty', label: 'Witty', icon: Activity },
];

export default function LocoPage() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isVoiceEnabled, setIsVoiceEnabled] = useState(true);
  const [voiceMode, setVoiceMode] = useState<'male' | 'female'>('female');
  const [personality, setPersonality] = useState('precise');
  const [voiceSpeed, setVoiceSpeed] = useState(1.0);
  const [isTtsLoading, setIsTtsLoading] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioQueueRef = useRef<string[]>([]);
  const isAudioPlayingRef = useRef(false);
  const lastProcessedSentenceIndexRef = useRef(0);

  const scrollToBottom = () =>
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });

  useEffect(() => { scrollToBottom(); }, [messages]);

  // Auto-resize textarea
  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = Math.min(ta.scrollHeight, 200) + 'px';
  }, [input]);

  const performSubmit = async (userText: string) => {
    const userMsg: Message = { role: 'user', content: userText };
    setMessages((prev) => [...prev, userMsg]);
    setIsLoading(true);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          messages: [...messages, userMsg], 
          model: 'gemma:2b',
          personality 
        }),
      });

      if (!res.ok) throw new Error();
      if (!res.body) return;

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let aiContent = '';

      lastProcessedSentenceIndexRef.current = 0;
      setMessages((prev) => [...prev, { role: 'assistant', content: '' }]);

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const lines = decoder.decode(value, { stream: true }).split('\n');
        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const d = JSON.parse(line);
            if (d.message?.content) {
              aiContent += d.message.content;
              setMessages((prev) => {
                const n = [...prev];
                n[n.length - 1].content = aiContent;
                return n;
              });

              if (isVoiceEnabled) {
                const remainingText = aiContent.slice(lastProcessedSentenceIndexRef.current);
                const sentenceEndRegex = /[^.!?]+[.!?]+|[^.!?]{40,}(?=\s)/g;
                const sentences = remainingText.match(sentenceEndRegex);
                
                if (sentences) {
                  for (const sentence of sentences) {
                    const trimmed = sentence.trim();
                    if (trimmed.length > 3) {
                      handleTTS(trimmed);
                      lastProcessedSentenceIndexRef.current += sentence.length;
                    }
                  }
                } else if (remainingText.split(' ').length > 15) {
                  handleTTS(remainingText.trim());
                  lastProcessedSentenceIndexRef.current += remainingText.length;
                }
              }
            }
          } catch { /* skip */ }
        }
      }

      if (isVoiceEnabled) {
        const finalFragment = aiContent.slice(lastProcessedSentenceIndexRef.current).trim();
        if (finalFragment.length > 0) handleTTS(finalFragment);
      }
    } catch {
      setMessages((prev) => [...prev, { role: 'assistant', content: 'Neural link severed. Please re-establish connection.' }]);
    } finally {
      setIsLoading(false);
    }
  };

  const playNextInQueue = () => {
    if (audioQueueRef.current.length === 0) {
      isAudioPlayingRef.current = false;
      return;
    }
    isAudioPlayingRef.current = true;
    const url = audioQueueRef.current.shift()!;
    const audio = new Audio(url);
    audioRef.current = audio;
    audio.onended = () => { URL.revokeObjectURL(url); playNextInQueue(); };
    audio.play().catch(() => playNextInQueue());
  };

  const handleTTS = async (text: string) => {
    setIsTtsLoading(true);
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, voice: voiceMode, speed: voiceSpeed }),
      });
      if (!res.ok) throw new Error();
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      audioQueueRef.current.push(url);
      if (!isAudioPlayingRef.current) playNextInQueue();
    } catch (err) {
      console.error(err);
    } finally {
      setIsTtsLoading(false);
    }
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];
      recorder.ondataavailable = (e) => { if (e.data.size > 0) audioChunksRef.current.push(e.data); };
      recorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/wav' });
        await handleSTT(audioBlob);
        stream.getTracks().forEach(t => t.stop());
      };
      recorder.start();
      setIsRecording(true);
    } catch (err) { console.error(err); }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const handleSTT = async (blob: Blob) => {
    setIsLoading(true);
    try {
      const formData = new FormData();
      formData.append('audio', blob, 'recording.wav');
      const res = await fetch('/api/stt', { method: 'POST', body: formData });
      if (!res.ok) throw new Error();
      const { text } = await res.json();
      if (text) performSubmit(text);
    } catch (err) { console.error(err); } finally { setIsLoading(false); }
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!input.trim() || isLoading) return;
    const text = input;
    setInput('');
    performSubmit(text);
  };

  return (
    <div className="loco-root">
      <div className="loco-orb" />
      <div className="loco-orb orb-alt" />

      {/* ── HEADER ── */}
      <header className="loco-header">
        <div className="loco-logo">
          <div className="loco-logo-icon">
            <Zap size={24} fill="currentColor" />
          </div>
          <div className="flex flex-col">
            <div className="loco-logo-text">LOCO</div>
            <span className="loco-badge">v2.0 PREMIERE</span>
          </div>
        </div>

        <div className="hidden lg:flex items-center gap-8 text-zinc-500">
          <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.2em]">
            <Lock size={12} className="text-amber-500" /> End-to-End Private
          </div>
          <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.2em]">
            <Globe size={12} className="text-cyan-500" /> Local Node
          </div>
        </div>

        <button 
          onClick={() => setIsVoiceEnabled(!isVoiceEnabled)}
          className={`flex items-center gap-3 px-5 py-2.5 rounded-2xl border transition-all duration-300 ${
            isVoiceEnabled 
              ? 'bg-amber-500/10 border-amber-500/40 text-amber-500 shadow-lg shadow-amber-500/10' 
              : 'bg-zinc-900/50 border-zinc-800 text-zinc-500'
          }`}
        >
          {isVoiceEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
          <span className="text-[11px] font-black uppercase tracking-widest">
            {isVoiceEnabled ? 'Voice Live' : 'Silent'}
          </span>
        </button>
      </header>

      <main className="loco-main">
        {/* ── SIDEBAR ── */}
        <aside className="loco-sidebar hidden md:flex">
          <div className="sidebar-card">
            <h3 className="card-title">Acoustic Engine</h3>
            <div className="voice-toggle">
              <button 
                onClick={() => setVoiceMode('female')}
                className={`toggle-btn ${voiceMode === 'female' ? 'active' : ''}`}
              >
                FEMALE
              </button>
              <button 
                onClick={() => setVoiceMode('male')}
                className={`toggle-btn ${voiceMode === 'male' ? 'active' : ''}`}
              >
                MALE
              </button>
            </div>
            
            <div className="mt-4">
              <div className="flex justify-between text-[10px] font-bold text-zinc-500 uppercase mb-2">
                <span>Speed</span>
                <span>{voiceSpeed.toFixed(1)}x</span>
              </div>
              <input 
                type="range" 
                min="0.5" 
                max="1.5" 
                step="0.1" 
                value={voiceSpeed}
                onChange={(e) => setVoiceSpeed(parseFloat(e.target.value))}
                className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-amber-500"
              />
            </div>
          </div>

          <div className="sidebar-card">
            <h3 className="card-title">Cognitive Mode</h3>
            <div className="chip-grid">
              {PERSONALITIES.map((p) => (
                <button 
                  key={p.id}
                  onClick={() => setPersonality(p.id)}
                  className={`chip ${personality === p.id ? 'active' : ''}`}
                >
                  <p.icon size={14} className="inline mr-2" />
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="sidebar-card mt-auto bg-amber-500/5 border-amber-500/10">
            <h3 className="card-title text-amber-500/50">System Health</h3>
            <div className="flex items-center justify-between text-xs font-bold text-amber-500/80">
              <span>LATENCY</span>
              <span>124ms</span>
            </div>
            <div className="w-full bg-amber-500/10 h-1 rounded-full overflow-hidden">
              <div className="bg-amber-500 h-full w-[85%]" />
            </div>
          </div>
        </aside>

        {/* ── CHAT ENGINE ── */}
        <section className="loco-chat-container">
          <div className="loco-messages">
            {messages.length === 0 ? (
              <div className="loco-hero">
                <h1 className="loco-hero-title">READY TO<br/>DOMINATE.</h1>
                <p className="loco-hero-sub">Loco is your local high-performance intelligence layer.</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {SUGGESTIONS.map((s) => (
                    <button key={s} className="chip py-4 text-left px-6" onClick={() => performSubmit(s)}>
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m, i) => (
                <div key={i} className={`msg-group ${m.role === 'user' ? 'user' : 'ai'}`}>
                  <div className="msg-icon">
                    {m.role === 'user' ? <User size={20} /> : <Bot size={20} />}
                  </div>
                  <div className="msg-content">
                    {m.role === 'assistant' ? (
                      <div className="prose max-w-none">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown>
                      </div>
                    ) : (
                      m.content
                    )}
                  </div>
                </div>
              ))
            )}
            {isLoading && messages[messages.length - 1]?.role === 'user' && (
              <div className="msg-group ai">
                <div className="msg-icon">
                  <Loader2 size={20} className="animate-spin" />
                </div>
                <div className="msg-content flex gap-1.5 items-center">
                  <span className="w-2 h-2 rounded-full bg-amber-500 animate-bounce" />
                  <span className="w-2 h-2 rounded-full bg-amber-500 animate-bounce [animation-delay:0.2s]" />
                  <span className="w-2 h-2 rounded-full bg-amber-500 animate-bounce [animation-delay:0.4s]" />
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* ── INPUT AREA ── */}
          <div className="loco-input-wrapper">
            <form onSubmit={handleSubmit} className="loco-input-box">
              <textarea
                ref={textareaRef}
                className="loco-textarea"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSubmit();
                  }
                }}
                placeholder="What's the play?"
                rows={1}
              />

              <button
                type="button"
                className={`loco-btn loco-btn-mic ${isRecording ? 'active' : ''}`}
                onClick={isRecording ? stopRecording : startRecording}
                disabled={isLoading}
              >
                {isRecording ? <MicOff size={20} /> : <Mic size={20} />}
              </button>

              <button
                type="submit"
                className="loco-btn loco-btn-send"
                disabled={isLoading || (!input.trim() && !isRecording)}
              >
                {isLoading ? <Loader2 size={20} className="animate-spin" /> : <Send size={20} />}
              </button>
            </form>
          </div>
        </section>
      </main>
    </div>
  );
}
