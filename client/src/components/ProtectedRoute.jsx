import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ roles, children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-sky-400/20 border-t-sky-400" />
          <p className="text-sm text-slate-400">Verifying session...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to={roles?.includes('admin') ? '/admin/login' : '/login'} replace />;
  }

  if (roles && !roles.includes(user.role)) {
    const homeMap = {
      rider: '/rider',
      driver: '/driver',
      operator: '/operator',
      admin: '/admin',
    };
    return <Navigate to={homeMap[user.role] || '/'} replace />;
  }

  return children;
}
