import React, { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  ExternalLink,
  MessageSquareText,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import { isSafeHttpUrl } from '../lib/format';
import type { AssistantResponse } from '../types';

const SUGGESTED_QUESTIONS = [
  'Which schemes are suitable for my category?',
  'What are the benefits of PM Vishwakarma and PMEGP?',
  'What documents are required for Stand-Up India?',
  'What is the maximum loan amount under PMMY MUDRA?',
  'Which schemes are available for business development in Karnataka?',
];

interface ChatEntry {
  id: number;
  question: string;
  response: AssistantResponse;
}

interface SchemeAssistantProps {
  onOpenScheme: (schemeCode: string) => void;
  onActivityLogged: () => void;
}

export const SchemeAssistant: React.FC<SchemeAssistantProps> = ({
  onOpenScheme,
  onActivityLogged,
}) => {
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [entries, setEntries] = useState<ChatEntry[]>([]);

  async function askQuestion(qText: string) {
    const trimmed = qText.trim();
    if (!trimmed || busy) return;
    setError(null);
    setBusy(true);
    try {
      const res = await apiRequest<AssistantResponse>('/api/assistant/ask', {
        method: 'POST',
        body: { question: trimmed },
      });
      setEntries((prev) => [{ id: Date.now(), question: trimmed, response: res }, ...prev]);
      setQuestion('');
      onActivityLogged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to process your question.');
    } finally {
      setBusy(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    askQuestion(question);
  }

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div>
          <h1 className="text-xl font-bold text-[#0B192C]">RAG-Powered Government Scheme Assistant</h1>
          <p className="text-sm text-slate-600 mt-1">
            Retrieves relevant scheme documents from SETU&apos;s SQL database, ranks matching chunks via vector/hybrid retrieval, and generates answers grounded strictly in stored government records with source citations.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about eligibility, loan limits, required documents, or Karnataka schemes..."
            className="flex-1 px-4 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
          />
          <button
            type="submit"
            disabled={busy || question.trim().length < 3}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1B4FD8] hover:bg-[#163FB0] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <Send className="w-4 h-4" />
            {busy ? 'Retrieving...' : 'Ask Assistant'}
          </button>
        </form>

        <div>
          <p className="text-xs font-medium text-slate-500 mb-2">Sample citizen questions</p>
          <div className="flex flex-wrap gap-2">
            {SUGGESTED_QUESTIONS.map((sq) => (
              <button
                key={sq}
                type="button"
                disabled={busy}
                onClick={() => askQuestion(sq)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors text-left cursor-pointer disabled:opacity-60"
              >
                {sq}
              </button>
            ))}
          </div>
        </div>
      </section>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
          {error}
        </div>
      )}

      {entries.length === 0 ? (
        <section className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
          <MessageSquareText className="w-8 h-8 text-[#0D9488] mx-auto" />
          <h2 className="text-base font-bold text-[#0B192C]">Ask any question about stored government schemes</h2>
          <p className="text-sm text-slate-600 max-w-lg mx-auto">
            Select one of the sample questions above or type your own query. Every answer includes the retrieved scheme sources and official portal links.
          </p>
        </section>
      ) : (
        <div className="space-y-5">
          {entries.map((entry) => (
            <article
              key={entry.id}
              className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
            >
              <div className="pb-4 border-b border-slate-200">
                <p className="text-xs font-medium text-slate-500">Your Question</p>
                <h2 className="mt-1 text-base font-bold text-[#0B192C]">{entry.question}</h2>
              </div>

              {entry.response.warning && (
                <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{entry.response.warning}</span>
                </div>
              )}

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#0D9488]">
                    <ShieldCheck className="w-4 h-4" />
                    {entry.response.mode === 'gemini_rag'
                      ? 'Grounded RAG Response'
                      : 'Rule-Based Retrieved Response'}
                  </span>
                  <span>
                    Retrieval: {entry.response.used_embeddings ? 'Vector Embeddings + Keyword Hybrid' : 'Local TF-IDF Vector Index'}
                  </span>
                </div>
                <div className="text-sm text-slate-800 whitespace-pre-line leading-relaxed">
                  {entry.response.answer}
                </div>
              </div>

              {/* Retrieved Sources */}
              {entry.response.retrieved_sources.length > 0 && (
                <div className="pt-4 border-t border-slate-200 space-y-3">
                  <p className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-[#1B4FD8]" />
                    Retrieved Scheme References
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {entry.response.retrieved_sources.map((src) => (
                      <div
                        key={src.scheme_code}
                        className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenScheme(src.scheme_code)}
                            className="text-xs font-bold text-[#0B192C] hover:text-[#1B4FD8] text-left cursor-pointer"
                          >
                            {src.scheme_name}
                          </button>
                          <span
                            className={`text-[11px] font-semibold shrink-0 ${
                              src.verification === 'Official'
                                ? 'text-emerald-700'
                                : src.verification === 'Secondary'
                                ? 'text-amber-700'
                                : 'text-red-700'
                            }`}
                          >
                            {src.verification}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500">{src.agency}</p>
                        <div className="flex flex-wrap gap-3 pt-1">
                          {src.sources
                            .filter((s) => isSafeHttpUrl(s.url))
                            .map((link, idx) => (
                              <a
                                key={idx}
                                href={link.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1B4FD8] hover:underline"
                              >
                                {link.label}
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
