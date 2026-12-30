import { beforeEach, describe, expect, it, vi } from 'vitest';

const BASE_ENV = {
  NODE_ENV: 'test',
  DATABASE_URL: 'postgres://campusx:test@localhost:5432/campusx',
  JWT_ACCESS_SECRET: 'test-secret-key-that-is-at-least-32-chars-long',
};

describe('email templates & provider routing', () => {
  beforeEach(() => {
    vi.resetModules();
    Object.assign(process.env, BASE_ENV);
    delete process.env.RESEND_API_KEY;
    process.env.SMTP_PROVIDER = 'brevo';
  });

  it('renders SIGNUP OTP template with branding, security warning, and HTML escaping', async () => {
    const { otpEmail } = await import('../src/modules/notifications/email.templates');
    const mail = otpEmail('SIGNUP', '<script>Asha</script>', '123456', 10);
    expect(mail.subject).toContain('CampusX');
    expect(mail.text).toContain('123456');
    expect(mail.text).toContain('10 minutes');
    expect(mail.text).toContain('Never share this code');
    expect(mail.html).toContain('&lt;script&gt;Asha&lt;/script&gt;');
    expect(mail.html).not.toContain('<script>Asha</script>');
  });

  it('requires RESEND_API_KEY when SMTP_PROVIDER=resend', async () => {
    process.env.SMTP_PROVIDER = 'resend';
    const { sendViaEmailProvider } = await import('../src/modules/email/email.service');
    await expect(
      sendViaEmailProvider({ to: 'a@b.com', subject: 'Test', text: '123456' }),
    ).rejects.toThrow('RESEND_API_KEY');
  });
});
