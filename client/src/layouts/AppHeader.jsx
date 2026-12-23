import React from 'react';
import { Button } from '../components/UI.jsx';

export default function AppHeader({ user, onLogout, onRefresh, onChangePassword, adminLayout = false, sidebarCollapsed = false }) {
  return <header className={`app-header ${adminLayout ? 'app-header-admin' : ''} ${adminLayout && sidebarCollapsed ? 'app-header-admin-collapsed' : ''}`}>
    <div className="brand"><h1>Bati Hospital Overtime Management System</h1><small>የባቲ መጀመሪያ ደረጃ ሆስፒታል · Overtime Payment Management</small></div>
    {user && <div className="header-user"><span>{user.username} · {user.role}{user.departmentName ? ` · ${user.departmentName}` : ''}</span>
      {user.role !== 'ADMIN' && <Button variant="secondary" onClick={onChangePassword}>Change password</Button>}
      <Button variant="secondary" onClick={onRefresh}>Refresh</Button>
      {user.role !== 'ADMIN' && <Button variant="secondary" onClick={onLogout}>Logout / ውጣ</Button>}
    </div>}
  </header>;
}
