const FALLBACK_EVENT_IMAGE =
  'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?q=80&w=1000&auto=format&fit=crop';

/**
 * Injects lightweight Cloudinary delivery transformations (f_auto,q_auto,w_800,c_limit)
 * into raw upload URLs so Android/mobile browsers download compact optimized images.
 */
function optimizeCloudinaryUrl(url: string): string {
  if (!url.includes('res.cloudinary.com/') || !url.includes('/image/upload/')) {
    return url;
  }
  const marker = '/image/upload/';
  const idx = url.indexOf(marker);
  if (idx === -1) return url;

  const afterUpload = url.slice(idx + marker.length);
  // Skip if a transformation segment is already present (starts with common transforms or doesn't start with v<digits>/ or public_id without comma-less version)
  const firstSegment = afterUpload.split('/')[0] || '';
  if (firstSegment.includes(',') || /^(?:w_|h_|q_|f_|c_|e_|g_)/.test(firstSegment)) {
    return url;
  }

  return `${url.slice(0, idx + marker.length)}f_auto,q_auto,w_800,c_limit/${afterUpload}`;
}

export interface CardImageProps {
  src: string;
  srcSet?: string;
  sizes?: string;
}

/**
 * Generates responsive srcset/sizes with eco compression for Cloudinary event card thumbnails.
 */
export function getCloudinaryCardImageProps(url: string): CardImageProps {
  if (!url || !url.includes('res.cloudinary.com/') || !url.includes('/image/upload/')) {
    return { src: url };
  }

  const marker = '/image/upload/';
  const idx = url.indexOf(marker);
  if (idx === -1) return { src: url };

  const prefix = url.slice(0, idx + marker.length);
  const afterUpload = url.slice(idx + marker.length);
  const slashIdx = afterUpload.indexOf('/');
  const firstSegment = slashIdx !== -1 ? afterUpload.slice(0, slashIdx) : '';
  const hasExistingTransform =
    Boolean(firstSegment) &&
    (firstSegment.includes(',') || /^(?:w_|h_|q_|f_|c_|e_|g_)/.test(firstSegment));
  const restPath = hasExistingTransform ? afterUpload.slice(slashIdx + 1) : afterUpload;

  const buildUrl = (width: number) =>
    `${prefix}f_auto,q_auto:eco,w_${width},c_limit/${restPath}`;

  return {
    src: buildUrl(540),
    srcSet: `${buildUrl(360)} 360w, ${buildUrl(540)} 540w, ${buildUrl(800)} 800w`,
    sizes: '(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 320px',
  };
}

/**
 * Resolves relative backend upload paths, Cloudinary URLs, and data URLs
 * into a displayable, mobile-optimized image URL.
 */
export const getProcessedImageUrl = (picturePath?: string | null): string => {
  if (!picturePath || !picturePath.trim()) {
    return FALLBACK_EVENT_IMAGE;
  }

  const trimmed = picturePath.trim();
  if (trimmed.startsWith('data:')) {
    return trimmed;
  }

  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return optimizeCloudinaryUrl(trimmed);
  }

  const apiUrl = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/$/, '');
  if (!apiUrl) {
    return FALLBACK_EVENT_IMAGE;
  }

  return `${apiUrl}/${trimmed.replace(/^\//, '')}`;
};
