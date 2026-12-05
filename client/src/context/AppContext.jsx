import { createContext, useContext, useEffect, useState } from 'react';
import { isSupabaseClientConfigured, supabase } from '../lib/supabase';
import { UI_TRANSLATIONS } from '../lib/i18n';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [language, setLanguage] = useState(() => {
    return localStorage.getItem('shikshasetu_language') || 'English';
  });
  const [activeGoalId, setActiveGoalId] = useState(() => {
    return localStorage.getItem('shikshasetu_active_goal_id') || null;
  });

  useEffect(() => {
    localStorage.removeItem('shikshasetu_demo_mode');
    if (!supabase) {
      setAuthLoading(false);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      setUser(data?.session?.user ?? null);
      setAuthLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => {
      listener?.subscription?.unsubscribe();
    };
  }, []);

  const updateLanguage = (lang) => {
    setLanguage(lang);
    localStorage.setItem('shikshasetu_language', lang);
  };

  const selectActiveGoal = (goalId) => {
    setActiveGoalId(goalId);
    if (goalId) {
      localStorage.setItem('shikshasetu_active_goal_id', goalId);
    } else {
      localStorage.removeItem('shikshasetu_active_goal_id');
    }
  };

  const signOut = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    selectActiveGoal(null);
    setUser(null);
  };

  const t = UI_TRANSLATIONS[language] || UI_TRANSLATIONS.English;

  return (
    <AppContext.Provider
      value={{
        user,
        authLoading,
        isAuthenticated: Boolean(user),
        isSupabaseClientConfigured,
        language,
        updateLanguage,
        t,
        activeGoalId,
        selectActiveGoal,
        signOut,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
