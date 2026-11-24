import { AdminDashboard } from '@/components/admin/AdminDashboard'

// Auth is handled by the edge middleware (src/proxy.ts).
// No session check here — middleware already redirects unauthenticated users.
export default function AdminDashboardPage() {
  return <AdminDashboard />
}
