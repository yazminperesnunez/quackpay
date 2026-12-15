'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import Icon from './Icon';

/**
 * Guardar una imagen (un QR) en el celular, también en iPhone.
 * En iPhone, Safari y los navegadores dentro de WhatsApp/Instagram ignoran <a download> con imágenes generadas,
 * así que primero usamos la hoja de compartir del sistema con el archivo (trae «Guardar imagen» → Fotos).
 * Si no hay hoja de compartir con archivos, en computadora/Android se descarga; en iPhone mostramos la imagen
 * en grande para mantenerla presionada y elegir «Guardar en Fotos».
 */
export default function SaveImageButton({ src, filename, label = 'Guardar imagen', className = 'btn secondary', style }: {
  src: string; filename: string; label?: string; className?: string; style?: CSSProperties;
}) {
  const [manual, setManual] = useState(false);
  const [file, setFile] = useState<File | null>(null);

  // El archivo se prepara antes del toque: Safari solo abre la hoja de compartir si se llama justo al tocar.
  useEffect(() => {
    let alive = true;
    fetch(src).then((r) => r.blob())
      .then((b) => { if (alive) setFile(new File([b], filename, { type: b.type || 'image/png' })); })
      .catch(() => { if (alive) setFile(null); });
    return () => { alive = false; };
  }, [src, filename]);

  function save() {
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (file && nav.share && nav.canShare?.({ files: [file] })) {
      nav.share({ files: [file], title: filename }).catch((e: Error) => { if (e.name !== 'AbortError') setManual(true); });
      return;
    }
    if (ios || !file) { setManual(true); return; }
    const url = URL.createObjectURL(file);
    const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  return (
    <>
      <button type="button" className={className} style={style} onClick={save}>
        <Icon name="share" size={16} /> {label}
      </button>
      {manual && (
        <div className="save-overlay" role="dialog" aria-modal="true" aria-label="Guardar imagen" onClick={() => setManual(false)}>
          <div className="save-sheet" onClick={(e) => e.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="Imagen para guardar" />
            <p style={{ margin: '10px 0 4px', fontWeight: 700 }}>Mantén presionada la imagen y elige «Guardar en Fotos».</p>
            <p className="small muted" style={{ margin: 0 }}>Si estás dentro de WhatsApp, también puedes abrir esta página en Safari.</p>
            <button type="button" className="btn ghost" onClick={() => setManual(false)} style={{ marginTop: 8 }}>Listo</button>
          </div>
        </div>
      )}
    </>
  );
}
