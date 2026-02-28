import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Lock, User, ShieldAlert, Clock } from 'lucide-react';

const Login: React.FC = () => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [lockoutMs, setLockoutMs] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  // Countdown timer for lockout
  useEffect(() => {
    if (lockoutMs <= 0) return;
    const timer = setInterval(() => {
      setLockoutMs(prev => {
        if (prev <= 1000) { clearInterval(timer); return 0; }
        return prev - 1000;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [lockoutMs]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockoutMs > 0) return;

    setIsSubmitting(true);
    setError('');
    setPassword(''); // clear immediately on submit

    try {
      const result = await login(username, password);
      if (result.ok) {
        navigate('/');
      } else {
        setError(result.error || 'Invalid username or password');
        if (result.lockoutMs) setLockoutMs(result.lockoutMs);
      }
    } catch {
      setError('An unexpected error occurred. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const remainingSecs = Math.ceil(lockoutMs / 1000);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-blue-950 flex items-center justify-center px-4">
      <div className="bg-white/10 backdrop-blur-xl border border-white/20 p-8 rounded-3xl shadow-2xl w-full max-w-md">
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-blue-600 rounded-2xl mx-auto flex items-center justify-center mb-4 shadow-xl shadow-blue-900/50">
            <span className="text-3xl font-black text-white">G</span>
          </div>
          <h1 className="text-2xl font-bold text-white">GST Nexus Offline</h1>
          <p className="text-slate-400 mt-1 text-sm">Sign in to your account</p>
        </div>

        {error && (
          <div className="flex items-start gap-2 bg-red-500/20 border border-red-500/40 text-red-300 p-3 rounded-xl mb-5 text-sm">
            <ShieldAlert size={16} className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {lockoutMs > 0 && (
          <div className="flex items-center gap-2 bg-amber-500/20 border border-amber-500/40 text-amber-300 p-3 rounded-xl mb-5 text-sm">
            <Clock size={16} className="shrink-0" />
            <span>Account locked. Try again in <strong>{remainingSecs}s</strong></span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1.5">Username</label>
            <div className="relative">
              <User className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={16} />
              <input
                type="text"
                value={username}
                onChange={e => setUsername(e.target.value)}
                className="w-full pl-9 pr-4 py-3 bg-white/10 border border-white/20 text-white placeholder-slate-500 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
                placeholder="Enter username"
                autoComplete="username"
                required
                disabled={lockoutMs > 0 || isSubmitting}
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1.5">Password</label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={16} />
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                className="w-full pl-9 pr-4 py-3 bg-white/10 border border-white/20 text-white placeholder-slate-500 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
                placeholder="Enter password"
                autoComplete="current-password"
                required
                disabled={lockoutMs > 0 || isSubmitting}
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={lockoutMs > 0 || isSubmitting}
            className="w-full bg-blue-600 hover:bg-blue-500 disabled:bg-slate-600 disabled:cursor-not-allowed text-white py-3 rounded-xl font-semibold transition-colors shadow-lg shadow-blue-900/40 mt-2"
          >
            {isSubmitting ? 'Signing in…' : lockoutMs > 0 ? `Locked (${remainingSecs}s)` : 'Sign In'}
          </button>
        </form>

        <p className="text-center text-slate-500 text-xs mt-6">
          5 failed attempts locks the account for 30 seconds
        </p>
      </div>
    </div>
  );
};

export default Login;
