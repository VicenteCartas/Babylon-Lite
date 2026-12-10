/**
 * Optional pointer + keyboard rotation for {@link GLArcRotateCamera} — the
 * rotation subset of Babylon.js `ArcRotateCameraPointersInput` and
 * `ArcRotateCameraKeyboardMoveInput` (no pan, zoom or pinch).
 *
 * Dragging with any single pointer feeds the camera's inertial offsets; held
 * arrow keys are applied each {@link updateArcRotateCamera}. Keyboard events
 * arrive only while `element` has focus, so give a canvas a `tabIndex`.
 */
import type { GLArcRotateCamera } from "./family.js";

/** Options for {@link attachArcRotateCameraControls}. Defaults match Babylon.js. */
export interface GLArcRotateCameraControlsOptions {
    /** Pointer pixels per radian of `alpha`. Default `1000`. */
    angularSensibilityX?: number;
    /** Pointer pixels per radian of `beta`. Default `1000`. */
    angularSensibilityY?: number;
    /** Radians added to the inertial offset per frame while a key is held. Default `0.01`. */
    angularSpeed?: number;
    /** Key codes that decrease `beta`. Default `[38]` (up arrow). */
    keysUp?: readonly number[];
    /** Key codes that increase `beta`. Default `[40]` (down arrow). */
    keysDown?: readonly number[];
    /** Key codes that decrease `alpha`. Default `[37]` (left arrow). */
    keysLeft?: readonly number[];
    /** Key codes that increase `alpha`. Default `[39]` (right arrow). */
    keysRight?: readonly number[];
}

/**
 * Attach rotation controls for `camera` to `element`. Returns a function that
 * removes every listener and input hook it installed.
 */
export function attachArcRotateCameraControls(camera: GLArcRotateCamera, element: HTMLElement, options: GLArcRotateCameraControlsOptions = {}): () => void {
    const sensibilityX = options.angularSensibilityX ?? 1000;
    const sensibilityY = options.angularSensibilityY ?? 1000;
    const speed = options.angularSpeed ?? 0.01;
    const keysUp = options.keysUp ?? [38];
    const keysDown = options.keysDown ?? [40];
    const keysLeft = options.keysLeft ?? [37];
    const keysRight = options.keysRight ?? [39];
    const pointers = new Map<number, { x: number; y: number }>();
    const held = new Set<number>();

    const onPointerDown = (e: PointerEvent): void => {
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        element.setPointerCapture?.(e.pointerId);
        e.preventDefault();
    };
    const onPointerMove = (e: PointerEvent): void => {
        const last = pointers.get(e.pointerId);
        if (!last) {
            return;
        }
        if (pointers.size === 1) {
            camera.inertialAlphaOffset -= (e.clientX - last.x) / sensibilityX;
            camera.inertialBetaOffset -= (e.clientY - last.y) / sensibilityY;
        }
        last.x = e.clientX;
        last.y = e.clientY;
        e.preventDefault();
    };
    const onPointerUp = (e: PointerEvent): void => {
        pointers.delete(e.pointerId);
        element.releasePointerCapture?.(e.pointerId);
    };
    const isControlKey = (code: number): boolean => keysUp.includes(code) || keysDown.includes(code) || keysLeft.includes(code) || keysRight.includes(code);
    const onKeyDown = (e: KeyboardEvent): void => {
        if (isControlKey(e.keyCode)) {
            held.add(e.keyCode);
            e.preventDefault();
        }
    };
    const onKeyUp = (e: KeyboardEvent): void => {
        if (held.delete(e.keyCode)) {
            e.preventDefault();
        }
    };
    const onBlur = (): void => {
        held.clear();
        pointers.clear();
    };
    const onContextMenu = (e: Event): void => e.preventDefault();
    const applyKeys = (): void => {
        for (const code of held) {
            if (keysLeft.includes(code)) {
                camera.inertialAlphaOffset -= speed;
            } else if (keysUp.includes(code)) {
                camera.inertialBetaOffset -= speed;
            } else if (keysRight.includes(code)) {
                camera.inertialAlphaOffset += speed;
            } else if (keysDown.includes(code)) {
                camera.inertialBetaOffset += speed;
            }
        }
    };

    const listeners: [string, EventListener][] = [
        ["pointerdown", onPointerDown as EventListener],
        ["pointermove", onPointerMove as EventListener],
        ["pointerup", onPointerUp as EventListener],
        ["pointercancel", onPointerUp as EventListener],
        ["keydown", onKeyDown as EventListener],
        ["keyup", onKeyUp as EventListener],
        ["blur", onBlur],
        ["contextmenu", onContextMenu],
    ];
    for (const [type, listener] of listeners) {
        element.addEventListener(type, listener);
    }
    (camera._inputs ??= []).push(applyKeys);

    return () => {
        for (const [type, listener] of listeners) {
            element.removeEventListener(type, listener);
        }
        const inputs = camera._inputs!;
        inputs.splice(inputs.indexOf(applyKeys), 1);
        onBlur();
    };
}
