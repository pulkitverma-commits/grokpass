'use client';

import { FormEvent, useState } from 'react';

type Message = { role: 'assistant' | 'user'; text: string };

const STARTER_QUESTIONS = [
  'How does OnePeek protect a password?',
  'How do I start a Secret Chat?',
  'Can I use OnePeek with my team?',
];

export default function OnePeekAgent() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    { role: 'assistant', text: 'Hi — I’m the OnePeek agent. Ask about secure sharing, Secret Chat, teams, or the Android app.' },
  ]);

  async function ask(question: string) {
    const value = question.trim();
    if (!value || busy) return;
    setInput('');
    setMessages(current => [...current, { role: 'user', text: value }]);
    setBusy(true);
    try {
      const response = await fetch('/api/agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: value }),
      });
      const data = await response.json() as { answer?: string };
      setMessages(current => [...current, { role: 'assistant', text: data.answer || 'I couldn’t answer that just now. Try the OnePeek guides or contact secret@onepeek.io.' }]);
    } catch {
      setMessages(current => [...current, { role: 'assistant', text: 'I’m offline for a moment. You can still use the secure link form, Secret Chat, and the developer docs.' }]);
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void ask(input);
  }

  return (
    <aside className={`onepeek-agent${open ? ' is-open' : ''}`} aria-label="OnePeek AI agent">
      {open && (
        <div className="onepeek-agent-panel">
          <div className="onepeek-agent-head">
            <div><strong>OnePeek agent</strong><span>Product help · privacy first</span></div>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close OnePeek agent">×</button>
          </div>
          <div className="onepeek-agent-messages" aria-live="polite">
            {messages.map((message, index) => <p key={`${message.role}-${index}`} className={`onepeek-agent-message ${message.role}`}>{message.text}</p>)}
            {busy && <p className="onepeek-agent-message assistant is-thinking">Thinking…</p>}
          </div>
          <div className="onepeek-agent-starters">
            {STARTER_QUESTIONS.map(question => <button type="button" key={question} onClick={() => void ask(question)}>{question}</button>)}
          </div>
          <form className="onepeek-agent-form" onSubmit={submit}>
            <input value={input} onChange={event => setInput(event.target.value)} placeholder="Ask OnePeek…" maxLength={1200} aria-label="Ask the OnePeek agent" />
            <button type="submit" disabled={!input.trim() || busy} aria-label="Send question">Send</button>
          </form>
          <small className="onepeek-agent-note">Never paste a real password or secret into the agent.</small>
        </div>
      )}
      <button
        type="button"
        className="onepeek-agent-launcher"
        onClick={() => setOpen(value => !value)}
        aria-expanded={open}
        aria-label={open ? 'Close OnePeek agent' : 'Open OnePeek agent'}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="onepeek-agent-icon" src="/onepeek-favicon.svg" alt="" width={34} height={34} />
      </button>
    </aside>
  );
}
