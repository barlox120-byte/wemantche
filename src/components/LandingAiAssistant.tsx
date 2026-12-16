import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Bot, RotateCcw, Send, Sparkles, X } from 'lucide-react';
import type { AiChatTurn } from '../lib/aiAssistant';

interface UiChatMessage extends AiChatTurn {
  id: string;
  isError?: boolean;
}

const QUICK_SUGGESTIONS = [
  'Quels sont vos tarifs sur mesure ?',
  'Comment commander un mémoire ou rapport ?',
  'Quels délais de livraison proposez-vous ?',
  'Comment payer avec FedaPay ?',
];

const KNOWN_ROUTE_LINKS: Array<{ path: string; label: string }> = [
  { path: '/commande-sur-mesure', label: 'Configurateur sur mesure' },
  { path: '/catalogue', label: 'Voir le catalogue' },
  { path: '/blog', label: 'Blog & Conseils' },
  { path: '/espace-client', label: 'Espace client' },
  { path: '/contact', label: 'Nous contacter' },
];

const WELCOME_MESSAGE: UiChatMessage = {
  id: 'welcome',
  role: 'assistant',
  content:
    'Bonjour ! Je suis l’assistant WEMANTCHE REDACTION.\nPosez-moi vos questions sur nos tarifs en FCFA, nos modèles du catalogue, les délais de livraison (6h à 15 jours), le configurateur sur mesure ou le paiement FedaPay.',
};

function extractMatchedLinks(text: string): Array<{ path: string; label: string }> {
  return KNOWN_ROUTE_LINKS.filter(item => text.includes(item.path));
}

export function LandingAiAssistant() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<UiChatMessage[]>([WELCOME_MESSAGE]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [activeModel, setActiveModel] = useState<string>('');
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, open, sending]);

  useEffect(() => {
    if (open) {
      const t = setTimeout(() => inputRef.current?.focus(), 120);
      return () => clearTimeout(t);
    }
  }, [open]);

  const sendQuestion = async (questionText: string) => {
    const clean = questionText.trim().slice(0, 800);
    if (!clean || sending) return;

    const userMsg: UiChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: clean,
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput('');
    setSending(true);

    try {
      const historyPayload: AiChatTurn[] = nextMessages
        .filter(m => m.id !== 'welcome' && !m.isError)
        .slice(-10)
        .map(m => ({ role: m.role, content: m.content }));

      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'fetch',
        },
        body: JSON.stringify({ messages: historyPayload }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (json?.code === 'GROQ_NOT_CONFIGURED') {
          setMessages(prev => [
            ...prev,
            {
              id: `e-${Date.now()}`,
              role: 'assistant',
              isError: true,
              content:
                'L’assistant conversationnel est en attente d’activation sur le serveur. En attendant, vous pouvez obtenir un devis instantané sur /commande-sur-mesure, explorer /catalogue ou nous écrire via /contact.',
            },
          ]);
          return;
        }
        throw new Error(json?.error || 'Impossible de contacter l’assistant.');
      }

      if (typeof json?.model === 'string' && json.model) {
        setActiveModel(json.model);
      }

      setMessages(prev => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: String(json?.reply || 'Je reste à votre disposition pour toute question sur WEMANTCHE REDACTION.'),
        },
      ]);
    } catch (err: any) {
      setMessages(prev => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          isError: true,
          content:
            err?.message ||
            'Service momentanément indisponible. Vous pouvez consulter /commande-sur-mesure ou nous écrire sur /contact.',
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendQuestion(input);
  };

  const handleReset = () => {
    setMessages([WELCOME_MESSAGE]);
    setInput('');
  };

  return (
    <div className="wm-ai-widget" aria-live="polite">
      {open && (
        <section
          className="wm-ai-panel"
          role="dialog"
          aria-label="Assistant WEMANTCHE REDACTION"
        >
          <header className="wm-ai-head">
            <div className="wm-ai-head-info">
              <span className="wm-ai-avatar" aria-hidden="true">
                <Bot size={19} />
              </span>
              <div>
                <div className="wm-ai-title">Assistant WEMANTCHE</div>
                <div className="wm-ai-sub">
                  Tarifs, catalogue &amp; commandes sur mesure
                  {activeModel ? ` · ${activeModel.split('/').pop()}` : ''}
                </div>
              </div>
            </div>
            <div className="wm-ai-head-actions">
              <button
                type="button"
                className="wm-ai-icon-btn"
                onClick={handleReset}
                title="Nouvelle conversation"
                aria-label="Nouvelle conversation"
              >
                <RotateCcw size={15} />
              </button>
              <button
                type="button"
                className="wm-ai-icon-btn"
                onClick={() => setOpen(false)}
                title="Fermer l’assistant"
                aria-label="Fermer l’assistant"
              >
                <X size={17} />
              </button>
            </div>
          </header>

          <div className="wm-ai-messages">
            {messages.map(msg => {
              const matchedLinks = msg.role === 'assistant' ? extractMatchedLinks(msg.content) : [];
              return (
                <div
                  key={msg.id}
                  className={`wm-ai-msg ${msg.role === 'user' ? 'is-user' : 'is-assistant'} ${msg.isError ? 'is-error' : ''}`}
                >
                  <div className="wm-ai-bubble">
                    <div className="wm-ai-text">{msg.content}</div>
                    {matchedLinks.length > 0 && (
                      <div className="wm-ai-links">
                        {matchedLinks.map(link => (
                          <Link key={link.path} to={link.path} className="wm-ai-link-btn">
                            <span>{link.label}</span>
                            <ArrowUpRight size={13} aria-hidden="true" />
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {messages.length === 1 && !sending && (
              <div className="wm-ai-suggestions">
                {QUICK_SUGGESTIONS.map(q => (
                  <button
                    key={q}
                    type="button"
                    className="wm-ai-suggestion-btn"
                    onClick={() => void sendQuestion(q)}
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            {sending && (
              <div className="wm-ai-msg is-assistant">
                <div className="wm-ai-bubble wm-ai-typing" aria-label="Rédaction en cours">
                  <span />
                  <span />
                  <span />
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <form className="wm-ai-form" onSubmit={handleSubmit}>
            <input
              ref={inputRef}
              type="text"
              className="wm-ai-input"
              maxLength={800}
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder="Posez une question sur WEMANTCHE…"
              aria-label="Votre question pour l'assistant WEMANTCHE"
              disabled={sending}
            />
            <button
              type="submit"
              className="wm-ai-send"
              disabled={sending || !input.trim()}
              aria-label="Envoyer la question"
            >
              <Send size={16} />
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        className={`wm-ai-launcher ${open ? 'is-open' : ''}`}
        onClick={() => setOpen(v => !v)}
        aria-expanded={open}
        aria-label={open ? 'Fermer l’assistant WEMANTCHE' : 'Ouvrir l’assistant IA WEMANTCHE'}
      >
        {open ? (
          <X size={20} aria-hidden="true" />
        ) : (
          <>
            <span className="wm-ai-launcher-ico" aria-hidden="true">
              <Sparkles size={17} />
            </span>
            <span className="wm-ai-launcher-label">Assistant IA</span>
          </>
        )}
      </button>
    </div>
  );
}
