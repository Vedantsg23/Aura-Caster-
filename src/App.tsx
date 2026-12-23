import { MotionConfig } from 'framer-motion';
import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import Landing from './pages/Landing';

const Studio = lazy(() => import('./pages/Studio'));

export default function App() {
  return (
    <MotionConfig reducedMotion="user" transition={{ type: 'spring', stiffness: 400, damping: 25 }}>
      <Suspense fallback={<div className="min-h-dvh bg-ink" />}>
        <Routes>
          <Route path="/" element={<Landing />} />
          {/* The gauge's address in the first version. */}
          <Route path="/cast/scouter" element={<Navigate to="/cast/gauge" replace />} />
          <Route path="/cast/:mode" element={<Studio />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </MotionConfig>
  );
}
