// Passe "pintado à mão": filtro de Kuwahara (pinceladas que preservam bordas)
// e um leve acúmulo de pigmento nas bordas, como na aquarela.
import { Vector2 } from 'three';

export const RAIO_MAX = 3;

export function shaderPintura() {
  return {
    uniforms: {
      tDiffuse: { value: null },
      uRes: { value: new Vector2(1, 1) },
      uRaio: { value: 2 },
      uPasso: { value: 1 },
      uBorda: { value: 0.12 },
      uMistura: { value: 0.7 },
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse; uniform vec2 uRes; uniform float uRaio, uPasso, uBorda, uMistura;
      varying vec2 vUv;
      void main(){
        vec2 px = uPasso / uRes;
        vec3 m0 = vec3(0.0), m1 = vec3(0.0), m2 = vec3(0.0), m3 = vec3(0.0);
        vec3 s0 = vec3(0.0), s1 = vec3(0.0), s2 = vec3(0.0), s3 = vec3(0.0);
        float n = 0.0;
        for (int j = 0; j <= ${RAIO_MAX}; j++) {
          if (float(j) > uRaio) break;
          for (int i = 0; i <= ${RAIO_MAX}; i++) {
            if (float(i) > uRaio) break;
            vec2 o = vec2(float(i), float(j)) * px;
            vec3 a = texture2D(tDiffuse, vUv + vec2(-o.x, -o.y)).rgb; m0 += a; s0 += a * a;
            vec3 b = texture2D(tDiffuse, vUv + vec2( o.x, -o.y)).rgb; m1 += b; s1 += b * b;
            vec3 c = texture2D(tDiffuse, vUv + vec2(-o.x,  o.y)).rgb; m2 += c; s2 += c * c;
            vec3 d = texture2D(tDiffuse, vUv + vec2( o.x,  o.y)).rgb; m3 += d; s3 += d * d;
            n += 1.0;
          }
        }
        m0 /= n; m1 /= n; m2 /= n; m3 /= n;
        vec3 v0 = s0 / n - m0 * m0, v1 = s1 / n - m1 * m1, v2 = s2 / n - m2 * m2, v3 = s3 / n - m3 * m3;
        float w0 = v0.r + v0.g + v0.b, w1 = v1.r + v1.g + v1.b, w2 = v2.r + v2.g + v2.b, w3 = v3.r + v3.g + v3.b;
        vec3 cor = m0; float vmin = w0;
        if (w1 < vmin) { vmin = w1; cor = m1; }
        if (w2 < vmin) { vmin = w2; cor = m2; }
        if (w3 < vmin) { vmin = w3; cor = m3; }
        // Pigmento acumula onde a cor muda de repente (relativo ao brilho, para funcionar de dia e de noite).
        float l = dot(cor, vec3(0.2126, 0.7152, 0.0722));
        float borda = smoothstep(0.02, 0.25, sqrt(max(vmin, 0.0)) / (l + 0.08));
        cor *= 1.0 - uBorda * borda;
        // Mistura com a imagem original para as pinceladas não ficarem quadradas.
        cor = mix(texture2D(tDiffuse, vUv).rgb, cor, uMistura);
        gl_FragColor = vec4(cor, 1.0);
      }`,
  };
}
