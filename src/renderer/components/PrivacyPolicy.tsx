import React from 'react';
import LegalPageLayout, { Section } from './Legalpagelayout';

const PrivacyPolicy: React.FC = () => {
  return (
    <LegalPageLayout
      title="Privacy Policy"
      subtitle="Last updated: July 2026"
      intro={`Collaborative Cloud IDE ("we," "us," "the App") respects your privacy. This policy explains what information we collect, how we use it, and your choices.`}
    >
      <Section title="1. Information We Collect">
        <p>
          <span className="text-primary font-medium">Account information:</span> name, email
          address, and password (encrypted) when you sign up.
        </p>
        <p>
          <span className="text-primary font-medium">Workspace data:</span> code files,
          project structure, and edit history you create or upload, so we can sync and
          display your work across sessions.
        </p>
        <p>
          <span className="text-primary font-medium">Usage data:</span> general app usage
          patterns (features used, session length) to improve the product.
        </p>
        <p>
          <span className="text-primary font-medium">Device information:</span> OS, app
          version, and crash logs for debugging.
        </p>
      </Section>

      <Section title="2. How We Use Information">
        <p>To provide core functionality: real-time collaboration, cloud sync, and AI-assisted coding features.</p>
        <p>To maintain and improve app performance and reliability.</p>
        <p>To communicate important account or security updates.</p>
        <p>We do not sell your personal data or code to third parties.</p>
      </Section>

      <Section title="3. Data Storage & Security">
        <p>
          Your data is encrypted in transit and at rest. Workspace data is stored on secure
          cloud infrastructure and is accessible only to your account and collaborators you
          explicitly invite.
        </p>
      </Section>

      <Section title="4. Data Sharing">
        <p>
          We may share data with service providers strictly to operate the app (e.g.,
          hosting, authentication), under confidentiality obligations. We do not share your
          code or personal data for advertising purposes.
        </p>
      </Section>

      <Section title="5. Your Rights">
        <p>
          You may request access to, correction of, or deletion of your account and
          associated data at any time from within the app or by contacting support.
        </p>
      </Section>

      <Section title="6. Children's Privacy">
        <p>This app is not intended for users under 13 years of age.</p>
      </Section>

      <Section title="7. Changes to This Policy">
        <p>
          We may update this policy periodically. Continued use of the app after changes
          constitutes acceptance.
        </p>
      </Section>
    </LegalPageLayout>
  );
};

export default PrivacyPolicy;