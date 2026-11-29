// Re-export useAuth from AuthContext so components can import from either location
export { useAuth } from '../context/AuthContext';

// default export for convenience
export { useAuth as default } from '../context/AuthContext';
