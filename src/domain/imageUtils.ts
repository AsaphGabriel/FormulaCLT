const ALLOWED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
export const MAX_UPLOAD_FILE_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_DATA_URL_LENGTH = 120_000; // ~90 KB binarios

/**
 * Comprime e redimensiona uma imagem enviada pelo usuario (foto de piloto ou logo de equipe)
 * para um Data URL leve (WebP/JPEG max 256px, <= 120 KB). Rejeita SVG e arquivos > 2 MB.
 */
export async function compressImageToDataUrl(
  file: File,
  maxDimension = 256,
  quality = 0.82
): Promise<string> {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    throw new Error('Formato inválido. Envie apenas PNG, JPG ou WEBP.');
  }
  if (file.size > MAX_UPLOAD_FILE_BYTES) {
    throw new Error('A imagem deve ter no máximo 2 MB.');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Falha ao ler arquivo de imagem.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Arquivo de imagem corrompido ou não suportado.'));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas indisponível neste navegador.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const mime = file.type === 'image/png' ? 'image/webp' : 'image/jpeg';

        // Garante que o Data URL final respeita o teto de tamanho do banco
        let dataUrl = canvas.toDataURL(mime, quality);
        if (dataUrl.length > MAX_DATA_URL_LENGTH) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.68);
        }
        if (dataUrl.length > MAX_DATA_URL_LENGTH) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.5);
        }
        if (dataUrl.length > MAX_DATA_URL_LENGTH) {
          reject(new Error('Imagem muito densa mesmo após compressão. Tente outra foto menor.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function getDriverInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/**
 * Sanitiza URLs de imagem contra esquemas perigosos (javascript:, data:text/html, data:image/svg+xml).
 * Permite apenas caminhos relativos ./teams/..., HTTPS e Data URLs rasterizados (webp/jpeg/png).
 */
export function sanitizeImageUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (/^\.\/teams\/[a-z0-9_-]+\.svg$/i.test(trimmed)) return trimmed;
  if (/^https:\/\//i.test(trimmed)) return trimmed;
  if (/^data:image\/(webp|jpeg|jpg|png);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) return trimmed;
  return null;
}

export function isValidRasterDataUrl(url: string): boolean {
  return (
    url.length <= MAX_DATA_URL_LENGTH &&
    /^data:image\/(webp|jpeg|jpg|png);base64,[A-Za-z0-9+/=]+$/i.test(url.trim())
  );
}
