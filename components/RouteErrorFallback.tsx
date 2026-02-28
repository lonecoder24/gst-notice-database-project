import React from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Home } from 'lucide-react';

interface RouteErrorFallbackProps {
    routeName?: string;
    error?: Error;
}

const RouteErrorFallback: React.FC<RouteErrorFallbackProps> = ({ routeName, error }) => (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-6">
        <div className="p-5 bg-red-50 border-2 border-red-200 rounded-3xl inline-block mb-6">
            <AlertTriangle size={48} className="text-red-500" />
        </div>
        <h2 className="text-2xl font-black text-slate-800 mb-2">
            Something went wrong{routeName ? ` in ${routeName}` : ''}
        </h2>
        <p className="text-slate-500 mb-2 max-w-md text-sm">
            An unexpected error occurred. Your data is safe — this is a display issue only.
        </p>
        {error && (
            <pre className="text-xs text-red-400 bg-red-50 border border-red-100 rounded-xl p-3 mb-6 max-w-lg overflow-auto text-left">
                {error.message}
            </pre>
        )}
        <Link
            to="/"
            className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-xl font-bold shadow-lg shadow-blue-200 transition-all"
        >
            <Home size={18} /> Go to Dashboard
        </Link>
    </div>
);

export default RouteErrorFallback;
