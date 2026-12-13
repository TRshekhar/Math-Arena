import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

// A QR code for a link, drawn in the browser. `label` is what a screen reader hears.
export default function QrCode({ value, label, size = 208 }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(value, { margin: 1, width: size * 2, color: { dark: '#0F172A', light: '#FFFFFF' }, errorCorrectionLevel: 'M' })
      .then((data) => alive && setUrl(data))
      .catch(() => alive && setUrl(''));
    return () => { alive = false; };
  }, [value, size]);
  return url ? (
    <img src={url} alt={label} width={size} height={size} className="block rounded-sm bg-white" />
  ) : (
    <div style={{ width: size, height: size }} className="rounded-sm bg-alt" aria-hidden="true" />
  );
}
