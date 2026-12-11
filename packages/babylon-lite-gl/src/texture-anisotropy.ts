import type { GLTexture } from "./texture.js";
import { bindTextureForUpload } from "./texture.js";

const TEXTURE_MAX_ANISOTROPY_EXT = 0x84fe;
const MAX_TEXTURE_MAX_ANISOTROPY_EXT = 0x84ff;

/**
 * Set a texture's anisotropic filtering level — the lite-gl equivalent of
 * Babylon's `texture.anisotropicFilteringLevel`. The level is clamped to the
 * device maximum; it is a no-op when `EXT_texture_filter_anisotropic` is
 * unavailable, on a lost/disposed context or on a disposed texture. Like
 * Babylon, anisotropy only affects `LINEAR` / mipmapped min filters.
 *
 * Kept in its own module (the extension is queried here, not in the engine
 * caps) so bundles that never call it pay nothing. Like
 * `updateTextureSamplingMode`, the change is not replayed on
 * `webglcontextrestored`; call it again after a restore.
 *
 * @param tex - The texture to update.
 * @param level - The requested anisotropy (`1` disables it).
 * @returns The level applied, or `0` when nothing was applied.
 */
export function setTextureAnisotropy(tex: GLTexture, level: number): number {
    const engine = tex._engine;
    if (engine._isLost || engine._disposed || tex._disposed) {
        return 0;
    }
    const gl = engine.gl;
    if (gl.getExtension("EXT_texture_filter_anisotropic") === null) {
        return 0;
    }
    const applied = Math.max(1, Math.min(level, (gl.getParameter(MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number) || 1));
    bindTextureForUpload(engine, tex.handle);
    gl.texParameterf(gl.TEXTURE_2D, TEXTURE_MAX_ANISOTROPY_EXT, applied);
    return applied;
}
