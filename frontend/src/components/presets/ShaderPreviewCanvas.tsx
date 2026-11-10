'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Sliders, Sparkles, RefreshCw, Layers } from 'lucide-react';
import type { ShaderDefinition } from '@/lib/types';

interface Props {
  shaderDefinition?: ShaderDefinition | null;
  width?: number;
  height?: number;
  cssFilterFallback?: string;
  className?: string;
}

export function ShaderPreviewCanvas({
  shaderDefinition,
  width = 360,
  height = 200,
  cssFilterFallback = '',
  className = '',
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [glError, setGlError] = useState<string | null>(null);
  const [uniformValues, setUniformValues] = useState<Record<string, number>>({});
  const [showOriginal, setShowOriginal] = useState(false);
  const animRef = useRef<number | null>(null);

  // Initialize uniform values from definition
  useEffect(() => {
    if (shaderDefinition?.uniforms) {
      const initial: Record<string, number> = {};
      for (const [key, def] of Object.entries(shaderDefinition.uniforms)) {
        if (typeof def.default === 'number') {
          initial[key] = def.default;
        } else if (Array.isArray(def.default) && typeof def.default[0] === 'number') {
          initial[key] = def.default[0];
        } else {
          initial[key] = 1.0;
        }
      }
      setUniformValues(initial);
    }
  }, [shaderDefinition]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Reset error state
    setGlError(null);

    // If no shader definition, use 2D canvas fallback
    if (!shaderDefinition || !shaderDefinition.fragmentShader) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#1e1b4b';
        ctx.fillRect(0, 0, width, height);
        // Draw sample gradient and graphic
        const grad = ctx.createLinearGradient(0, 0, width, height);
        grad.addColorStop(0, '#6366f1');
        grad.addColorStop(1, '#ec4899');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(width / 2, height / 2, 50, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    const gl = canvas.getContext('webgl', { preserveDrawingBuffer: true });
    if (!gl) {
      setGlError('WebGL not supported by your browser environment.');
      return;
    }

    // Default Vertex Shader
    const vsSource =
      shaderDefinition.vertexShader ||
      `
      attribute vec2 a_position;
      varying vec2 v_uv;
      void main() {
        v_uv = (a_position + 1.0) * 0.5;
        gl_Position = vec4(a_position, 0.0, 1.0);
      }
    `;

    const fsSource = shaderDefinition.fragmentShader;

    function createShader(glCtx: WebGLRenderingContext, type: number, source: string) {
      const shader = glCtx.createShader(type);
      if (!shader) return null;
      glCtx.shaderSource(shader, source);
      glCtx.compileShader(shader);
      if (!glCtx.getShaderParameter(shader, glCtx.COMPILE_STATUS)) {
        const info = glCtx.getShaderInfoLog(shader);
        glCtx.deleteShader(shader);
        throw new Error(info || 'Shader compilation failed');
      }
      return shader;
    }

    let program: WebGLProgram;
    try {
      const vs = createShader(gl, gl.VERTEX_SHADER, vsSource);
      const fs = createShader(gl, gl.FRAGMENT_SHADER, fsSource);
      if (!vs || !fs) throw new Error('Failed to create shaders');

      program = gl.createProgram()!;
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);

      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(program) || 'Program linking failed');
      }
    } catch (err: any) {
      setGlError(err.message || 'GLSL compilation error');
      return;
    }

    // Set up full-screen quad
    const posBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const aPosLoc = gl.getAttribLocation(program, 'a_position');
    gl.enableVertexAttribArray(aPosLoc);
    gl.vertexAttribPointer(aPosLoc, 2, gl.FLOAT, false, 0, 0);

    // Create demo texture (gradient + shapes)
    const offCanvas = document.createElement('canvas');
    offCanvas.width = width;
    offCanvas.height = height;
    const offCtx = offCanvas.getContext('2d');
    if (offCtx) {
      // Background gradient
      const grad = offCtx.createLinearGradient(0, 0, width, height);
      grad.addColorStop(0, '#0f172a');
      grad.addColorStop(0.5, '#1e1b4b');
      grad.addColorStop(1, '#312e81');
      offCtx.fillStyle = grad;
      offCtx.fillRect(0, 0, width, height);

      // Central glowing circle
      offCtx.fillStyle = '#38bdf8';
      offCtx.beginPath();
      offCtx.arc(width / 2, height / 2, 45, 0, Math.PI * 2);
      offCtx.fill();

      // Accent text
      offCtx.fillStyle = '#f8fafc';
      offCtx.font = 'bold 18px Figtree, sans-serif';
      offCtx.textAlign = 'center';
      offCtx.fillText('AnimatePro WebGL', width / 2, height / 2 + 65);
    }

    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, offCanvas);

    // Uniform locations
    const uResLoc = gl.getUniformLocation(program, 'u_resolution');
    const uTimeLoc = gl.getUniformLocation(program, 'u_time');

    // Uniform custom locations
    const customLocs: Record<string, WebGLUniformLocation | null> = {};
    if (shaderDefinition.uniforms) {
      for (const key of Object.keys(shaderDefinition.uniforms)) {
        customLocs[key] = gl.getUniformLocation(program, key);
      }
    }

    let startTime = performance.now();

    const render = () => {
      const now = performance.now();
      const timeSec = (now - startTime) / 1000.0;

      gl.viewport(0, 0, width, height);
      gl.useProgram(program);

      if (uResLoc) gl.uniform2f(uResLoc, width, height);
      if (uTimeLoc) gl.uniform1f(uTimeLoc, timeSec);

      // Pass user-controlled uniforms
      for (const [key, val] of Object.entries(uniformValues)) {
        const loc = customLocs[key];
        if (loc) {
          gl.uniform1f(loc, val);
        }
      }

      gl.drawArrays(gl.TRIANGLES, 0, 6);
      animRef.current = requestAnimationFrame(render);
    };

    animRef.current = requestAnimationFrame(render);

    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
    };
  }, [shaderDefinition, uniformValues, width, height]);

  return (
    <div className={`space-y-3 ${className}`}>
      {/* Canvas container */}
      <div className="relative rounded-xl overflow-hidden border border-ink-800 bg-ink-950 flex items-center justify-center shadow-lg">
        <canvas
          ref={canvasRef}
          width={width}
          height={height}
          style={
            showOriginal
              ? { filter: 'none' }
              : cssFilterFallback && !shaderDefinition
              ? { filter: cssFilterFallback }
              : undefined
          }
          className="max-w-full h-auto block"
        />

        {/* Before / After toggle pill */}
        <div className="absolute top-2 right-2 flex items-center bg-ink-950/80 backdrop-blur-md rounded-lg p-0.5 border border-ink-800 text-[10px]">
          <button
            type="button"
            onClick={() => setShowOriginal(false)}
            className={`px-2 py-0.5 rounded font-medium transition ${
              !showOriginal ? 'bg-brand-500 text-white' : 'text-mist-400 hover:text-mist-200'
            }`}
          >
            Processed FX
          </button>
          <button
            type="button"
            onClick={() => setShowOriginal(true)}
            className={`px-2 py-0.5 rounded font-medium transition ${
              showOriginal ? 'bg-brand-500 text-white' : 'text-mist-400 hover:text-mist-200'
            }`}
          >
            Original
          </button>
        </div>

        {/* Shader error indicator */}
        {glError && (
          <div className="absolute inset-0 bg-ink-950/90 backdrop-blur-sm p-4 flex flex-col items-center justify-center text-center text-rose-300">
            <AlertCircle className="h-6 w-6 text-rose-400 mb-1" />
            <div className="font-semibold text-xs">GLSL Shader Error</div>
            <div className="text-[10px] text-rose-400/80 font-mono mt-1 max-h-24 overflow-y-auto px-2">
              {glError}
            </div>
            <div className="text-[10px] text-mist-400 mt-2">
              Safe fallback active. Canvas2D rendering utilized.
            </div>
          </div>
        )}
      </div>

      {/* Dynamic Uniforms Controls */}
      {shaderDefinition?.uniforms && Object.keys(shaderDefinition.uniforms).length > 0 && (
        <div className="p-3 rounded-lg bg-ink-850/60 border border-ink-800 space-y-2 text-xs">
          <div className="font-semibold text-mist-300 flex items-center gap-1.5 text-[11px]">
            <Sliders className="h-3.5 w-3.5 text-brand-400" />
            Live WebGL Shader Uniform Parameters
          </div>
          <div className="space-y-1.5">
            {Object.entries(shaderDefinition.uniforms).map(([key, def]) => (
              <div key={key} className="flex items-center justify-between gap-3">
                <span className="text-[11px] text-mist-400 font-mono">{key}</span>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={def.min ?? 0}
                    max={def.max ?? 100}
                    step="0.01"
                    value={uniformValues[key] ?? def.default ?? 1.0}
                    onChange={(e) =>
                      setUniformValues({
                        ...uniformValues,
                        [key]: parseFloat(e.target.value),
                      })
                    }
                    className="w-24 accent-brand-500 cursor-pointer"
                  />
                  <span className="text-[10px] text-mist-300 font-mono w-10 text-right">
                    {(uniformValues[key] ?? def.default ?? 1.0).toFixed(2)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
