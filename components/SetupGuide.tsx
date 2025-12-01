
import React from 'react';
import { useI18n } from '../hooks/useI18n';
import { WrenchScrewdriverIcon } from './icons/Icons';

const SetupGuide: React.FC = () => {
    const { t } = useI18n();
    const currentUrl = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:8080';

    return (
        <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
            <div className="max-w-3xl w-full bg-white rounded-2xl shadow-2xl p-8 space-y-6">
                <div className="text-center">
                    <WrenchScrewdriverIcon className="h-16 w-16 mx-auto text-blue-600" />
                    <h1 className="text-3xl font-bold text-gray-800 mt-4">{t('setupGuide.title')}</h1>
                    <p className="text-lg text-gray-600 mt-2">{t('setupGuide.subtitle')}</p>
                </div>

                <div className="space-y-4 text-gray-700">
                    <p>{t('setupGuide.intro')}</p>
                    <Step number="1" title={t('setupGuide.step1.title')}>
                       <p dangerouslySetInnerHTML={{ __html: t('setupGuide.step1.body') }} />
                    </Step>
                    <Step number="2" title={t('setupGuide.step2.title')}>
                        <p>{t('setupGuide.step2.body')}</p>
                        <CodeBlock text={`-- Go to "SQL Editor" -> "New query"\n-- Paste the contents of SQL_SETUP.md\n-- Click "RUN"`} />
                    </Step>
                    <Step number="3" title={t('setupGuide.step3.title')}>
                       <p dangerouslySetInnerHTML={{ __html: t('setupGuide.step3.body') }} />
                    </Step>
                    <Step number="4" title={t('setupGuide.step4.title')}>
                        <p>{t('setupGuide.step4.body')}</p>
                        <CodeBlock text={`// In supabaseConfig.ts\n\nexport const SUPABASE_URL = 'YOUR_SUPABASE_URL';\nexport const SUPABASE_ANON_KEY = 'YOUR_SUPABASE_ANON_KEY';`} isEditable={true} />
                    </Step>
                     <Step number="5" title={t('setupGuide.step5.title')}>
                        <p dangerouslySetInnerHTML={{ __html: t('setupGuide.step5.body') }} />
                        <p className="mt-2 font-semibold text-sm">{t('setupGuide.step5.currentUrl')}</p>
                        <CodeBlock text={currentUrl} isEditable={true} />
                        <p className="mt-2 text-sm text-red-600 font-bold">{t('setupGuide.step5.important')}</p>
                    </Step>
                    <Step number="6" title="Deploy Backend (via GitHub)">
                        <p>Since you are on a restricted device, deploy using GitHub:</p>
                        <ol className="list-decimal pl-5 space-y-1 text-sm">
                            <li><strong>Commit & Push</strong> your code (including the `supabase` folder) to your GitHub repository.</li>
                            <li>Go to <a href="https://supabase.com/dashboard" target="_blank" className="text-blue-600 underline">Supabase Dashboard</a> {'>'} Edge Functions.</li>
                            <li>Click <strong>"Deploy with GitHub"</strong> and select your repository.</li>
                            <li>Once connected, go to <strong>Settings {'>'} Edge Functions {'>'} Secrets</strong>.</li>
                            <li>Add a new secret: <code>GEMINI_API_KEY</code> with your Google API key.</li>
                        </ol>
                    </Step>
                </div>
                 <div className="text-center pt-4">
                    <p className="text-gray-500 text-sm">{t('setupGuide.footer')}</p>
                </div>
            </div>
        </div>
    );
};

interface StepProps {
  number: string;
  title: string;
  children: React.ReactNode;
}

const Step: React.FC<StepProps> = ({ number, title, children }) => (
    <div className="flex items-start space-x-4 p-4 bg-slate-50 rounded-lg">
        <div className="flex-shrink-0 flex items-center justify-center h-8 w-8 rounded-full bg-blue-600 text-white font-bold text-lg">
            {number}
        </div>
        <div className="flex-grow">
            <h3 className="font-bold text-gray-900">{title}</h3>
            <div className="text-sm mt-1 space-y-2">{children}</div>
        </div>
    </div>
);

interface CodeBlockProps {
    text: string;
    isEditable?: boolean;
}

const CodeBlock: React.FC<CodeBlockProps> = ({ text, isEditable = false }) => (
    <pre className={`bg-slate-800 text-white p-3 rounded-md text-xs mt-2 overflow-x-auto ${isEditable ? 'border-l-4 border-green-400' : ''}`}>
        <code>{text}</code>
    </pre>
);

export default SetupGuide;
