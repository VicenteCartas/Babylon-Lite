/**
 * Optional transform hierarchy for lite-gl — a plain-data counterpart of
 * Babylon.js `TransformNode` (position / rotationQuaternion / scaling / parent).
 * Use it for rigs whose children inherit their parent's transform.
 */
import type { GLMat4, GLTransformNode } from "./family.js";
import { composeMat4, createMat4, multiplyMat4 } from "./math-3d.js";

/** Create an identity transform node, optionally parented. */
export function createTransformNode(name = "", parent: GLTransformNode | null = null): GLTransformNode {
    return {
        name,
        position: { x: 0, y: 0, z: 0 },
        rotation: { x: 0, y: 0, z: 0, w: 1 },
        scaling: { x: 1, y: 1, z: 1 },
        parent,
        worldMatrix: createMat4(),
    };
}

/**
 * Recompute `node.worldMatrix` from its local transform and its ancestors' current
 * transforms (Babylon.js `computeWorldMatrix(true)`), and return it.
 */
export function computeWorldMatrix(node: GLTransformNode): GLMat4 {
    const world = composeMat4(node.worldMatrix, node.scaling, node.rotation, node.position);
    return node.parent ? multiplyMat4(world, computeWorldMatrix(node.parent), world) : world;
}
