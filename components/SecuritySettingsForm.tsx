import React, { useState } from 'react';
import { useI18n } from '../hooks/useI18n';
import { useToast } from '../hooks/useToast';
import { fetchAdminPassword, updateAdminPassword } from '../services/apiService';
import { SpinnerIcon } from './icons/Icons';

const SecuritySettingsForm: React.FC = () => {
    const { t } = useI18n();
    const { addToast } = useToast();
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState('');

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');

        if (newPassword !== confirmPassword) {
            setError(t('adminPanel.password.mismatchError'));
            return;
        }
        if (newPassword.length < 4) {
            setError(t('adminPanel.password.lengthError'));
            return;
        }

        setIsSaving(true);
        try {
            const correctCurrentPassword = await fetchAdminPassword();
            if (currentPassword !== correctCurrentPassword) {
                setError(t('adminPanel.password.error'));
                setIsSaving(false);
                return;
            }

            await updateAdminPassword(newPassword);
            addToast(t('adminPanel.password.updateSuccess'), 'success');
            setCurrentPassword('');
            setNewPassword('');
            setConfirmPassword('');

        } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            setError(message);
            addToast(t('adminPanel.password.updateError'), 'error');
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-6 bg-white p-6 rounded-lg shadow-sm max-w-lg mx-auto">
            <h3 className="text-lg font-medium leading-6 text-gray-900">{t('adminPanel.password.changeTitle')}</h3>
            <div className="space-y-4">
                <div>
                    <label htmlFor="currentPassword" className="block text-sm font-medium text-gray-700">
                        {t('adminPanel.password.currentPassword')}
                    </label>
                    <input
                        type="password"
                        id="currentPassword"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        required
                        className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm"
                    />
                </div>
                <div>
                    <label htmlFor="newPassword" className="block text-sm font-medium text-gray-700">
                        {t('adminPanel.password.newPassword')}
                    </label>
                    <input
                        type="password"
                        id="newPassword"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        required
                        className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm"
                    />
                </div>
                <div>
                    <label htmlFor="confirmPassword" className="block text-sm font-medium text-gray-700">
                        {t('adminPanel.password.confirmPassword')}
                    </label>
                    <input
                        type="password"
                        id="confirmPassword"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        required
                        className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm"
                    />
                </div>
            </div>

            {error && <p className="text-sm text-red-600">{error}</p>}

            <div className="flex justify-end pt-2">
                <button
                    type="submit"
                    disabled={isSaving}
                    className="px-6 py-2 bg-blue-600 text-white rounded-md shadow-sm hover:bg-blue-700 disabled:bg-blue-300 flex items-center"
                >
                    {isSaving && <SpinnerIcon className="h-5 w-5 mr-2 animate-spin" />}
                    {t('adminPanel.buttons.save')}
                </button>
            </div>
        </form>
    );
};

export default SecuritySettingsForm;