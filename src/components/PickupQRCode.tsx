import { useMemo } from 'react';
import QRCode from 'qrcode';

interface PickupQRCodeProps {
  orderId: string;
  size?: number;
}

export function PickupQRCode({ orderId, size = 156 }: PickupQRCodeProps) {
  const { viewBoxSize, pathData } = useMemo(() => {
    const value = (orderId || 'PCC-ORDER').trim();
    const qr = QRCode.create(value, { errorCorrectionLevel: 'M' });
    const moduleCount = qr.modules.size;
    const quietZone = 2;
    const totalSize = moduleCount + quietZone * 2;
    const segments: string[] = [];

    for (let y = 0; y < moduleCount; y++) {
      for (let x = 0; x < moduleCount; x++) {
        if (qr.modules.get(x, y)) {
          segments.push(`M${x + quietZone} ${y + quietZone}h1v1h-1z`);
        }
      }
    }

    return {
      viewBoxSize: totalSize,
      pathData: segments.join(''),
    };
  }, [orderId]);

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}
      shapeRendering="crispEdges"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={`Pickup QR Code for Order ${orderId}`}
    >
      <rect width={viewBoxSize} height={viewBoxSize} fill="#FFFFFF" />
      <path d={pathData} fill="#14532D" />
    </svg>
  );
}
