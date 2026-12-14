import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../components/ui/UIComponents';
import { Mail } from 'lucide-react';
import { api } from '../services/api';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';

const ForgotPassword: React.FC = () => {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) {
      toast.error(t('m08_enter_email'));
      return;
    }
    setLoading(true);
    try {
      await api.auth.forgotPassword(trimmed);
      setSubmitted(true);
    } catch (err) {
      // API may still return 200 with generic message; toast is shown by fetchApi on non-ok
      if (!submitted) toast.error(t('m08_try_again'));
    } finally {
      setLoading(false);
    }
  };

  if (submitted) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-slate-900/40 backdrop-blur-xl border border-slate-700 rounded-2xl p-8 text-center">
          <Mail className="w-12 h-12 text-cyan-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-white mb-2">{t('m08_check_email')}</h2>
          <p className="text-slate-400 text-sm mb-6">
            {t('m08_reset_sent_desc')}
          </p>
          <Link to="/login">
            <Button>{t('m08_back_login')}</Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-slate-900/40 backdrop-blur-xl border border-slate-700 rounded-2xl p-8">
        <Mail className="w-12 h-12 text-cyan-500 mx-auto mb-4" />
        <h2 className="text-xl font-bold text-white mb-2 text-center">{t('m08_forgot_password')}</h2>
        <p className="text-slate-400 text-sm mb-6 text-center">
          {t('m08_forgot_password_desc')}
        </p>
        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={t('m08_email')}
            className="w-full px-4 py-2.5 rounded-lg bg-slate-800 border border-slate-600 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500"
            autoComplete="email"
            disabled={loading}
          />
          <Button type="submit" disabled={loading} className="w-full">
            {loading ? t('m08_sending') : t('m08_send_reset_link')}
          </Button>
        </form>
        <p className="mt-6 text-center">
          <Link to="/login" className="text-cyan-400 hover:text-cyan-300 text-sm">
            {t('m08_back_login')}
          </Link>
        </p>
      </div>
    </div>
  );
};

export default ForgotPassword;
