import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getGoogleJoin, joinWithGoogle } from '../utils/api';
import { takeReturn } from '../utils/googleReturn';
import { AlertCircle } from 'lucide-react';

const FIELD = 'w-full rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 px-4 py-3 focus:outline-hidden focus:ring-2 focus:ring-primary-500';
const LABEL = 'block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2';

/** The last step for somebody who joins with Google: a phone number and a role. */
const RegisterGoogle = () => {
  const { checkAuthStatus } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState(null);
  const [email, setEmail] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let gone = false;
    getGoogleJoin()
      .then(({ data }) => {
        if (gone) return;
        setEmail(data.email);
        setForm({ name: data.name, phone: '', role: 'tenant' });
      })
      .catch((err) => { if (!gone) setError(err.message); });
    return () => { gone = true; };
  }, []);

  const change = (e) => setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await joinWithGoogle(form);
      await checkAuthStatus();
      navigate(takeReturn(), { replace: true });
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center py-12 px-4 bg-linear-to-br from-primary-50 via-white to-secondary-50 dark:from-neutral-900 dark:via-neutral-800 dark:to-neutral-900">
      <div className="w-full max-w-md card p-8">
        <h1 className="text-3xl font-bold gradient-text mb-2 text-center">Almost there</h1>
        {error && (
          <div role="alert" className="my-6 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 rounded-lg flex items-center space-x-3">
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
            <span className="text-red-700 dark:text-red-300 text-sm">{error}</span>
          </div>
        )}
        {form ? (
          <form onSubmit={submit} className="space-y-6">
            <p className="text-center text-neutral-600 dark:text-neutral-400">You are joining as {email}</p>
            <div>
              <label htmlFor="join-name" className={LABEL}>Full Name</label>
              <input id="join-name" name="name" value={form.name} onChange={change} required minLength={2} maxLength={100} autoComplete="name" className={FIELD} />
            </div>
            <div>
              <label htmlFor="join-phone" className={LABEL}>Phone Number</label>
              <input id="join-phone" name="phone" type="tel" value={form.phone} onChange={change} required maxLength={30} autoComplete="tel" className={FIELD} />
            </div>
            <div>
              <label htmlFor="join-role" className={LABEL}>I want to</label>
              <select id="join-role" name="role" value={form.role} onChange={change} className={FIELD}>
                <option value="tenant">Rent a place (tenant)</option>
                <option value="owner">List a place (owner)</option>
              </select>
            </div>
            <button type="submit" disabled={saving} className="w-full btn btn-primary py-3 disabled:opacity-50">
              {saving ? 'Creating account...' : 'Create account'}
            </button>
          </form>
        ) : (
          <p className="mt-6 text-center"><Link to="/login" className="font-medium text-primary-600 dark:text-primary-400">Back to sign in</Link></p>
        )}
      </div>
    </div>
  );
};

export default RegisterGoogle;
