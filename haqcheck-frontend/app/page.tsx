'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { UploadCloud, FileText, ShieldCheck, ArrowRight, Zap } from 'lucide-react';

export default function HomePage() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  function chooseFile(file?: File) {
    if (!file) return;
    const allowed = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'text/plain', 'text/markdown'];
    if (!allowed.includes(file.type)) {
      setError('Please select a PDF, JPG, PNG, WEBP, or TXT file.');
      return;
    }
    setError('');
    setSelectedFile(file);
    setFileName(file.name);
  }

  async function continueToAnalysis() {
    if (!fileName) {
      setError('Please upload a document.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      if (!selectedFile) {
        setError('Please select a file again.');
        setLoading(false);
        return;
      }

      const form = new FormData();
      form.append('file', selectedFile);
      const res = await fetch('/api/upload', { method: 'POST', body: form });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message || 'Upload failed. Please try again.');
        setLoading(false);
        return;
      }

      sessionStorage.setItem('haqcheck-doc-id', data.docId);
      sessionStorage.setItem('haqcheck-file-name', data.filename || fileName);
      router.push('/dashboard');
    } catch {
      setError('Network error while uploading document. Please try again.');
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 pt-12">
      <section className="grid items-center gap-10 py-8 md:grid-cols-2 md:py-16">
        <div>
          <div className="mb-5 inline-flex items-center gap-2 rounded-full bg-brand-50 px-3 py-1.5 text-xs font-bold text-brand-700">
            <ShieldCheck size={15} /> Consumer document assistant for Pakistan
          </div>
          <h1 className="max-w-xl text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">
            Your documents. <span className="text-brand-600">Your rights.</span> In simple Urdu.
          </h1>
          <p className="mt-5 max-w-lg text-lg leading-8 text-slate-600">
            Upload a bill, contract or official notice. Understand important clauses, deadlines and risks — and prepare your next step.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <a href="#upload" className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-3 font-bold text-white shadow-sm hover:bg-brand-700">
              Analyse a document <ArrowRight size={17} />
            </a>
            <span className="inline-flex items-center gap-2 px-2 text-sm text-slate-500">
              <Zap size={16} className="text-amber-500" /> No account needed
            </span>
          </div>
        </div>
        <div id="upload" className="rounded-3xl border border-emerald-100 bg-white p-5 shadow-xl shadow-emerald-900/5 sm:p-8">
          <h2 className="text-xl font-bold">Upload your document</h2>
          <p className="mt-1 text-sm text-slate-500">اپنی دستاویز یہاں اپ لوڈ کریں</p>
          <button
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              chooseFile(e.dataTransfer.files[0]);
            }}
            className="mt-6 flex w-full flex-col items-center rounded-2xl border-2 border-dashed border-emerald-200 bg-brand-50/50 px-4 py-10 text-center hover:border-brand-500"
          >
            <span className="rounded-2xl bg-white p-4 text-brand-600 shadow-sm">
              <UploadCloud size={30} />
            </span>
            <span className="mt-4 font-bold">Choose a file or drag it here</span>
            <span className="mt-1 text-xs text-slate-500">PDF, JPG or PNG · One document at a time</span>
            <input
              ref={inputRef}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.webp,.txt,.md,application/pdf,image/jpeg,image/png,image/webp,text/plain,text/markdown"
              className="hidden"
              onChange={(e) => chooseFile(e.target.files?.[0])}
            />
          </button>
          {fileName && (
            <p className="mt-3 flex items-center gap-2 text-sm font-semibold text-brand-700">
              <FileText size={16} />
              {fileName}
            </p>
          )}
          {error && (
            <p role="alert" className="mt-3 text-sm text-red-600">
              {error}
            </p>
          )}
          <button
            onClick={continueToAnalysis}
            disabled={loading}
            className="mt-5 w-full rounded-xl bg-brand-600 px-4 py-3 font-bold text-white hover:bg-brand-700 disabled:opacity-60"
          >
            {loading ? 'Uploading & extracting...' : 'Continue to analysis'}
          </button>
          <p className="mt-4 text-center text-xs leading-5 text-slate-500">
            Your document is used for this session only in the MVP. Do not upload CNICs or passwords.
          </p>
        </div>
      </section>
      <section className="grid gap-4 border-t border-slate-200 pt-8 sm:grid-cols-3">
        {[
          { n: '01', t: 'Understand', d: 'Get a plain-language Urdu explanation.' },
          { n: '02', t: 'Know the risks', d: 'Find important amounts, deadlines and penalties.' },
          { n: '03', t: 'Take action', d: 'Prepare a complaint draft and checklist.' },
        ].map((x) => (
          <div key={x.n} className="rounded-2xl bg-white p-5">
            <span className="text-sm font-extrabold text-brand-600">{x.n}</span>
            <h3 className="mt-2 font-bold">{x.t}</h3>
            <p className="mt-1 text-sm text-slate-500">{x.d}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
