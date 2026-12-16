import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { test } from 'node:test';
import { hashPasswordServer, verifyPasswordServer } from '../../server/authRoutes.ts';
import {
  getSmtpConfig,
  getSmtpPublicInfo,
  isSmtpConfigured,
  maskEmailAddress,
  renderBrandedEmail,
  sanitizeEmailCtaUrl,
} from '../../server/mailer.ts';

test('hashPasswordServer and verifyPasswordServer validate PBKDF2-SHA256 passwords', () => {
  const hash = hashPasswordServer('MonSuperMotDePasse#2026');
  assert.ok(hash.startsWith('pbkdf2_sha256$120000$'));

  const ok = verifyPasswordServer('MonSuperMotDePasse#2026', hash);
  assert.equal(ok.ok, true);
  assert.equal(ok.needsUpgrade, false);

  const wrong = verifyPasswordServer('MauvaisMotDePasse', hash);
  assert.equal(wrong.ok, false);
});

test('verifyPasswordServer accepts legacy wemantche:: SHA-256 hashes and flags upgrade', () => {
  const legacyHash = crypto.createHash('sha256').update('wemantche::LegacyPass99').digest('hex');
  const res = verifyPasswordServer('LegacyPass99', legacyHash);
  assert.equal(res.ok, true);
  assert.equal(res.needsUpgrade, true);

  const bad = verifyPasswordServer('WrongPass', legacyHash);
  assert.equal(bad.ok, false);
});

test('renderBrandedEmail escapes XSS and blocks unsafe CTA schemes', () => {
  const rendered = renderBrandedEmail({
    heading: '<script>alert(1)</script> Bienvenue',
    greeting: 'Bonjour <b>Client</b>',
    paragraphs: ['Ligne 1 <img src=x onerror=alert(1)>'],
    codeBox: { code: '123456', caption: 'Expire <soon>' },
    ctaLabel: 'Cliquer',
    ctaUrl: 'javascript:alert(1)',
  });

  assert.equal(rendered.html.includes('<script>'), false);
  assert.equal(rendered.html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'), true);
  assert.equal(rendered.html.includes('javascript:alert(1)'), false);
  assert.equal(rendered.html.includes('123456'), true);
});

test('sanitizeEmailCtaUrl allows https and relative paths and rejects javascript/data URLs', () => {
  assert.equal(sanitizeEmailCtaUrl('/espace-client', 'https://wemantche.com'), 'https://wemantche.com/espace-client');
  assert.equal(sanitizeEmailCtaUrl('https://wemantche.com/catalogue', 'https://wemantche.com'), 'https://wemantche.com/catalogue');
  assert.equal(sanitizeEmailCtaUrl('javascript:alert(1)', 'https://wemantche.com'), '');
  assert.equal(sanitizeEmailCtaUrl('data:text/html,hi', 'https://wemantche.com'), '');
});

test('maskEmailAddress obscures local part while keeping domain readable', () => {
  assert.equal(maskEmailAddress('client.test@gmail.com'), 'cl•••••••••@gmail.com');
  assert.equal(maskEmailAddress('ab@wemantche.com'), 'ab••@wemantche.com');
});

test('getSmtpPublicInfo exposes mail.wemantche.com port 465 defaults without exposing secrets', () => {
  const info = getSmtpPublicInfo();
  assert.equal(info.host, process.env.SMTP_HOST || 'mail.wemantche.com');
  assert.equal(info.port, Number(process.env.SMTP_PORT || 465));
  assert.equal(info.secure, true);
  assert.equal(info.imapPort, 993);
  assert.equal(info.pop3Port, 995);
  assert.equal('pass' in (info as any), false);
});

test('getSmtpConfig supports SMTP_PASSWORD with fallback to SMTP_PASS', () => {
  const prevPwd = process.env.SMTP_PASSWORD;
  const prevPass = process.env.SMTP_PASS;
  try {
    delete process.env.SMTP_PASSWORD;
    delete process.env.SMTP_PASS;
    assert.equal(isSmtpConfigured(), false);

    process.env.SMTP_PASS = 'legacy-secret';
    assert.equal(getSmtpConfig().pass, 'legacy-secret');
    assert.equal(isSmtpConfigured(), true);

    process.env.SMTP_PASSWORD = 'primary-secret';
    assert.equal(getSmtpConfig().pass, 'primary-secret');
    assert.equal(isSmtpConfigured(), true);
  } finally {
    if (prevPwd === undefined) delete process.env.SMTP_PASSWORD;
    else process.env.SMTP_PASSWORD = prevPwd;
    if (prevPass === undefined) delete process.env.SMTP_PASS;
    else process.env.SMTP_PASS = prevPass;
  }
});
