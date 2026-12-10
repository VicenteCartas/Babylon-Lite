/**
 * Optional world-to-screen projection for lite-gl (Babylon.js `Vector3.Project`).
 */
import type { GLMat4, GLVec3 } from "./family.js";

/**
 * Project `point` through `world` (or identity when `null`) and the view-projection
 * `transform` into a viewport rectangle whose origin is its top-left corner.
 * Writes pixel `x` / `y` (y grows downward) and window depth `z` in `[0, 1]`
 * into `out`, matching Babylon.js `Vector3.Project` on a WebGL engine.
 */
export function projectPoint(out: GLVec3, point: GLVec3, world: GLMat4 | null, transform: GLMat4, x: number, y: number, width: number, height: number): GLVec3 {
    let px = point.x,
        py = point.y,
        pz = point.z;
    if (world) {
        const wx = px * world[0]! + py * world[4]! + pz * world[8]! + world[12]!;
        const wy = px * world[1]! + py * world[5]! + pz * world[9]! + world[13]!;
        const wz = px * world[2]! + py * world[6]! + pz * world[10]! + world[14]!;
        const ww = px * world[3]! + py * world[7]! + pz * world[11]! + world[15]!;
        px = wx / ww;
        py = wy / ww;
        pz = wz / ww;
    }
    const m = transform;
    const w = px * m[3]! + py * m[7]! + pz * m[11]! + m[15]!;
    const cx = (px * m[0]! + py * m[4]! + pz * m[8]! + m[12]!) / w;
    const cy = (px * m[1]! + py * m[5]! + pz * m[9]! + m[13]!) / w;
    const cz = (px * m[2]! + py * m[6]! + pz * m[10]! + m[14]!) / w;
    out.x = x + (cx + 1) * 0.5 * width;
    out.y = y + (1 - cy) * 0.5 * height;
    out.z = cz * 0.5 + 0.5;
    return out;
}
