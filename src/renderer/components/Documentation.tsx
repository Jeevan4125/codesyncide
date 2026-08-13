import React from 'react';
import LegalPageLayout, { Section } from './Legalpagelayout';

const Documentation: React.FC = () => {
  return (
    <LegalPageLayout
      title="Documentation"
      subtitle="Overview and getting started guide"
    >
      <Section title="Getting Started">
        <ol className="list-decimal list-inside space-y-1 ml-1">
          <li>Launch Collaborative Cloud IDE.</li>
          <li>Sign in, create an account, or continue as a guest.</li>
          <li>Create or open a workspace from your dashboard.</li>
        </ol>
      </Section>

      <Section title="Real-Time Collaboration">
        <p>
          Invite teammates to a workspace using their email. All connected collaborators can
          edit files simultaneously; changes sync live with cursor presence indicators.
        </p>
      </Section>

      <Section title="AI Coding Assistant">
        <p>
          Trigger inline suggestions as you type. Accept suggestions with Tab, or ask the
          assistant for refactors and explanations via the command palette.
        </p>
      </Section>

      <Section title="Integrated Terminal">
        <p>
          Open the terminal panel to run shell commands directly within your workspace
          without leaving the editor.
        </p>
      </Section>

      <Section title="Cloud Workspace Sync">
        <p>
          All changes are automatically saved and synced to the cloud, accessible from any
          device you sign into.
        </p>
      </Section>

      <Section title="Troubleshooting">
        <p><span className="text-primary font-medium">Can't sign in?</span> Check your internet connection and verify your credentials.</p>
        <p><span className="text-primary font-medium">Changes not syncing?</span> Check the "Connected" status indicator in the status bar.</p>
        <p><span className="text-primary font-medium">Need more help?</span> Contact support from the Help menu.</p>
      </Section>
    </LegalPageLayout>
  );
};

export default Documentation;