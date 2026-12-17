import { describe, expect, it } from 'vitest';
import { sanitizeImageUrl } from '../domain/imageUtils';
import { hashPassword, verifyPassword } from '../domain/security';

describe('Security & XSS Sanitizers', () => {
  it('bloqueia esquemas perigosos (javascript:, data:text/html, data:image/svg+xml)', () => {
    expect(sanitizeImageUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeImageUrl('JAVASCRIPT:alert(document.cookie)')).toBeNull();
    expect(sanitizeImageUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(sanitizeImageUrl('data:image/svg+xml;base64,PHN2Zy8+')).toBeNull();
    expect(sanitizeImageUrl('http://insecure.example.com/a.png')).toBeNull();
    expect(sanitizeImageUrl('./teams/../../etc/passwd')).toBeNull();
  });

  it('permite apenas logos vetoriais locais ./teams/*.svg, HTTPS e Data URLs rasterizados', () => {
    expect(sanitizeImageUrl('./teams/ferrari.svg')).toBe('./teams/ferrari.svg');
    expect(sanitizeImageUrl('https://cdn.example.com/avatar.webp')).toBe(
      'https://cdn.example.com/avatar.webp'
    );
    expect(sanitizeImageUrl('data:image/webp;base64,UklGRh4AAABXRUJQ')).toBe(
      'data:image/webp;base64,UklGRh4AAABXRUJQ'
    );
  });

  it('valida hash SHA-256 de senha corretamente', async () => {
    const h = await hashPassword('MinhaSenhaForte123');
    expect(await verifyPassword('MinhaSenhaForte123', h)).toBe(true);
    expect(await verifyPassword('outraSenha', h)).toBe(false);
  });
});
