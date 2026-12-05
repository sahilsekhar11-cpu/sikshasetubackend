import { NavLink } from 'react-router-dom';
import { BarChart3, BellRing, Compass, LayoutDashboard, Library } from 'lucide-react';
import { useApp } from '../context/AppContext';

export default function Sidebar() {
  const { t } = useApp();

  const navItems = [
    { to: '/dashboard', label: t.dashboard, icon: LayoutDashboard },
    { to: '/learning', label: t.learningWorkspace, icon: Compass },
    { to: '/resources', label: t.resources, icon: Library },
    { to: '/automations', label: t.automations || 'Task Automations', icon: BellRing },
    { to: '/progress', label: t.progress, icon: BarChart3 },
  ];

  return (
    <aside className="w-full lg:w-60 shrink-0">
      <nav className="flex lg:flex-col gap-1.5 overflow-x-auto rounded-xl border border-slate-200 bg-white p-2 shadow-xs">
        {navItems.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `flex items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                isActive
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}
