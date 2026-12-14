import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import { useTranslation } from 'react-i18next';

const InitialLoading: React.FC = () => {
    const { t } = useTranslation();
    return <div role="status" className="min-h-screen bg-slate-950 flex items-center justify-center text-cyan-500">{t('loading_ellipsis')}</div>;
};

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Failed to find the root element');

const root = ReactDOM.createRoot(rootElement);
root.render(
    <React.StrictMode>
        <React.Suspense fallback={<InitialLoading />}>
            <App />
        </React.Suspense>
    </React.StrictMode>
);
