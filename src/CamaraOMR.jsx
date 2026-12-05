import React, { useRef, useState, useEffect } from 'react';
import { Camera, X, RotateCcw, Check } from 'lucide-react';

export default function CamaraOMR({
  tituloPrueba,
  onCapturarImagen,
  onCerrar,
  puedeEscanear = true
}) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const capturandoRef = useRef(false);

  const [errorCamara, setErrorCamara] = useState('');
  const [fotoPrevia, setFotoPrevia] = useState(null);
  const [archivoCapturado, setArchivoCapturado] = useState(null);

  useEffect(() => {
    let activo = true;
    let streamLocal = null;

    const arrancar = async () => {
      if (!puedeEscanear) {
        setErrorCamara('Tu perfil no tiene permisos para escanear hojas.');
        return;
      }

      setErrorCamara('');
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false
        });

        if (!activo) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamLocal = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch {
        if (activo) {
          setErrorCamara('No se pudo acceder a la cámara. Revisa los permisos de cámara.');
        }
      }
    };

    arrancar();

    return () => {
      activo = false;
      if (streamLocal) {
        streamLocal.getTracks().forEach((t) => t.stop());
      }
    };
  }, [puedeEscanear]);

  const detenerCamara = () => {
    const stream = videoRef.current?.srcObject;
    if (stream && typeof stream.getTracks === 'function') {
      stream.getTracks().forEach((track) => track.stop());
    }
  };

  const cerrarComponente = () => {
    capturandoRef.current = false;
    setFotoPrevia(null);
    setArchivoCapturado(null);
    detenerCamara();
    if (typeof onCerrar === 'function') onCerrar();
  };

  const tomarCaptura = () => {
    if (!puedeEscanear || capturandoRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !video.videoWidth || !video.videoHeight) return;

    capturandoRef.current = true;
    const vw = video.videoWidth;
    const vh = video.videoHeight;

    canvas.width = vw;
    canvas.height = vh;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, vw, vh);

    canvas.toBlob(
      (blob) => {
        capturandoRef.current = false;
        if (!blob) return;
        const file = new File([blob], `captura_omr_${Date.now()}.jpg`, { type: 'image/jpeg' });
        const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
        setArchivoCapturado(file);
        setFotoPrevia(dataUrl);
      },
      'image/jpeg',
      0.92
    );
  };

  const confirmarYProcesar = () => {
    if (!puedeEscanear || !archivoCapturado) return;
    detenerCamara();
    if (typeof onCapturarImagen === 'function') {
      onCapturarImagen(archivoCapturado);
    }
  };

  const repetirFoto = () => {
    capturandoRef.current = false;
    setFotoPrevia(null);
    setArchivoCapturado(null);
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: '#0f172a',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        fontFamily: 'system-ui, -apple-system, sans-serif'
      }}
    >
      <div
        style={{
          background: '#0f172a',
          color: '#ffffff',
          padding: '12px 18px',
          borderBottom: '1px solid #1e293b',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px'
        }}
      >
        <button
          type="button"
          onClick={cerrarComponente}
          style={{
            background: '#1e293b',
            border: 'none',
            borderRadius: '8px',
            color: '#ffffff',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            fontWeight: '700',
            fontSize: '13.5px',
            padding: '7px 12px'
          }}
        >
          <X size={18} /> Cerrar
        </button>

        <div style={{ fontWeight: '700', fontSize: '14px', color: '#e2e8f0' }}>
          {tituloPrueba || 'Captura de Hoja OMR'}
        </div>

        <div style={{ width: '80px' }} />
      </div>

      <div
        style={{
          position: 'relative',
          flex: 1,
          minHeight: 0,
          overflow: 'hidden',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#000000'
        }}
      >
        {errorCamara ? (
          <div style={{ color: '#ffffff', padding: '24px', textAlign: 'center', maxWidth: '380px' }}>
            <p style={{ fontSize: '14px', lineHeight: 1.5 }}>{errorCamara}</p>
            <button
              type="button"
              onClick={cerrarComponente}
              style={{
                marginTop: '12px',
                background: '#2563eb',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                padding: '10px 18px',
                fontWeight: '700',
                cursor: 'pointer'
              }}
            >
              Volver
            </button>
          </div>
        ) : fotoPrevia ? (
          <img
            src={fotoPrevia}
            alt="Vista previa de captura"
            style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
          />
        ) : (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
          />
        )}
      </div>

      <div
        style={{
          background: '#0f172a',
          padding: '14px 18px',
          borderTop: '1px solid #1e293b',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '14px'
        }}
      >
        {!fotoPrevia ? (
          <button
            type="button"
            onClick={tomarCaptura}
            disabled={Boolean(errorCamara) || !puedeEscanear}
            style={{
              background: '#2563eb',
              color: '#ffffff',
              border: 'none',
              borderRadius: '10px',
              padding: '11px 22px',
              fontWeight: '700',
              fontSize: '14px',
              cursor: errorCamara || !puedeEscanear ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}
          >
            <Camera size={18} /> Capturar Hoja
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={repetirFoto}
              style={{
                background: '#334155',
                color: '#ffffff',
                border: 'none',
                borderRadius: '10px',
                padding: '11px 18px',
                fontWeight: '700',
                fontSize: '13.5px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <RotateCcw size={17} /> Repetir
            </button>

            <button
              type="button"
              onClick={confirmarYProcesar}
              style={{
                background: '#16a34a',
                color: '#ffffff',
                border: 'none',
                borderRadius: '10px',
                padding: '11px 22px',
                fontWeight: '700',
                fontSize: '14px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <Check size={18} /> Procesar Captura
            </button>
          </>
        )}
      </div>

      <canvas ref={canvasRef} style={{ display: 'none' }} />
    </div>
  );
}