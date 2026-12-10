/**
 * Optional 3D math for lite-gl: column-major 4x4 matrices, vectors and
 * quaternions in Babylon.js's left-handed conventions. The kernels are ported
 * from Babylon Lite's `math/` module (which matches Babylon.js numerically) but
 * project into WebGL's `[-1, 1]` clip-space depth instead of WebGPU's reverse-Z.
 *
 * Every function writes into a caller-owned `out` and returns it, so per-frame
 * code allocates nothing. `out` may alias any input.
 *
 * Matrix products use mathematical (column-vector) order: `multiplyMat4(out, a, b)`
 * applies `b` first, then `a`. Babylon.js's `b.multiply(a)` is therefore
 * `multiplyMat4(out, a, b)`; for a node, `world = multiplyMat4(out, parentWorld, local)`.
 */

import type { GLMat4, GLQuat, GLVec3 } from "./family.js";

/** Allocate an identity matrix. */
export function createMat4(): GLMat4 {
    return identityMat4(new Float32Array(16));
}

/** Write the identity matrix into `out`. */
export function identityMat4(out: GLMat4): GLMat4 {
    out.fill(0);
    out[0] = out[5] = out[10] = out[15] = 1;
    return out;
}

/** Write `a * b` into `out` (column-vector order: `b` is applied first). `out` may alias `a` or `b`. */
export function multiplyMat4(out: GLMat4, a: GLMat4, b: GLMat4): GLMat4 {
    const a0 = a[0]!,
        a1 = a[1]!,
        a2 = a[2]!,
        a3 = a[3]!,
        a4 = a[4]!,
        a5 = a[5]!,
        a6 = a[6]!,
        a7 = a[7]!,
        a8 = a[8]!,
        a9 = a[9]!,
        a10 = a[10]!,
        a11 = a[11]!,
        a12 = a[12]!,
        a13 = a[13]!,
        a14 = a[14]!,
        a15 = a[15]!;
    for (let c = 0; c < 16; c += 4) {
        const b0 = b[c]!,
            b1 = b[c + 1]!,
            b2 = b[c + 2]!,
            b3 = b[c + 3]!;
        out[c] = a0 * b0 + a4 * b1 + a8 * b2 + a12 * b3;
        out[c + 1] = a1 * b0 + a5 * b1 + a9 * b2 + a13 * b3;
        out[c + 2] = a2 * b0 + a6 * b1 + a10 * b2 + a14 * b3;
        out[c + 3] = a3 * b0 + a7 * b1 + a11 * b2 + a15 * b3;
    }
    return out;
}

/**
 * Write the inverse of `m` into `out`. Returns `null` (leaving `out` untouched)
 * when `m` is singular. `out` may alias `m`.
 */
export function invertMat4(out: GLMat4, m: GLMat4): GLMat4 | null {
    const a00 = m[0]!,
        a01 = m[1]!,
        a02 = m[2]!,
        a03 = m[3]!,
        a10 = m[4]!,
        a11 = m[5]!,
        a12 = m[6]!,
        a13 = m[7]!,
        a20 = m[8]!,
        a21 = m[9]!,
        a22 = m[10]!,
        a23 = m[11]!,
        a30 = m[12]!,
        a31 = m[13]!,
        a32 = m[14]!,
        a33 = m[15]!;
    const b00 = a00 * a11 - a01 * a10;
    const b01 = a00 * a12 - a02 * a10;
    const b02 = a00 * a13 - a03 * a10;
    const b03 = a01 * a12 - a02 * a11;
    const b04 = a01 * a13 - a03 * a11;
    const b05 = a02 * a13 - a03 * a12;
    const b06 = a20 * a31 - a21 * a30;
    const b07 = a20 * a32 - a22 * a30;
    const b08 = a20 * a33 - a23 * a30;
    const b09 = a21 * a32 - a22 * a31;
    const b10 = a21 * a33 - a23 * a31;
    const b11 = a22 * a33 - a23 * a32;
    let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
    if (Math.abs(det) < 1e-10) {
        return null;
    }
    det = 1 / det;
    out[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
    out[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
    out[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
    out[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
    out[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
    out[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
    out[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
    out[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
    out[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
    out[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
    out[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
    out[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
    out[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
    out[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
    out[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
    out[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
    return out;
}

/** Write the scale → rotation → translation matrix into `out` (Babylon.js `Matrix.ComposeToRef`). */
export function composeMat4(out: GLMat4, scaling: GLVec3, rotation: GLQuat, translation: GLVec3): GLMat4 {
    const { x: qx, y: qy, z: qz, w: qw } = rotation;
    const { x: sx, y: sy, z: sz } = scaling;
    const xx = qx * qx,
        yy = qy * qy,
        zz = qz * qz,
        xy = qx * qy,
        xz = qx * qz,
        yz = qy * qz,
        wx = qw * qx,
        wy = qw * qy,
        wz = qw * qz;
    out[0] = (1 - 2 * (yy + zz)) * sx;
    out[1] = 2 * (xy + wz) * sx;
    out[2] = 2 * (xz - wy) * sx;
    out[3] = 0;
    out[4] = 2 * (xy - wz) * sy;
    out[5] = (1 - 2 * (xx + zz)) * sy;
    out[6] = 2 * (yz + wx) * sy;
    out[7] = 0;
    out[8] = 2 * (xz + wy) * sz;
    out[9] = 2 * (yz - wx) * sz;
    out[10] = (1 - 2 * (xx + yy)) * sz;
    out[11] = 0;
    out[12] = translation.x;
    out[13] = translation.y;
    out[14] = translation.z;
    out[15] = 1;
    return out;
}

/**
 * Write a left-handed look-at view matrix into `out` (Babylon.js `Matrix.LookAtLHToRef`).
 * Degenerate input (eye on target, or view direction parallel to `up`) writes identity.
 */
export function lookAtMat4LH(out: GLMat4, eye: GLVec3, target: GLVec3, up: GLVec3): GLMat4 {
    let zx = target.x - eye.x,
        zy = target.y - eye.y,
        zz = target.z - eye.z;
    const zLen = Math.hypot(zx, zy, zz);
    if (zLen < 1e-10) {
        return identityMat4(out);
    }
    zx /= zLen;
    zy /= zLen;
    zz /= zLen;
    let xx = up.y * zz - up.z * zy,
        xy = up.z * zx - up.x * zz,
        xz = up.x * zy - up.y * zx;
    const xLen = Math.hypot(xx, xy, xz);
    if (xLen < 1e-10) {
        return identityMat4(out);
    }
    xx /= xLen;
    xy /= xLen;
    xz /= xLen;
    const yx = zy * xz - zz * xy,
        yy = zz * xx - zx * xz,
        yz = zx * xy - zy * xx;
    out[0] = xx;
    out[1] = yx;
    out[2] = zx;
    out[3] = 0;
    out[4] = xy;
    out[5] = yy;
    out[6] = zy;
    out[7] = 0;
    out[8] = xz;
    out[9] = yz;
    out[10] = zz;
    out[11] = 0;
    out[12] = -(xx * eye.x + xy * eye.y + xz * eye.z);
    out[13] = -(yx * eye.x + yy * eye.y + yz * eye.z);
    out[14] = -(zx * eye.x + zy * eye.y + zz * eye.z);
    out[15] = 1;
    return out;
}

/**
 * Write a left-handed perspective projection with a vertical field of view into
 * `out`, mapping `near → -1` and `far → 1` (WebGL clip space). Matches Babylon.js
 * `Matrix.PerspectiveFovLHToRef` on a WebGL engine.
 */
export function perspectiveMat4LH(out: GLMat4, fov: number, aspect: number, near: number, far: number): GLMat4 {
    const t = 1 / Math.tan(fov * 0.5);
    out.fill(0);
    out[0] = t / aspect;
    out[5] = t;
    out[10] = (far + near) / (far - near);
    out[11] = 1;
    out[14] = (-2 * far * near) / (far - near);
    return out;
}

/** Transform the point `v` by `m` including the perspective divide (Babylon.js `Vector3.TransformCoordinatesToRef`). */
export function transformCoordinates(out: GLVec3, v: GLVec3, m: GLMat4): GLVec3 {
    const { x, y, z } = v;
    const w = 1 / (x * m[3]! + y * m[7]! + z * m[11]! + m[15]!);
    out.x = (x * m[0]! + y * m[4]! + z * m[8]! + m[12]!) * w;
    out.y = (x * m[1]! + y * m[5]! + z * m[9]! + m[13]!) * w;
    out.z = (x * m[2]! + y * m[6]! + z * m[10]! + m[14]!) * w;
    return out;
}

/** Transform the direction `v` by the upper 3x3 of `m`, ignoring translation (Babylon.js `Vector3.TransformNormalToRef`). */
export function transformNormal(out: GLVec3, v: GLVec3, m: GLMat4): GLVec3 {
    const { x, y, z } = v;
    out.x = x * m[0]! + y * m[4]! + z * m[8]!;
    out.y = x * m[1]! + y * m[5]! + z * m[9]!;
    out.z = x * m[2]! + y * m[6]! + z * m[10]!;
    return out;
}

/** Write the rotation of `angle` radians around the unit `axis` into `out` (Babylon.js `Quaternion.RotationAxisToRef`). */
export function quatFromAxisAngle(out: GLQuat, axis: GLVec3, angle: number): GLQuat {
    const s = Math.sin(angle / 2);
    out.x = axis.x * s;
    out.y = axis.y * s;
    out.z = axis.z * s;
    out.w = Math.cos(angle / 2);
    return out;
}

/**
 * Write the Hamilton product `a * b` into `out` — Babylon.js `a.multiply(b)`,
 * the rotation that applies `b` first, then `a`. `out` may alias `a` or `b`.
 */
export function multiplyQuat(out: GLQuat, a: GLQuat, b: GLQuat): GLQuat {
    const { x: ax, y: ay, z: az, w: aw } = a;
    const { x: bx, y: by, z: bz, w: bw } = b;
    out.x = ax * bw + ay * bz - az * by + aw * bx;
    out.y = -ax * bz + ay * bw + az * bx + aw * by;
    out.z = ax * by - ay * bx + az * bw + aw * bz;
    out.w = -ax * bx - ay * by - az * bz + aw * bw;
    return out;
}

/** Write the rotation from Babylon.js yaw (Y), pitch (X) and roll (Z) Euler angles into `out` (`Quaternion.RotationYawPitchRollToRef`). */
export function quatFromYawPitchRoll(out: GLQuat, yaw: number, pitch: number, roll: number): GLQuat {
    const hr = roll * 0.5,
        hp = pitch * 0.5,
        hy = yaw * 0.5;
    const sr = Math.sin(hr),
        cr = Math.cos(hr),
        sp = Math.sin(hp),
        cp = Math.cos(hp),
        sy = Math.sin(hy),
        cy = Math.cos(hy);
    out.x = cy * sp * cr + sy * cp * sr;
    out.y = sy * cp * cr - cy * sp * sr;
    out.z = cy * cp * sr - sy * sp * cr;
    out.w = cy * cp * cr + sy * sp * sr;
    return out;
}
