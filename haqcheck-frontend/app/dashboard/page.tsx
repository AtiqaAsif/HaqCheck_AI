'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowRight, MessageCircle } from 'lucide-react';

type DocumentPage = {
  page: number;
  text: string;
  source: 'text' | 'vision';
};

type DocumentData = {
  filename: string;
  pages: DocumentPage[];
  warnings: string[];
};

export default function DashboardPage() {
  const [document, setDocument] = useState<DocumentData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const docId = sessionStorage.getItem('haqcheck-doc-id');
    if (!docId) {
      setError('Upload a document to see its extracted text.');
      setLoading(false);
      return;
    }

    fetch(`/api/documents/${encodeURIComponent(docId)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error?.message || 'Could not load this document.');
        }
        setDocument(data);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Could not load this document.');
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-bold text-brand-600">DOCUMENT ANALYSIS</p>
          <h1 className="mt-1 text-3xl font-extrabold">Your document</h1>
          {document && <p className="mt-2 text-sm text-slate-500">{document.filename}</p>}
        </div>
        <Link href="/" className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-bold">
          Upload another
        </Link>
      </div>

      {loading && <p className="mt-8 text-slate-500">Loading extracted text...</p>}
      {error && (
        <p role="alert" className="mt-8 rounded-xl bg-red-50 p-4 text-sm text-red-700">
          {error}
        </p>
      )}
      {document && (
        <>
          {document.warnings.length > 0 && (
            <div className="mt-6 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
              {document.warnings.map((warning) => <p key={warning}>{warning}</p>)}
            </div>
          )}
          <section className="mt-7 space-y-4">
            <h2 className="text-xl font-bold">Text extracted from your document</h2>
            {document.pages.map((page) => (
              <article key={page.page} className="rounded-2xl border border-slate-200 bg-white p-5">
                <h3 className="text-sm font-bold text-slate-500">Page {page.page}</h3>
                <pre dir="auto" className="mt-3 whitespace-pre-wrap font-sans text-sm leading-7 text-slate-700">
                  {page.text || 'No readable text was extracted from this page.'}
                </pre>
              </article>
            ))}
          </section>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/ask" className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-3 font-bold text-white">
              Ask about this document <MessageCircle size={17} />
            </Link>
            <Link href="/complaint" className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 font-bold">
              Draft a complaint <ArrowRight size={17} />
            </Link>
          </div>
        </>
      )}
      <p className="mt-6 text-xs text-slate-500">
        HaqCheck AI explains documents; it is not a lawyer or a source of legal advice.
      </p>
    </div>
  );
}
