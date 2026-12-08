// src/renderer/App.tsx
import React from 'react';
import { Routes, Route } from 'react-router-dom';
import { AuthProvider } from './components/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import TitleBar from './components/TitleBar';
import WelcomeScreen from './components/WelcomeScreen';
import { IDEWorkspace } from './components/ide';
import Login from './components/Login';
import Signup from './components/Signup';
import ForgotPassword from './components/ForgotPassword';
import ResetPassword from './components/ResetPassword';
import VerifyEmail from './components/VerifyEmail';
import VerifyEmailPending from './components/VerifyEmailPending';
import PrivacyPolicy from './components/PrivacyPolicy';
import TermsOfService from './components/TermsOfService';
import Documentation from './components/Documentation';
import { AIProvider } from './modules/ai-assistant';
import { CollaborationProvider } from './modules/team-collaboration';
import { ThemeProvider } from './modules/theme-manager';
import NotificationSoundListener from './components/NotificationSoundListener';

console.log('App.tsx loaded!');

const App: React.FC = () => {
  console.log('App component rendering...');

  return (
    <ThemeProvider>
      <AuthProvider>
        <AIProvider>
          <CollaborationProvider>
            <div className="h-screen w-screen flex flex-col bg-background text-primary overflow-hidden">
              <NotificationSoundListener />
              <TitleBar />
              <div className="flex-1 overflow-hidden">
                <Routes>
                  <Route path="/" element={<WelcomeScreen />} />
                  <Route path="/login" element={<Login />} />
                  <Route path="/signup" element={<Signup />} />
                  <Route path="/forgot-password" element={<ForgotPassword />} />
                  <Route path="/reset-password" element={<ResetPassword />} />
                  <Route path="/verify-email" element={<VerifyEmail />} />
                  <Route path="/verify-email-pending" element={<VerifyEmailPending />} />
                  <Route path="/privacy" element={<PrivacyPolicy />} />
                  <Route path="/terms" element={<TermsOfService />} />
                  <Route path="/documentation" element={<Documentation />} />
                  <Route
                    path="/app"
                    element={
                      <ProtectedRoute requireVerified={false}>
                        <IDEWorkspace />
                      </ProtectedRoute>
                    }
                  />
                </Routes>
              </div>
            </div>
          </CollaborationProvider>
        </AIProvider>
      </AuthProvider>
    </ThemeProvider>
  );
};

export default App;
