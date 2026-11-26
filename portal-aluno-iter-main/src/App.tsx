import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/hooks/useAuth";
import ProtectedRoute from "@/components/ProtectedRoute";
import ErrorBoundary from "@/components/ErrorBoundary";

import Index from "./pages/Index";
import LoginPage from "./pages/LoginPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import StudentLayout from "./layouts/StudentLayout";
import DashboardPage from "./pages/DashboardPage";
import PaymentsPage from "./pages/PaymentsPage";
import EnrollmentPage from "./features/student/enrollment/EnrollmentPage";
import CurriculumPage from "./features/student/curriculum/CurriculumPage";
import TeachersPage from "./features/student/teachers/TeachersPage";
import DocumentsPage from "./features/student/documents/DocumentsPage";
import ProfilePage from "./features/student/profile/ProfilePage";
import AdminRoute from "@/components/AdminRoute";
import AdminLayout from "@/layouts/AdminLayout";
import AdminDashboardPage from "@/features/admin/dashboard/AdminDashboardPage";
import EnrollmentsListPage from "@/features/admin/enrollments/EnrollmentsListPage";
import EnrollmentDetailsPage from "@/features/admin/enrollments/EnrollmentDetailsPage";
import InstallmentsPage from "@/features/admin/financial/InstallmentsPage";
import FinancialReportsPage from "@/features/admin/financial/FinancialReportsPage";
import PaymentHistoryPage from "@/features/admin/financial/PaymentHistoryPage";
import CoursesPage from "@/features/admin/courses/CoursesPage";
import DisciplinesPage from "@/features/admin/disciplines/DisciplinesPage";
import TeachersAdminPage from "@/features/admin/teachers/TeachersAdminPage";
import UsersPage from "@/features/admin/users/UsersPage";
import ApplicationsPage from "@/features/admin/applications/ApplicationsPage";
import AcademicProgressPage from "@/features/admin/progress/AcademicProgressPage";
import CourseDisciplinesPage from "@/features/admin/courses/CourseDisciplinesPage";
import TeacherDisciplinesPage from "@/features/admin/teachers/TeacherDisciplinesPage";
import AnnouncementsPage from "@/features/admin/announcements/AnnouncementsPage";
import AdminDocumentsPage from "@/features/admin/documents/AdminDocumentsPage";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route
              path="/aluno"
              element={
                <ProtectedRoute>
                  <ErrorBoundary>
                    <StudentLayout />
                  </ErrorBoundary>
                </ProtectedRoute>
              }
            >
              <Route path="dashboard" element={<DashboardPage />} />
              <Route path="matricula" element={<EnrollmentPage />} />

              <Route path="pagamentos" element={<PaymentsPage />} />
              <Route path="grade" element={<CurriculumPage />} />
              <Route path="professores" element={<TeachersPage />} />
              <Route path="documentos" element={<DocumentsPage />} />
              <Route path="perfil" element={<ProfilePage />} />
            </Route>
            <Route
              path="/admin"
              element={
                <AdminRoute>
                  <ErrorBoundary>
                    <AdminLayout />
                  </ErrorBoundary>
                </AdminRoute>
              }
            >

              <Route path="dashboard" element={<AdminDashboardPage />} />
              <Route path="enrollments" element={<EnrollmentsListPage />} />
              <Route path="enrollments/:id" element={<EnrollmentDetailsPage />} />
              <Route path="financial/installments" element={<InstallmentsPage />} />
              <Route path="financial/payments" element={<PaymentHistoryPage />} />
              <Route path="financial/reports" element={<FinancialReportsPage />} />
              <Route path="courses" element={<CoursesPage />} />
              <Route path="disciplines" element={<DisciplinesPage />} />
              <Route path="teachers" element={<TeachersAdminPage />} />
              <Route path="users" element={<UsersPage />} />
              <Route path="applications" element={<ApplicationsPage />} />
              <Route path="course-disciplines" element={<CourseDisciplinesPage />} />
              <Route path="teacher-disciplines" element={<TeacherDisciplinesPage />} />
              <Route path="progress" element={<AcademicProgressPage />} />
              <Route path="announcements" element={<AnnouncementsPage />} />
              <Route path="documents" element={<AdminDocumentsPage />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
