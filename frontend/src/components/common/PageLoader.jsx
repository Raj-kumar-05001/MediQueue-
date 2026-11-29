import React from 'react';

export default function PageLoader({ label = 'Loading MediQueue...' }) {
  return (
    <div className="min-h-[60vh] w-full flex flex-col items-center justify-center gap-3 p-6">
      <div
        className="h-10 w-10 rounded-full border-4 border-primary-100 border-t-primary-600 animate-spin"
        role="status"
        aria-label={label}
      />
      <p className="text-sm font-medium text-slate-600">{label}</p>
    </div>
  );
}
