
import React, { useState } from 'react';
import { useI18n } from '../hooks/useI18n';
import { useAuth } from '../hooks/useAuth';
import { loginDriver } from '../services/apiService';
import { SpinnerIcon, ShivanshLogo } from './icons/Icons';
import type { AppSettings } from '../types';

interface LoginScreenProps {
  appSettings: AppSettings | null;
}

const LoginScreen: React.FC<LoginScreenProps> = ({ appSettings }) => {
  const { t } = useI18n();
  const { login } = useAuth();
  const [mobileNumber, setMobileNumber] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      const driver = await loginDriver(mobileNumber);
      if (driver) {
        login(driver);
      } else {
        setError(t('login.error'));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An unknown error occurred.');
    } finally {
      setIsLoading(false);
    }
  };

  const appName = appSettings?.appName || 'Shivansh Dairy';
  const appLogoUrl = appSettings?.appLogoUrl;

  return (
    <div className="min-h-screen bg-gray-100 flex flex-col items-center justify-center p-4 font-sans">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
            {appLogoUrl ? (
                <img src={appLogoUrl} alt={`${appName} Logo`} className="h-24 w-24 mx-auto object-contain" />
            ) : (
                <ShivanshLogo className="h-24 w-24 mx-auto text-teal-600" />
            )}
            <h1 className="text-3xl font-bold text-gray-800 mt-4">{appName}</h1>
            <p className="text-lg text-gray-500 mt-1">{t('login.title')}</p>
        </div>

        <div className="bg-white rounded-2xl shadow-lg p-8">
          <form onSubmit={handleLogin} className="space-y-6">
            <div>
              <label htmlFor="mobileNumber" className="block text-sm font-medium text-gray-700">
                {t('login.mobileLabel')}
              </label>
              <div className="mt-1">
                <input
                  type="tel"
                  id="mobileNumber"
                  name="mobileNumber"
                  value={mobileNumber}
                  onChange={(e) => setMobileNumber(e.target.value)}
                  required
                  className="block w-full px-4 py-3 border border-gray-300 rounded-lg shadow-sm placeholder-gray-400 focus:outline-none focus:ring-teal-500 focus:border-teal-500 sm:text-sm"
                  placeholder="e.g., 1112223333"
                />
              </div>
            </div>

            {error && (
              <p className="text-sm text-center text-red-600 bg-red-50 p-3 rounded-md">{error}</p>
            )}

            <div>
              <button
                type="submit"
                disabled={isLoading}
                className="w-full flex justify-center py-3 px-4 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-teal-600 hover:bg-teal-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-teal-500 disabled:bg-teal-300"
              >
                {isLoading ? <SpinnerIcon className="h-5 w-5 animate-spin" /> : t('login.button')}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default LoginScreen;
