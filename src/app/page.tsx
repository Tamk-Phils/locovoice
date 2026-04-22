'use client';
/*
 * Edwin - Neural Intelligence Layer
 * A high-performance, premium local AI experience.
 */

import React, { useState, useRef, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Send, Loader2, Sparkles, User, Bot, Command, Mic, MicOff, Volume2, VolumeX, 
  Cpu, Zap, Shield, ChevronRight
} from 'lucide-react';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

const SUGGESTIONS = [
  'Explain the concept of quantum entanglement',
  'Draft a pitch deck for a decentralized energy startup',
  'Code a clean-up function for React WebSockets',
  'Analyze the impact of AI on creative industries'
];

export default function ChatPage() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isVoiceEnabled, setIsVoiceEnabled] = useState(false);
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

  // ──────────────────────────────────────────────
  // Submit Logic
  // ──────────────────────────────────────────────
  const performSubmit = async (userText: string) => {
    const userMsg: Message = { role: 'user', content: userText };
    setMessages((prev) => [...prev, userMsg]);
    setIsLoading(true);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: [...messages, userMsg], model: 'gemma:2b' }),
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

              // Process sentences for TTS
              if (isVoiceEnabled) {
                const remainingText = aiContent.slice(lastProcessedSentenceIndexRef.current);
                const sentenceEndRegex = /[^.!?]+[.!?]+|[^.!?]{60,}(?=\s)/g;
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
            if (d.done) break;
          } catch { /* skip */ }
        }
      }

      if (isVoiceEnabled) {
        const finalFragment = aiContent.slice(lastProcessedSentenceIndexRef.current).trim();
        if (finalFragment.length > 0) {
          handleTTS(finalFragment);
        }
      }
    } catch {
      const msg = 'Connectivity interrupted. Neural engine offline.';
      setMessages((prev) => [...prev, { role: 'assistant', content: msg }]);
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

    audio.onended = () => {
      URL.revokeObjectURL(url);
      playNextInQueue();
    };

    audio.play().catch(err => {
      console.error('Playback error:', err);
      playNextInQueue();
    });
  };

  const handleTTS = async (text: string) => {
    setIsTtsLoading(true);
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      if (!res.ok) throw new Error();
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      
      audioQueueRef.current.push(url);
      if (!isAudioPlayingRef.current) {
        playNextInQueue();
      }
    } catch (err) {
      console.error('TTS error:', err);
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

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/wav' });
        await handleSTT(audioBlob);
        stream.getTracks().forEach(track => track.stop());
      };

      recorder.start();
      setIsRecording(true);
    } catch (err) {
      console.error('Microphone access denied:', err);
    }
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

      const res = await fetch('/api/stt', {
        method: 'POST',
        body: formData,
      });

      if (!res.ok) throw new Error();
      const { text } = await res.json();
      if (text) {
        performSubmit(text);
      }
    } catch (err) {
      console.error('STT failure:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!input.trim() || isLoading) return;
    const text = input;
    setInput('');
    performSubmit(text);
  };

  return (
    <div className="edwin-root">
      <div className="light-orb" />
      <div className="light-orb orb-2" />

      {/* ── HEADER ── */}
      <header className="edwin-header">
        <div className="edwin-logo">
          <div className="edwin-logo-icon">
            <Cpu size={22} color="white" />
          </div>
          <div>
            <div className="edwin-logo-text">Edwin</div>
            <div className="edwin-logo-sub">Neural Intelligence Layer</div>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="hidden md:flex items-center gap-6 mr-4">
            <div className="flex items-center gap-2 text-[10px] font-bold text-zinc-500 uppercase tracking-widest">
              <Shield size={12} className="text-emerald-500" /> Secure
            </div>
            <div className="flex items-center gap-2 text-[10px] font-bold text-zinc-500 uppercase tracking-widest">
              <Zap size={12} className="text-violet-500" /> Low Latency
            </div>
          </div>

          <button 
            onClick={() => setIsVoiceEnabled(!isVoiceEnabled)}
            className={`px-4 py-2 rounded-2xl border flex items-center gap-3 transition-all duration-500 ${
              isVoiceEnabled 
                ? 'bg-violet-500/10 border-violet-500/40 text-violet-400 shadow-[0_0_15px_rgba(139,92,246,0.2)]' 
                : 'bg-zinc-900/50 border-zinc-800 text-zinc-500 hover:text-zinc-300'
            }`}
          >
            {isVoiceEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
            <span className="text-[10px] font-extrabold uppercase tracking-widest">
              Voice {isVoiceEnabled ? 'Active' : 'Muted'}
            </span>
          </button>
        </div>
      </header>

      {/* ── MESSAGES ── */}
      <div className="edwin-messages">
        {messages.length === 0 && (
          <div className="empty-state">
            <div className="neural-core">
              <div className="core-ring" />
              <div className="core-ring" />
              <div className="core-center" />
            </div>
            <h1 className="empty-title">Initiate Protocol</h1>
            <p className="empty-sub">
              Edwin is ready. Fully local, exceptionally private, and optimized for high-velocity intelligence.
            </p>
            <div className="suggestion-grid">
              {SUGGESTIONS.map((s) => (
                <button key={s} className="suggestion-card" onClick={() => performSubmit(s)}>
                  <div className="flex items-center justify-between">
                    <span>{s}</span>
                    <ChevronRight size={14} className="opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m, i) => (
          <div key={i} className={`msg-row ${m.role}`}>
            <div className={`msg-avatar ${m.role === 'user' ? 'user-av' : 'ai-av'}`}>
              {m.role === 'user' ? <User size={18} /> : <Sparkles size={18} />}
            </div>
            <div className="msg-bubble">
              {m.role === 'assistant' ? (
                <div className="prose">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown>
                </div>
              ) : (
                m.content
              )}
            </div>
          </div>
        ))}

        {isLoading && messages[messages.length - 1]?.role === 'user' && (
          <div className="msg-row assistant">
            <div className="msg-avatar ai-av">
              <Loader2 size={18} className="animate-spin" />
            </div>
            <div className="typing-indicator">
              <div className="dot" />
              <div className="dot" />
              <div className="dot" />
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* ── INPUT ── */}
      <div className="edwin-input-area">
        <form onSubmit={handleSubmit} className="input-container">
          <textarea
            ref={textareaRef}
            className="edwin-textarea"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            placeholder="Command Edwin..."
            rows={1}
          />

          {isRecording && (
            <div className="visualizer">
              <div className="v-bar" />
              <div className="v-bar" />
              <div className="v-bar" />
              <div className="v-bar" />
            </div>
          )}

          <button
            type="button"
            className={`action-btn mic-btn ${isRecording ? 'recording' : ''}`}
            onClick={isRecording ? stopRecording : startRecording}
            disabled={isLoading}
            title={isRecording ? 'Stop Recording' : 'Voice Command'}
          >
            {isRecording ? <MicOff size={20} /> : <Mic size={20} />}
          </button>

          <button
            type="submit"
            className="action-btn send-btn"
            disabled={isLoading || (!input.trim() && !isRecording)}
          >
            {isLoading
              ? <Loader2 size={20} className="animate-spin" />
              : <Send size={20} />}
          </button>
        </form>

        <p className="edwin-footer">Local Edge Node · Obsidian Core v3.0</p>
      </div>
    </div>
  );
}
