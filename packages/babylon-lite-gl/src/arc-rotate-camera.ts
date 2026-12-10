/**
 * Optional orbit camera for lite-gl — a plain-data counterpart of Babylon.js
 * `ArcRotateCamera` (left-handed, vertical field of view, WebGL clip space).
 *
 * Mutate the fields directly (or attach `attachArcRotateCameraControls`), then
 * call {@link updateArcRotateCamera} once per frame to apply inertia and limits
 * and refresh `position`, `viewMatrix`, `projectionMatrix` and
 * `viewProjectionMatrix`.
 */
import type { GLArcRotateCamera, GLVec3 } from "./family.js";
import { createMat4, lookAtMat4LH, multiplyMat4, perspectiveMat4LH } from "./math-3d.js";

const UP: GLVec3 = { x: 0, y: 1, z: 0 };

/** Create an orbit camera with Babylon.js `ArcRotateCamera` defaults. */
export function createArcRotateCamera(alpha: number, beta: number, radius: number, target: GLVec3): GLArcRotateCamera {
    return {
        alpha,
        beta,
        radius,
        target: { x: target.x, y: target.y, z: target.z },
        fov: 0.8,
        minZ: 1,
        maxZ: 10000,
        lowerAlphaLimit: null,
        upperAlphaLimit: null,
        lowerBetaLimit: 0.01,
        upperBetaLimit: Math.PI - 0.01,
        lowerRadiusLimit: null,
        upperRadiusLimit: null,
        inertia: 0.9,
        inertialAlphaOffset: 0,
        inertialBetaOffset: 0,
        inertialRadiusOffset: 0,
        position: { x: 0, y: 0, z: 0 },
        viewMatrix: createMat4(),
        projectionMatrix: createMat4(),
        viewProjectionMatrix: createMat4(),
    };
}

function clampLimit(value: number, lower: number | null, upper: number | null): number {
    if (lower !== null && value < lower) {
        return lower;
    }
    return upper !== null && value > upper ? upper : value;
}

/**
 * Advance one frame: run attached inputs, apply and decay inertia (Babylon.js
 * `ArcRotateCamera.checkInputs`), clamp to the limits, and rewrite the camera's
 * position and matrices for the given render-target aspect ratio (width / height).
 */
export function updateArcRotateCamera(camera: GLArcRotateCamera, aspect: number): void {
    const inputs = camera._inputs;
    if (inputs) {
        for (const input of inputs) {
            input();
        }
    }
    if (camera.inertialAlphaOffset !== 0 || camera.inertialBetaOffset !== 0 || camera.inertialRadiusOffset !== 0) {
        camera.alpha += camera.beta <= 0 ? -camera.inertialAlphaOffset : camera.inertialAlphaOffset;
        camera.beta += camera.inertialBetaOffset;
        camera.radius -= camera.inertialRadiusOffset;
        camera.inertialAlphaOffset = decay(camera.inertialAlphaOffset, camera.inertia);
        camera.inertialBetaOffset = decay(camera.inertialBetaOffset, camera.inertia);
        camera.inertialRadiusOffset = decay(camera.inertialRadiusOffset, camera.inertia);
    }
    camera.alpha = clampLimit(camera.alpha, camera.lowerAlphaLimit, camera.upperAlphaLimit);
    camera.beta = clampLimit(camera.beta, camera.lowerBetaLimit, camera.upperBetaLimit);
    camera.radius = clampLimit(camera.radius, camera.lowerRadiusLimit, camera.upperRadiusLimit) || 0.0001;

    const sinB = Math.sin(camera.beta) || 0.0001;
    const { target, position, radius } = camera;
    position.x = target.x + radius * Math.cos(camera.alpha) * sinB;
    position.y = target.y + radius * Math.cos(camera.beta);
    position.z = target.z + radius * Math.sin(camera.alpha) * sinB;
    lookAtMat4LH(camera.viewMatrix, position, target, UP);
    perspectiveMat4LH(camera.projectionMatrix, camera.fov, aspect, camera.minZ, camera.maxZ);
    multiplyMat4(camera.viewProjectionMatrix, camera.projectionMatrix, camera.viewMatrix);
}

function decay(offset: number, inertia: number): number {
    const next = offset * inertia;
    return Math.abs(next) < 0.001 ? 0 : next;
}
