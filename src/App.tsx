import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { FullScreenLoader } from '@/components/ui';
import { AssistantPage } from '@/features/assistant/AssistantPage';
import { GuestRoute, ProtectedRoute } from '@/features/auth/RouteGuards';
import { LoginPage } from '@/features/auth/LoginPage';
import { RegisterPage } from '@/features/auth/RegisterPage';
import { GroupDetailPage } from '@/features/groups/GroupDetailPage';
import { GroupsListPage } from '@/features/groups/GroupsListPage';
import { JoinByInvitePage } from '@/features/groups/JoinByInvitePage';
import { NoteDetailPage } from '@/features/notes/NoteDetailPage';
import { NoteFormPage } from '@/features/notes/NoteFormPage';
import { NotesListPage } from '@/features/notes/NotesListPage';
import { ProfilePage } from '@/features/profile/ProfilePage';

// Tasarım sistemi önizlemesi yalnızca geliştirme ortamında yüklenir.
const DesignSystemPage = import.meta.env.DEV
  ? lazy(() => import('@/pages/DesignSystemPage').then((m) => ({ default: m.DesignSystemPage })))
  : null;

export default function App() {
  return (
    <Routes>
      <Route element={<GuestRoute />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/notes" element={<NotesListPage />} />
          <Route path="/notes/new" element={<NoteFormPage />} />
          <Route path="/notes/:pageId" element={<NoteDetailPage />} />
          <Route path="/notes/:pageId/edit" element={<NoteFormPage />} />

          <Route path="/groups" element={<GroupsListPage />} />
          <Route path="/groups/join" element={<JoinByInvitePage />} />
          <Route path="/groups/:groupId" element={<GroupDetailPage />} />
          <Route path="/groups/:groupId/pages/:pageId/edit" element={<NoteFormPage />} />

          <Route path="/assistant" element={<AssistantPage />} />
          <Route path="/assistant/:conversationId" element={<AssistantPage />} />

          <Route path="/profile" element={<ProfilePage />} />
        </Route>
      </Route>

      {DesignSystemPage && (
        <Route
          path="/design"
          element={
            <Suspense fallback={<FullScreenLoader />}>
              <DesignSystemPage />
            </Suspense>
          }
        />
      )}

      <Route path="/" element={<Navigate to="/notes" replace />} />
      <Route path="*" element={<Navigate to="/notes" replace />} />
    </Routes>
  );
}
