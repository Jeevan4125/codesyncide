import React from 'react';
import LegalPageLayout, { Section } from './Legalpagelayout';

const TermsOfService: React.FC = () => {
  return (
    <LegalPageLayout
      title="Terms of Service"
      subtitle="Last updated: July 2026"
      intro={`By accessing or using Collaborative Cloud IDE ("the App"), you agree to these Terms.`}
    >
      <Section title="1. Use of the App">
        <p>
          You must be at least 13 years old to use this App. You are responsible for
          maintaining the confidentiality of your account credentials and for all activity
          under your account.
        </p>
      </Section>

      <Section title="2. Acceptable Use">
        <p>You agree not to:</p>
        <ul className="list-disc list-inside space-y-1 ml-1">
          <li>Use the App for illegal purposes or to distribute malware.</li>
          <li>Attempt to reverse-engineer, disrupt, or gain unauthorized access to the App's infrastructure.</li>
          <li>Upload content that infringes on others' intellectual property rights.</li>
        </ul>
      </Section>

      <Section title="3. Your Content">
        <p>
          You retain full ownership of the code and content you create or upload. By using
          collaboration features, you grant collaborators you invite the ability to view and
          edit shared workspaces.
        </p>
      </Section>

      <Section title="4. Service Availability">
        <p>
          We aim for high availability but do not guarantee uninterrupted service. Scheduled
          maintenance or unforeseen outages may occasionally affect access.
        </p>
      </Section>

      <Section title="5. Termination">
        <p>
          We reserve the right to suspend or terminate accounts that violate these Terms or
          engage in abusive behavior toward the platform or other users.
        </p>
      </Section>

      <Section title="6. Limitation of Liability">
        <p>
          The App is provided "as is" without warranties of any kind. We are not liable for
          any loss of data, revenue, or indirect damages arising from use of the App, to the
          fullest extent permitted by law.
        </p>
      </Section>

      <Section title="7. Changes to Terms">
        <p>
          We may revise these Terms from time to time. Continued use after changes
          constitutes acceptance of the updated Terms.
        </p>
      </Section>
    </LegalPageLayout>
  );
};

export default TermsOfService;