import { lazy, Suspense } from 'react'
import type * as React from 'react'
import { createBrowserRouter, Navigate } from 'react-router'
import { isMockMode } from '@/config/env'
import { AppLayout } from '@/components/layouts/AppLayout'
import { PageSkeleton } from './PageSkeleton'
import { FullScreenLoader, ProtectedRoute, PublicOnlyRoute } from './guards'
import { RouteError } from './RouteError'

const LoginPage = lazy(() => import('@/features/auth/LoginPage'))
const ForgotPasswordPage = lazy(() => import('@/features/auth/ForgotPasswordPage'))
const ProfilePage = lazy(() => import('@/features/auth/ProfilePage'))
const DashboardPage = lazy(() => import('@/features/dashboard/DashboardPage'))
const FarmsPage = lazy(() => import('@/features/farms/FarmsPage'))
const FarmDetailPage = lazy(() => import('@/features/farms/FarmDetailPage'))
const StationsPage = lazy(() => import('@/features/stations/StationsPage'))
const StationDetailPage = lazy(() => import('@/features/stations/StationDetailPage'))
const DetectionPage = lazy(() => import('@/features/detection/DetectionPage'))
const MonitoringPage = lazy(() => import('@/features/monitoring/MonitoringPage'))
const AlertsPage = lazy(() => import('@/features/alerts/AlertsPage'))
const AlertDetailPage = lazy(() => import('@/features/alerts/AlertDetailPage'))
const JournalsPage = lazy(() => import('@/features/journals/JournalsPage'))
const ReportsPage = lazy(() => import('@/features/reports/ReportsPage'))
const SettingsPage = lazy(() => import('@/features/settings/SettingsPage'))
const SupportPage = lazy(() => import('@/features/settings/SupportPage'))
const NotFoundPage = lazy(() => import('./NotFoundPage'))

const page = (el: React.ReactNode) => <Suspense fallback={<PageSkeleton />}>{el}</Suspense>
const full = (el: React.ReactNode) => <Suspense fallback={<FullScreenLoader />}>{el}</Suspense>

export const router = createBrowserRouter([
  {
    errorElement: <RouteError />,
    children: [
      {
        element: <PublicOnlyRoute />,
        children: [
          { path: '/login', element: full(<LoginPage />) },
          // Quên mật khẩu: REMOVED_FROM_DEMO ở chế độ http (chỉ còn trong chế độ mock phát triển giao diện).
          { path: '/forgot-password', element: isMockMode ? full(<ForgotPasswordPage />) : <Navigate to="/login" replace /> },
        ],
      },
      {
        element: (
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        ),
        children: [
          { path: '/', element: <Navigate to="/dashboard" replace /> },
          { path: '/dashboard', element: page(<DashboardPage />) },
          { path: '/farms', element: page(<FarmsPage />) },
          { path: '/farms/:id', element: page(<FarmDetailPage />) },
          { path: '/stations', element: page(<StationsPage />) },
          { path: '/stations/:id', element: page(<StationDetailPage />) },
          { path: '/ai-detection', element: page(<DetectionPage />) },
          { path: '/monitoring', element: page(<MonitoringPage />) },
          { path: '/alerts', element: page(<AlertsPage />) },
          { path: '/alerts/:id', element: page(<AlertDetailPage />) },
          { path: '/journals', element: page(<JournalsPage />) },
          { path: '/reports', element: page(<ReportsPage />) },
          { path: '/settings', element: page(<SettingsPage />) },
          { path: '/profile', element: page(<ProfilePage />) },
          { path: '/support', element: page(<SupportPage />) },
          { path: '*', element: page(<NotFoundPage />) },
        ],
      },
    ],
  },
])
