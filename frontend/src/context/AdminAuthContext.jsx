import React, { createContext, useContext, useState, useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { API_ENDPOINT } from '../services/analyticsTracker';
import {
  ADMIN_LOGIN_PATH,
  getAdminToken,
  setAdminToken,
  clearAdminToken,
  getAdminAuthHeaders
} from '../services/adminSession';

const AdminAuthContext = createContext(null);

export function AdminAuthProvider({ children }) {
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);

  // Verify admin HMAC session against server on load (impossible to spoof via localStorage)
  useEffect(() => {
    let isMounted = true;
    const verifySession = async () => {
      const token = getAdminToken();
      if (!token) {
        if (isMounted) {
          setIsAdmin(false);
          setLoading(false);
        }
        return;
      }

      try {
        const res = await fetch(API_ENDPOINT, {
          method: 'POST',
          headers: getAdminAuthHeaders(),
          body: JSON.stringify({ action: 'admin_verify_session' })
        });
        if (res.ok) {
          const data = await res.json();
          if (isMounted) {
            if (data && data.valid) {
              setIsAdmin(true);
            } else {
              clearAdminToken();
              setIsAdmin(false);
            }
          }
        } else if (isMounted) {
          clearAdminToken();
          setIsAdmin(false);
        }
      } catch (e) {
        if (isMounted) setIsAdmin(false);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    verifySession();
    return () => {
      isMounted = false;
    };
  }, []);

  // Validate admin password via server (zero hardcoded secrets in client bundle)
  const loginAdmin = async (enteredSecret) => {
    if (!enteredSecret || !enteredSecret.trim()) {
      return { success: false, message: 'يرجى إدخال كلمة المرور' };
    }

    try {
      const res = await fetch(API_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'admin_login',
          password: enteredSecret.trim()
        })
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success && data.adminToken) {
        setAdminToken(data.adminToken);
        setIsAdmin(true);
        return { success: true };
      }

      return {
        success: false,
        message: data.error || 'كلمة المرور غير صحيحة، يرجى المحاولة مرة أخرى'
      };
    } catch (err) {
      return {
        success: false,
        message: 'تعذر الاتصال بخادم التحقق، يرجى المحاولة بعد لحظات'
      };
    }
  };

  // Logout admin
  const logoutAdmin = () => {
    clearAdminToken();
    setIsAdmin(false);
  };

  // Change Admin Password securely on server
  const changeAdminSecret = async (oldSecret, newSecret) => {
    if (!newSecret || newSecret.trim().length < 6) {
      return { success: false, message: 'يجب أن تتكون كلمة المرور الجديدة من 6 خانات على الأقل' };
    }

    try {
      const res = await fetch(API_ENDPOINT, {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({
          action: 'admin_change_password',
          oldPassword: (oldSecret || '').trim(),
          newPassword: newSecret.trim()
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        if (data.adminToken) setAdminToken(data.adminToken);
        return { success: true, message: data.message || 'تم تحديث كلمة المرور بنجاح' };
      }
      return { success: false, message: data.error || 'تعذر تغيير كلمة المرور' };
    } catch (err) {
      return { success: false, message: 'تعذر الاتصال بالخادم' };
    }
  };

  return (
    <AdminAuthContext.Provider value={{ isAdmin, loading, loginAdmin, logoutAdmin, changeAdminSecret }}>
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth() {
  const context = useContext(AdminAuthContext);
  if (!context) {
    throw new Error('useAdminAuth must be used within an AdminAuthProvider');
  }
  return context;
}

// Protected Route for Hidden Admin Portal
export function AdminProtectedRoute({ children }) {
  const { isAdmin, loading } = useAdminAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#07080b',
        color: '#ff315a',
        fontFamily: 'inherit',
        fontSize: '16px',
        fontWeight: '700'
      }}>
        جاري التحقق من صلاحيات الوصول...
      </div>
    );
  }

  if (!isAdmin) {
    return <Navigate to={ADMIN_LOGIN_PATH} state={{ from: location }} replace />;
  }

  return children;
}
