/**
 * Optional lit, textured mesh effect for lite-gl — the subset of Babylon.js
 * `StandardMaterial` used by simple textured scenes: one hemispheric light, one
 * directional light, a diffuse texture, emissive color, alpha cutoff and an
 * unlit mode (`disableLighting`). Lighting follows the Standard material
 * equations: `clamp(diffuseLight * diffuseColor + emissiveColor) * texture.rgb`.
 *
 * Vertex attributes: `position` (vec3), `normal` (vec3) and, when textured, `uv` (vec2),
 * plus any `extraAttributeNames`. The output alpha is 1 unless `alphaBlend` is set, matching
 * Babylon.js: then it is the `alpha` uniform (material alpha × mesh visibility), times the
 * texture alpha with `alphaFromTexture`. `premultiplyAlpha` multiplies RGB by that alpha, as
 * Babylon.js does for premultiplied alpha modes.
 * Uniforms are listed in {@link GL_LIT_UNIFORMS}. Light directions are normalized
 * world-space vectors (`hemiDirection` points toward the sky color,
 * `directionalDirection` is the direction the light travels), and light colors
 * are pre-multiplied by their light's intensity, as Babylon.js uploads them.
 */
import type { GLEngineContext } from "./context.js";
import { createEffect, type GLEffect } from "./effect.js";
import type { GLLitEffectOptions } from "./family.js";

/** Uniforms of the lit effect. */
export const GL_LIT_UNIFORMS: readonly string[] = [
    "world",
    "viewProjection",
    "diffuseColor",
    "emissiveColor",
    "alphaCutoff",
    "alpha",
    "hemiDirection",
    "hemiColor",
    "hemiGroundColor",
    "directionalDirection",
    "directionalColor",
];

const LIT_VERTEX_SOURCE = `#version 300 es
precision highp float;
// __DEFINES__
in vec3 position;
in vec3 normal;
#ifdef TEXTURE
in vec2 uv;
out vec2 vUV;
#endif
uniform mat4 world;
uniform mat4 viewProjection;
out vec3 vNormalW;
VERTEX_DECLARATIONS
void main(void) {
    vNormalW = normalize(vec3(world * vec4(normal, 0.0)));
#ifdef TEXTURE
    vUV = uv;
#endif
    gl_Position = viewProjection * (world * vec4(position, 1.0));
VERTEX_MAIN_END
}`;

const LIT_FRAGMENT_SOURCE = `#version 300 es
precision highp float;
// __DEFINES__
in vec3 vNormalW;
#ifdef TEXTURE
in vec2 vUV;
uniform sampler2D diffuseSampler;
#endif
uniform vec3 diffuseColor;
uniform vec3 emissiveColor;
uniform float alphaCutoff;
uniform float alpha;
uniform vec3 hemiDirection;
uniform vec3 hemiColor;
uniform vec3 hemiGroundColor;
uniform vec3 directionalDirection;
uniform vec3 directionalColor;
out vec4 glFragColor;
FRAGMENT_DECLARATIONS
#ifdef TEXTURE
#ifdef CUSTOM_SAMPLE
CUSTOM_SAMPLE_SOURCE
#else
vec4 sampleDiffuse(sampler2D s, vec2 uv) { return texture(s, uv); }
#endif
#endif
void main(void) {
#ifdef TEXTURE
    vec4 baseColor = sampleDiffuse(diffuseSampler, vUV);
#else
    vec4 baseColor = vec4(1.0);
#endif
#ifdef ALPHA_TEST
    if (baseColor.a < alphaCutoff) {
        discard;
    }
#endif
    vec3 diffuseBase = vec3(0.0);
#ifdef LIGHTING
    vec3 n = normalize(vNormalW);
    diffuseBase += mix(hemiGroundColor, hemiColor, dot(n, hemiDirection) * 0.5 + 0.5);
    diffuseBase += max(0.0, dot(n, -directionalDirection)) * directionalColor;
#endif
#ifdef ALPHA_BLEND
    float outAlpha = alpha;
#ifdef ALPHA_FROM_TEXTURE
    outAlpha *= baseColor.a;
#endif
#else
    float outAlpha = 1.0;
#endif
    glFragColor = vec4(clamp(diffuseBase * diffuseColor + emissiveColor, 0.0, 1.0) * baseColor.rgb, outAlpha);
#ifdef PREMULTIPLY_ALPHA
    glFragColor.rgb *= outAlpha;
#endif
}`;

/**
 * Create the lit mesh effect. Set its uniforms with the `setEffect*` setters and
 * the diffuse texture with `setEffectTexture(effect, "diffuseSampler", texture)`.
 * Effects with identical options share one compiled program.
 *
 * @param engine - The engine.
 * @param options - Feature switches.
 */
export function createLitEffect(engine: GLEngineContext, options: GLLitEffectOptions = {}): GLEffect {
    const textured = options.texture ?? true;
    let defines = "";
    if (textured) {
        defines += "#define TEXTURE\n";
    }
    if (options.lighting ?? true) {
        defines += "#define LIGHTING\n";
    }
    if (options.alphaTest) {
        defines += "#define ALPHA_TEST\n";
    }
    if (options.alphaBlend) {
        defines += "#define ALPHA_BLEND\n";
        if (options.alphaFromTexture && textured) {
            defines += "#define ALPHA_FROM_TEXTURE\n";
        }
    }
    if (options.premultiplyAlpha) {
        defines += "#define PREMULTIPLY_ALPHA\n";
    }
    let fragmentSource = LIT_FRAGMENT_SOURCE;
    if (options.sampleDiffuseSource !== undefined) {
        defines += "#define CUSTOM_SAMPLE\n";
        fragmentSource = insertGLSL(fragmentSource, "CUSTOM_SAMPLE_SOURCE", options.sampleDiffuseSource);
    }
    return createEffect(engine, {
        name: "lite-gl-lit",
        vertexSource: insertGLSL(insertGLSL(LIT_VERTEX_SOURCE, "VERTEX_DECLARATIONS", options.vertexDeclarations), "VERTEX_MAIN_END", options.vertexMainEnd),
        fragmentSource: insertGLSL(fragmentSource, "FRAGMENT_DECLARATIONS", options.fragmentDeclarations),
        uniformNames: options.extraUniformNames ? [...GL_LIT_UNIFORMS, ...options.extraUniformNames] : GL_LIT_UNIFORMS,
        samplerNames: textured ? ["diffuseSampler"] : [],
        attributeNames: [...(textured ? ["position", "normal", "uv"] : ["position", "normal"]), ...(options.extraAttributeNames ?? [])],
        defines,
    });
}

/** Replace a hook marker with app GLSL. A replacer function keeps any `$` in the GLSL literal. */
function insertGLSL(source: string, marker: string, glsl = ""): string {
    return source.replace(marker, () => glsl);
}
