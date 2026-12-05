import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import jsQR from 'jsqr';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

function limpiarCanvas(canvas) {
  if (!canvas) return;
  canvas.width = 0;
  canvas.height = 0;
}

function decodificarDesdeImageData(imgData, w, h) {
  const code = jsQR(imgData.data, w, h, { inversionAttempts: 'attemptBoth' });
  if (code && code.data) {
    try {
      const parsed = JSON.parse(code.data);
      return {
        r: parsed.r || parsed.rut || 'Sin RUT',
        n: parsed.n || parsed.nombre || 'Estudiante',
        c: parsed.c || parsed.curso || '',
        e: parsed.e || '',
        p: Number(parsed.p || 1),
        tp: Number(parsed.tp || 1)
      };
    } catch {
      return { r: code.data, n: 'Estudiante QR', c: '', p: 1, tp: 1 };
    }
  }
  return null;
}

function buscarQrEnCanvas(canvas) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const { width, height } = canvas;
  if (!width || !height) return null;

  const cropX = Math.floor(width * 0.48);
  const cropY = 0;
  const cropW = Math.max(1, width - cropX);
  const cropH = Math.max(1, Math.floor(height * 0.36));
  const cropData = ctx.getImageData(cropX, cropY, cropW, cropH);

  let qrDetectado = decodificarDesdeImageData(cropData, cropW, cropH);
  if (qrDetectado) return qrDetectado;

  for (const umbral of [135, 165, 195]) {
    const binData = new ImageData(new Uint8ClampedArray(cropData.data), cropW, cropH);
    const d = binData.data;
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      const bw = lum < umbral ? 0 : 255;
      d[i] = bw;
      d[i + 1] = bw;
      d[i + 2] = bw;
    }
    qrDetectado = decodificarDesdeImageData(binData, cropW, cropH);
    if (qrDetectado) return qrDetectado;
  }

  const smallW = Math.max(60, Math.floor(cropW * 0.58));
  const smallH = Math.max(60, Math.floor(cropH * 0.58));
  const smallCanvas = document.createElement('canvas');
  smallCanvas.width = smallW;
  smallCanvas.height = smallH;
  const sCtx = smallCanvas.getContext('2d', { willReadFrequently: true });
  sCtx.drawImage(canvas, cropX, cropY, cropW, cropH, 0, 0, smallW, smallH);
  const smallData = sCtx.getImageData(0, 0, smallW, smallH);
  qrDetectado = decodificarDesdeImageData(smallData, smallW, smallH);
  limpiarCanvas(smallCanvas);
  if (qrDetectado) return qrDetectado;

  const fullData = ctx.getImageData(0, 0, width, height);
  return decodificarDesdeImageData(fullData, width, height);
}

export async function convertirPdfAImagenes(pdfFile, onProgreso = null) {
  if (!pdfFile) return [];

  const arrayBuffer = await pdfFile.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const totalPaginas = pdf.numPages;
  const archivosImagenes = [];

  try {
    for (let numPag = 1; numPag <= totalPaginas; numPag++) {
      if (typeof onProgreso === 'function') onProgreso(numPag, totalPaginas);

      const page = await pdf.getPage(numPag);
      const viewport = page.getViewport({ scale: 2.2 });

      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d', { willReadFrequently: true });
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);

      await page.render({ canvasContext: context, viewport }).promise;

      let qrDetectado = buscarQrEnCanvas(canvas);

      if (!qrDetectado) {
        for (const grados of [90, 180, 270]) {
          const rotCanvas = document.createElement('canvas');
          const esVertical = grados === 90 || grados === 270;
          rotCanvas.width = esVertical ? canvas.height : canvas.width;
          rotCanvas.height = esVertical ? canvas.width : canvas.height;
          const rCtx = rotCanvas.getContext('2d', { willReadFrequently: true });
          rCtx.translate(rotCanvas.width / 2, rotCanvas.height / 2);
          rCtx.rotate((grados * Math.PI) / 180);
          rCtx.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);

          qrDetectado = buscarQrEnCanvas(rotCanvas);
          limpiarCanvas(rotCanvas);
          if (qrDetectado) break;
        }
      }

      if (!qrDetectado) {
        const textContent = await page.getTextContent();
        const textoPagina = textContent.items.map((item) => item.str).join(' ');
        const matchEst =
          textoPagina.match(/Nombre:\s*(.+?)\s*RUT:/i) ||
          textoPagina.match(/Estudiante:\s*(.+?)\s*RUT:/i);
        const matchRut = textoPagina.match(/RUT:\s*([0-9kK.\-]+)/i);
        const matchCurso = textoPagina.match(
          /Curso:\s*([^\s].*?)(?=\s+(?:PÁGINA|INSTRUCCIONES|SECCIÓN|1\.)|$)/i
        );
        const matchPag = textoPagina.match(/Pág\.\s*(\d+)\s*\/\s*(\d+)/i);

        if (matchRut || matchEst) {
          qrDetectado = {
            r: matchRut ? matchRut[1].trim() : 'Sin RUT',
            n: matchEst ? matchEst[1].trim() : `Estudiante Pág. ${numPag}`,
            c: matchCurso ? matchCurso[1].trim() : '',
            p: matchPag ? Number(matchPag[1]) : 1,
            tp: matchPag ? Number(matchPag[2]) : 1
          };
        }
      }

      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
      page.cleanup();
      limpiarCanvas(canvas);

      if (blob) {
        const imageFile = new File([blob], `${pdfFile.name}_pag_${numPag}.jpg`, {
          type: 'image/jpeg'
        });
        imageFile.qrPreDetectado = qrDetectado;
        archivosImagenes.push(imageFile);
      }
    }
  } finally {
    await pdf.destroy();
  }

  return archivosImagenes;
}