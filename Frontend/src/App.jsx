import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom'
import MainLayout from './components/layout/MainLayout'
import Home from './pages/Home'
import About from './pages/About'
import Doctors from './pages/Doctors'
import Departments from './pages/Departments'
import Services from './pages/Services'
import Facilities from './pages/Facilities'
import Contact from './pages/Contact'
import BookAppointment from './pages/BookAppointment'
import WalletTopUp from './pages/WalletTopUp'
import WalletPaymentCallback from './pages/WalletPaymentCallback'
import PatientPortal from './pages/PatientPortal'
import TelemedicineVisit from './pages/TelemedicineVisit'
import AdminLayout from './admin/layouts/AdminLayout'
import AdminLogin from './admin/pages/AdminLogin'
import AdminRegister from './admin/pages/AdminRegister'
import Dashboard from './admin/pages/Dashboard'
import {
  Appointments,
  Patients,
  AdminDoctors,
  AdminDepartments,
  Staff,
  AdminServices,
  Facilities as AdminFacilities,
  Billing,
  Encounters,
  Prescriptions,
  LabOrders,
  RadiologyOrders,
  Wards,
  Beds,
  Admissions,
  InventoryItems,
  StockMovements,
  PayrollEntries,
  InsuranceClaims,
  TelemedicineSessions,
  StaffShifts,
  LeaveRequests,
  SurgeryCases,
  BloodBankUnits,
  MedicalEquipment,
} from './admin/pages/ResourcePages'
import Analytics from './admin/pages/Analytics'
import Notifications from './admin/pages/Notifications'
import WebsiteManagement from './admin/pages/WebsiteManagement'
import Settings from './admin/pages/Settings'
import WalletManagement from './admin/pages/WalletManagement'
import NotFound from './components/layout/NotFound'
import ScrollManager from './components/layout/ScrollManager'
import { useAdminAuth } from './admin/hooks/useAdminAuth'
import { SiteContentProvider } from './contexts/SiteContentProvider'

const ProtectedRoute = ({ allowedRoles, children }) => {
  const { isAuthenticated, isAdmin, loading, hasRole } = useAdminAuth()
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-[#082B3B]">
        <div className="text-center">
          <div className="w-8 h-8 border-4 border-[#003B3D] border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-gray-600 dark:text-gray-300 text-sm">Loading admin dashboard...</p>
        </div>
      </div>
    )
  }
  if (!isAuthenticated || !isAdmin) return <Navigate to="/admin/login" replace />
  if (allowedRoles && !hasRole(allowedRoles)) {
    return <Navigate to="/admin/dashboard" replace />
  }
  return children || <Outlet />
}

export default function App() {
  return (
    <BrowserRouter>
      <ScrollManager />
      <SiteContentProvider>
      <Routes>
        <Route element={<MainLayout />}>
          <Route path="/" element={<Home />} />
          <Route path="/about" element={<About />} />
          <Route path="/doctors" element={<Doctors />} />
          <Route path="/departments" element={<Departments />} />
          <Route path="/services" element={<Services />} />
          <Route path="/facilities" element={<Facilities />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/book-appointment" element={<BookAppointment />} />
          <Route path="/wallet/top-up" element={<WalletTopUp />} />
          <Route path="/wallet/payment-callback" element={<WalletPaymentCallback />} />
          <Route path="/portal/*" element={<PatientPortal />} />
          <Route path="/telemedicine/:sessionId" element={<TelemedicineVisit />} />
        </Route>

        <Route path="/admin/login" element={<AdminLogin />} />
        <Route path="/admin/6449y473t87447885384hhfbvy3rgy5y5y74/register" element={<AdminRegister />} />
        <Route path="/login" element={<Navigate to="/portal" replace />} />

        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<Navigate to="/admin/dashboard" replace />} />
          <Route element={<ProtectedRoute />}>
            <Route path="dashboard" element={<Dashboard />} />
            <Route path="appointments" element={
              <ProtectedRoute allowedRoles={['super_administrator', 'hospital_administrator', 'doctor', 'receptionist', 'accountant', 'staff']}>
                <Appointments />
              </ProtectedRoute>
            } />
            <Route path="patients" element={
              <ProtectedRoute allowedRoles={['super_administrator', 'hospital_administrator', 'doctor', 'receptionist', 'accountant', 'staff']}>
                <Patients />
              </ProtectedRoute>
            } />
            <Route path="doctors" element={
              <ProtectedRoute allowedRoles={['super_administrator', 'hospital_administrator']}>
                <AdminDoctors />
              </ProtectedRoute>
            } />
            <Route path="departments" element={
              <ProtectedRoute allowedRoles={['super_administrator', 'hospital_administrator']}>
                <AdminDepartments />
              </ProtectedRoute>
            } />
            <Route path="staff" element={
              <ProtectedRoute allowedRoles={['super_administrator', 'hospital_administrator']}>
                <Staff />
              </ProtectedRoute>
            } />
            <Route path="services" element={
              <ProtectedRoute allowedRoles={['super_administrator', 'hospital_administrator', 'accountant']}>
                <AdminServices />
              </ProtectedRoute>
            } />
            <Route path="facilities" element={
              <ProtectedRoute allowedRoles={['super_administrator', 'hospital_administrator']}>
                <AdminFacilities />
              </ProtectedRoute>
            } />
            <Route path="billing" element={
              <ProtectedRoute allowedRoles={['super_administrator', 'hospital_administrator', 'accountant']}>
                <Billing />
              </ProtectedRoute>
            } />
            <Route path="wallet" element={
              <ProtectedRoute allowedRoles={['super_administrator', 'hospital_administrator', 'accountant']}>
                <WalletManagement />
              </ProtectedRoute>
            } />
            <Route path="emr" element={<ProtectedRoute allowedRoles={['super_administrator', 'hospital_administrator']}><Encounters /></ProtectedRoute>} />
            <Route path="pharmacy" element={<ProtectedRoute allowedRoles={['super_administrator', 'hospital_administrator']}><Prescriptions /></ProtectedRoute>} />
            <Route path="laboratory" element={<ProtectedRoute allowedRoles={['super_administrator', 'hospital_administrator']}><LabOrders /></ProtectedRoute>} />
            <Route path="radiology" element={<ProtectedRoute allowedRoles={['super_administrator', 'hospital_administrator']}><RadiologyOrders /></ProtectedRoute>} />
            <Route path="wards" element={<ProtectedRoute allowedRoles={['super_administrator', 'hospital_administrator']}><Wards /></ProtectedRoute>} />
            <Route path="beds" element={<ProtectedRoute allowedRoles={['super_administrator', 'hospital_administrator']}><Beds /></ProtectedRoute>} />
            <Route path="admissions" element={<ProtectedRoute allowedRoles={['super_administrator', 'hospital_administrator']}><Admissions /></ProtectedRoute>} />
            <Route path="inventory" element={<ProtectedRoute allowedRoles={['super_administrator', 'hospital_administrator']}><InventoryItems /></ProtectedRoute>} />
            <Route path="stock-movements" element={<ProtectedRoute allowedRoles={['super_administrator', 'hospital_administrator']}><StockMovements /></ProtectedRoute>} />
            <Route path="payroll" element={<ProtectedRoute allowedRoles={['super_administrator', 'hospital_administrator']}><PayrollEntries /></ProtectedRoute>} />
            <Route path="insurance-claims" element={<ProtectedRoute allowedRoles={['super_administrator', 'hospital_administrator']}><InsuranceClaims /></ProtectedRoute>} />
            <Route path="telemedicine" element={<ProtectedRoute allowedRoles={['super_administrator', 'hospital_administrator']}><TelemedicineSessions /></ProtectedRoute>} />
            <Route path="staff-rosters" element={<ProtectedRoute allowedRoles={['super_administrator', 'hospital_administrator']}><StaffShifts /></ProtectedRoute>} />
            <Route path="leave" element={<ProtectedRoute allowedRoles={['super_administrator', 'hospital_administrator']}><LeaveRequests /></ProtectedRoute>} />
            <Route path="theatre" element={<ProtectedRoute allowedRoles={['super_administrator', 'hospital_administrator']}><SurgeryCases /></ProtectedRoute>} />
            <Route path="blood-bank" element={<ProtectedRoute allowedRoles={['super_administrator', 'hospital_administrator']}><BloodBankUnits /></ProtectedRoute>} />
            <Route path="equipment" element={<ProtectedRoute allowedRoles={['super_administrator', 'hospital_administrator']}><MedicalEquipment /></ProtectedRoute>} />
            <Route path="analytics" element={
              <ProtectedRoute allowedRoles={['super_administrator', 'hospital_administrator', 'accountant']}>
                <Analytics />
              </ProtectedRoute>
            } />
            <Route path="notifications" element={<Notifications />} />
            <Route path="website" element={
              <ProtectedRoute allowedRoles={['super_administrator', 'hospital_administrator']}>
                <WebsiteManagement />
              </ProtectedRoute>
            } />
            <Route path="settings" element={<Settings />} />
          </Route>
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
      </SiteContentProvider>
    </BrowserRouter>
  )
}
