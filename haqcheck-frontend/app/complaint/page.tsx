'use client';

import { useEffect, useState } from 'react';
import { CheckSquare, Copy, Download, FileText } from 'lucide-react';

export default function ComplaintPage() {
  const [fileName, setFileName] = useState('');
  const [issue, setIssue] = useState('');
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setFileName(sessionStorage.getItem('haqcheck-file-name') || '');
  }, []);

  function generateDraft() {
    if (!fileName) {
      setError('Upload a document before drafting a complaint.');
      return;
    }
    if (!issue.trim()) {
      setError('Describe the issue you want to raise.');
      return;
    }

    setError('');
    setDraft(
      `بخدمت متعلقہ شکایت مرکز،\n\nموضوع: ${fileName} سے متعلق شکایت\n\nمحترم جناب/محترمہ،\n\nمیں منسلک دستاویز کے حوالے سے درج ذیل مسئلے کی جانچ کی درخواست کرتا/کرتی ہوں:\n\n${issue.trim()}\n\nبراہِ کرم متعلقہ ریکارڈ کا جائزہ لے کر مجھے نتیجے اور اگلے اقدامات سے آگاہ کریں۔\n\nشکریہ،\nنام: [اپنا نام درج کریں]\nرابطہ نمبر: [اپنا رابطہ نمبر درج کریں]`
    );
  }

  async function copyDraft() {
    await navigator.clipboard.writeText(draft);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  function downloadDraft() {
    const blob = new Blob([draft], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'haqcheck-complaint.txt';
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <p className="text-sm font-bold text-brand-600">TAKE ACTION</p>
      <h1 className="mt-1 text-3xl font-extrabold">Complaint draft</h1>
      <p className="mt-2 text-slate-500">
        Describe your concern to create a draft using your uploaded document&apos;s filename.
      </p>

      <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_1.5fr]">
        <section className="h-fit rounded-2xl border border-slate-200 bg-white p-5">
          <label htmlFor="issue" className="font-bold">What is the issue?</label>
          <textarea
            id="issue"
            value={issue}
            onChange={(event) => setIssue(event.target.value)}
            placeholder="Describe the issue in your own words"
            className="mt-3 min-h-40 w-full rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm leading-7 outline-none focus:border-brand-500"
          />
          {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
          <button
            type="button"
            onClick={generateDraft}
            className="mt-4 w-full rounded-xl bg-brand-600 px-4 py-3 font-bold text-white"
          >
            Create draft
          </button>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-bold"><FileText size={18} /> Editable application</h2>
            <span className="text-xs text-slate-500">Urdu draft</span>
          </div>
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            dir="rtl"
            aria-label="Editable complaint draft"
            placeholder="Your draft will appear here."
            className="urdu min-h-[390px] w-full resize-y rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm leading-9 outline-none focus:border-brand-500"
          />
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={copyDraft}
              disabled={!draft}
              className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-3 text-sm font-bold text-white disabled:opacity-50"
            >
              <Copy size={16} />{copied ? 'Copied!' : 'Copy draft'}
            </button>
            <button
              type="button"
              onClick={downloadDraft}
              disabled={!draft}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-3 text-sm font-bold disabled:opacity-50"
            >
              <Download size={16} />Download TXT
            </button>
          </div>
        </section>
      </div>

      <aside className="mt-5 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="flex items-center gap-2 font-bold"><CheckSquare className="text-brand-600" />Before submitting</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-600">
          <li>Review the draft and confirm every detail is accurate.</li>
          <li>Add the correct recipient, your name and contact details.</li>
          <li>Check the relevant organisation&apos;s official complaint process.</li>
        </ul>
        <p className="mt-4 text-xs leading-6 text-slate-500">
          This draft is not submitted automatically. HaqCheck AI is not a lawyer and does not provide legal advice.
        </p>
      </aside>
    </div>
  );
}
