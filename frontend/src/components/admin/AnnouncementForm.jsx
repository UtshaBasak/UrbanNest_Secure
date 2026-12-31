import React, { useState } from 'react';
import { sendAnnouncement } from '../../utils/api';

const EMPTY = { audience: 'everyone', title: '', message: '', link: '' };
const AUDIENCES = { everyone: 'All owners and tenants', owners: 'All owners', tenants: 'All tenants' };
const FIELD = 'w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white';
const LABEL = 'block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1';

/** An administrator's message, which arrives in the notifications of its readers. */
const AnnouncementForm = () => {
  const [form, setForm] = useState(EMPTY);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState(null);

  const change = (e) => setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    if (!window.confirm(`Send "${form.title}" to: ${AUDIENCES[form.audience]}? This cannot be undone.`)) return;
    setSending(true);
    setResult(null);
    try {
      const { data } = await sendAnnouncement(form);
      setResult({ ok: true, text: `Sent to ${data.people} ${data.people === 1 ? 'person' : 'people'}.` });
      setForm(EMPTY);
    } catch (error) {
      setResult({ ok: false, text: error.message });
    } finally {
      setSending(false);
    }
  };

  return (
    <form onSubmit={submit} className="max-w-2xl bg-white dark:bg-gray-800 shadow-md rounded-lg p-6 space-y-4">
      <h3 className="text-lg font-medium text-gray-900 dark:text-white">Send an announcement</h3>
      <div>
        <label htmlFor="announce-audience" className={LABEL}>To</label>
        <select id="announce-audience" name="audience" value={form.audience} onChange={change} className={FIELD}>
          {Object.entries(AUDIENCES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="announce-title" className={LABEL}>Title</label>
        <input id="announce-title" name="title" value={form.title} onChange={change} required minLength={3} maxLength={100} className={FIELD} />
      </div>
      <div>
        <label htmlFor="announce-message" className={LABEL}>Message</label>
        <textarea id="announce-message" name="message" value={form.message} onChange={change} required minLength={3} maxLength={1000} rows={5} className={FIELD} />
      </div>
      <div>
        <label htmlFor="announce-link" className={LABEL}>Page to open (optional)</label>
        <input id="announce-link" name="link" value={form.link} onChange={change} placeholder="/properties" pattern="/\S*" className={FIELD} />
      </div>
      <button type="submit" disabled={sending} className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg disabled:opacity-50">
        {sending ? 'Sending...' : 'Send'}
      </button>
      {result && (
        <p role="status" className={result.ok ? 'text-green-700 dark:text-green-400' : 'text-red-600 dark:text-red-400'}>{result.text}</p>
      )}
    </form>
  );
};

export default AnnouncementForm;
