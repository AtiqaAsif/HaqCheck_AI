'use client';
import { FormEvent, useEffect, useState } from 'react';
import { Send, MessageCircle, ExternalLink } from 'lucide-react';

type Citation = {
  title: string;
  pageStart: number;
  pageEnd: number;
  citation: string;
  source: 'document' | 'kb';
  sourceUrl?: string;
};

type Message = {
  role: 'assistant' | 'user';
  text: string;
  citations?: Citation[];
};

export default function AskPage() {
  const [question, setQuestion] = useState('');
  const [docId, setDocId] = useState<string | undefined>(undefined);
  const [fileName, setFileName] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      role: 'assistant',
      text: 'السلام علیکم! میں آپ کے اپ لوڈ کردہ بل یا دستاویز کے بارے میں سوالات کے جواب دے سکتا ہوں۔ آپ کیا جاننا چاہتے ہیں؟',
    },
  ]);

  useEffect(() => {
    const storedId = sessionStorage.getItem('haqcheck-doc-id') || undefined;
    const storedName = sessionStorage.getItem('haqcheck-file-name') || '';
    setDocId(storedId);
    setFileName(storedName);
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || loading) return;

    setMessages((m) => [...m, { role: 'user', text: trimmed }]);
    setQuestion('');
    setLoading(true);

    try {
      const res = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: trimmed, docId }),
      });
      const data = await res.json();

      if (!res.ok) {
        setMessages((m) => [
          ...m,
          {
            role: 'assistant',
            text: data?.error?.message || 'معذرت، سوال کا جواب حاصل کرنے میں مسئلہ پیش آیا۔',
          },
        ]);
      } else {
        setMessages((m) => [
          ...m,
          {
            role: 'assistant',
            text: data.answer,
            citations: data.citations || [],
          },
        ]);
      }
    } catch {
      setMessages((m) => [
        ...m,
        {
          role: 'assistant',
          text: 'نیٹ ورک کی خرابی کی وجہ سے جواب حاصل نہیں ہو سکا۔ براہ کرم دوبارہ کوشش کریں۔',
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <p className="text-sm font-bold text-brand-600">GROUNDED QUESTION ANSWERING</p>
      <h1 className="mt-1 text-3xl font-extrabold">Ask HaqCheck</h1>
      <p className="mt-2 text-slate-500">اپنی دستاویز کے بارے میں اردو یا انگریزی میں سوال پوچھیں۔</p>
      <div className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-100 p-4">
          <div className="flex items-center gap-3">
            <span className="rounded-xl bg-brand-50 p-2 text-brand-700">
              <MessageCircle />
            </span>
            <div>
              <b>HaqCheck Assistant</b>
              <p className="text-xs text-slate-500">
                {fileName ? `Active document: ${fileName}` : 'Document-based answers'}
              </p>
            </div>
          </div>
          {!docId && (
            <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700">
              No document uploaded (KB only)
            </span>
          )}
        </div>
        <div className="min-h-[350px] space-y-4 bg-slate-50 p-4">
          {messages.map((m, i) => (
            <div
              key={i}
              className={`max-w-[90%] rounded-2xl p-4 text-sm leading-7 ${
                m.role === 'user'
                  ? 'ml-auto bg-brand-600 text-white'
                  : 'bg-white text-slate-700 shadow-sm'
              }`}
              dir="auto"
            >
              <div className="whitespace-pre-wrap">{m.text}</div>
              {m.role === 'assistant' && m.citations && m.citations.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2 text-xs text-brand-700">
                  <ExternalLink size={13} />
                  {m.citations.slice(0, 3).map((c, idx) => (
                    <span key={idx} className="rounded bg-brand-50 px-2 py-0.5">
                      {c.citation}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
          {loading && (
            <div className="max-w-[90%] rounded-2xl bg-white p-4 text-sm text-slate-500 shadow-sm">
              جواب تلاش کیا جا رہا ہے...
            </div>
          )}
        </div>
        <div className="border-t border-slate-100 p-4">
          <p className="mb-2 text-xs font-bold text-slate-500">SUGGESTED QUESTIONS</p>
          <div className="mb-4 flex flex-wrap gap-2">
            {[
              'Mujhe kitna pay karna hai?',
              'What is the warranty policy?',
              'Shikayat kahan karun?',
            ].map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => setQuestion(q)}
                className="rounded-full border border-slate-200 bg-white px-3 py-2 text-xs hover:border-brand-500"
              >
                {q}
              </button>
            ))}
          </div>
          <form onSubmit={submit} className="flex gap-2">
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Type your question..."
              className="min-w-0 flex-1 rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-brand-500"
            />
            <button
              aria-label="Send question"
              disabled={loading}
              className="rounded-xl bg-brand-600 px-4 text-white disabled:opacity-60"
            >
              <Send size={18} />
            </button>
          </form>
        </div>
      </div>
      <p className="mt-4 text-xs text-slate-500">
        If the answer is not available in the document or verified sources, HaqCheck should say so rather than guess.
      </p>
    </div>
  );
}
