import { describe, expect, it } from "vitest";
import {
    attachArcRotateCameraControls,
    composeMat4,
    computeWorldMatrix,
    createArcRotateCamera,
    createGLEngine,
    createLitEffect,
    createMat4,
    createTransformNode,
    disposeGLEngine,
    invertMat4,
    lookAtMat4LH,
    multiplyMat4,
    multiplyQuat,
    perspectiveMat4LH,
    projectPoint,
    quatFromAxisAngle,
    quatFromYawPitchRoll,
    setDepthBias,
    transformCoordinates,
    transformNormal,
    updateArcRotateCamera,
    wipeGLStateCache,
    type GLMat4,
    type GLVec3,
} from "../../../packages/babylon-lite-gl/src/index";
import { createMockCanvas, createMockGL, fireLost, fireRestored, type MockGL } from "./_lite-gl-mock";

const v3 = (x: number, y: number, z: number): GLVec3 => ({ x, y, z });

function expectVec(actual: GLVec3, expected: GLVec3): void {
    expect(actual.x).toBeCloseTo(expected.x, 5);
    expect(actual.y).toBeCloseTo(expected.y, 5);
    expect(actual.z).toBeCloseTo(expected.z, 5);
}

function expectMat(actual: GLMat4, expected: readonly number[]): void {
    expected.forEach((value, i) => expect(actual[i]).toBeCloseTo(value, 5));
}

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

describe("lite-gl 3D math", () => {
    it("multiplies in column-vector order and supports aliasing", () => {
        const translate = composeMat4(createMat4(), v3(1, 1, 1), { x: 0, y: 0, z: 0, w: 1 }, v3(1, 0, 0));
        const scale = composeMat4(createMat4(), v3(2, 2, 2), { x: 0, y: 0, z: 0, w: 1 }, v3(0, 0, 0));
        const m = multiplyMat4(createMat4(), translate, scale);
        expectVec(transformCoordinates(v3(0, 0, 0), v3(1, 0, 0), m), v3(3, 0, 0));

        multiplyMat4(scale, translate, scale);
        expectMat(scale, Array.from(m));
    });

    it("inverts a composed transform and rejects singular matrices", () => {
        const rotation = quatFromYawPitchRoll({ x: 0, y: 0, z: 0, w: 1 }, 0.3, -0.7, 1.1);
        const m = composeMat4(createMat4(), v3(2, 3, 0.5), rotation, v3(4, -5, 6));
        const inverse = invertMat4(createMat4(), m)!;
        expectMat(multiplyMat4(createMat4(), m, inverse), IDENTITY);

        const singular = composeMat4(createMat4(), v3(0, 1, 1), rotation, v3(0, 0, 0));
        const out = createMat4();
        expect(invertMat4(out, singular)).toBeNull();
        expectMat(out, IDENTITY);
    });

    it("rotates left-handed like Babylon.js and composes quaternions b-then-a", () => {
        const rotY = quatFromAxisAngle({ x: 0, y: 0, z: 0, w: 1 }, v3(0, 1, 0), Math.PI / 2);
        const m = composeMat4(createMat4(), v3(1, 1, 1), rotY, v3(0, 0, 0));
        expectVec(transformNormal(v3(0, 0, 0), v3(1, 0, 0), m), v3(0, 0, -1));

        const fromYpr = quatFromYawPitchRoll({ x: 0, y: 0, z: 0, w: 1 }, Math.PI / 2, 0, 0);
        expect(fromYpr.y).toBeCloseTo(rotY.y, 6);
        expect(fromYpr.w).toBeCloseTo(rotY.w, 6);

        const rotX = quatFromAxisAngle({ x: 0, y: 0, z: 0, w: 1 }, v3(1, 0, 0), Math.PI / 2);
        const combined = composeMat4(createMat4(), v3(1, 1, 1), multiplyQuat({ x: 0, y: 0, z: 0, w: 1 }, rotY, rotX), v3(0, 0, 0));
        const mX = composeMat4(createMat4(), v3(1, 1, 1), rotX, v3(0, 0, 0));
        const sequential = transformNormal(v3(0, 0, 0), transformNormal(v3(0, 0, 0), v3(0, 1, 0), mX), m);
        expectVec(transformNormal(v3(0, 0, 0), v3(0, 1, 0), combined), sequential);
    });

    it("builds a left-handed view and a WebGL [-1, 1] depth projection", () => {
        const view = lookAtMat4LH(createMat4(), v3(0, 0, -10), v3(0, 0, 0), v3(0, 1, 0));
        expectMat(view, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 10, 1]);

        const projection = perspectiveMat4LH(createMat4(), Math.PI / 2, 2, 1, 3);
        expectMat(projection, [0.5, 0, 0, 0, 0, 1, 0, 0, 0, 0, 2, 1, 0, 0, -3, 0]);
        expect(transformCoordinates(v3(0, 0, 0), v3(0, 0, 1), projection).z).toBeCloseTo(-1, 6);
        expect(transformCoordinates(v3(0, 0, 0), v3(0, 0, 3), projection).z).toBeCloseTo(1, 6);
    });
});

describe("lite-gl transform nodes", () => {
    it("inherits the parent's transform", () => {
        const parent = createTransformNode("parent");
        parent.position = v3(1, 0, 0);
        quatFromAxisAngle(parent.rotation, v3(0, 1, 0), Math.PI / 2);
        const child = createTransformNode("child", parent);
        child.position = v3(1, 0, 0);

        const world = computeWorldMatrix(child);
        expect(world).toBe(child.worldMatrix);
        expectVec(transformCoordinates(v3(0, 0, 0), v3(0, 0, 0), world), v3(1, 0, -1));
    });
});

describe("lite-gl arc-rotate camera", () => {
    it("places the eye from spherical coordinates and projects the target to the viewport centre", () => {
        const camera = createArcRotateCamera(-Math.PI / 2, Math.PI / 2, 10, v3(0, 0, 0));
        updateArcRotateCamera(camera, 2);
        expectVec(camera.position, v3(0, 0, -10));

        const centre = projectPoint(v3(0, 0, 0), v3(0, 0, 0), null, camera.viewProjectionMatrix, 0, 0, 200, 100);
        expectVec(centre, v3(100, 50, centre.z));
        expect(centre.z).toBeGreaterThan(0);
        expect(centre.z).toBeLessThan(1);

        const right = projectPoint(v3(0, 0, 0), v3(1, 0, 0), null, camera.viewProjectionMatrix, 0, 0, 200, 100);
        const up = projectPoint(v3(0, 0, 0), v3(0, 1, 0), null, camera.viewProjectionMatrix, 0, 0, 200, 100);
        expect(right.x).toBeGreaterThan(100);
        expect(up.y).toBeLessThan(50);
    });

    it("applies and decays inertia and clamps to its limits", () => {
        const camera = createArcRotateCamera(0, 1, 10, v3(0, 0, 0));
        camera.inertialAlphaOffset = 0.1;
        camera.inertialBetaOffset = -5;
        camera.lowerRadiusLimit = 20;
        updateArcRotateCamera(camera, 1);
        expect(camera.alpha).toBeCloseTo(0.1, 6);
        expect(camera.inertialAlphaOffset).toBeCloseTo(0.09, 6);
        expect(camera.beta).toBe(0.01);
        expect(camera.radius).toBe(20);

        camera.inertialAlphaOffset = 0.001;
        updateArcRotateCamera(camera, 1);
        expect(camera.inertialAlphaOffset).toBe(0);
    });
});

describe("lite-gl arc-rotate camera controls", () => {
    function fakeElement() {
        const listeners = new Map<string, Set<EventListener>>();
        const element = {
            addEventListener: (type: string, listener: EventListener) => {
                (listeners.get(type) ?? listeners.set(type, new Set()).get(type)!).add(listener);
            },
            removeEventListener: (type: string, listener: EventListener) => {
                listeners.get(type)?.delete(listener);
            },
        };
        const fire = (type: string, init: Record<string, unknown> = {}) => {
            const event = { preventDefault: () => {}, ...init } as unknown as Event;
            listeners.get(type)?.forEach((listener) => listener(event));
        };
        const count = () => [...listeners.values()].reduce((sum, set) => sum + set.size, 0);
        return { element: element as unknown as HTMLElement, fire, count };
    }

    it("turns drags and held keys into inertial rotation and detaches cleanly", () => {
        const { element, fire, count } = fakeElement();
        const camera = createArcRotateCamera(0, 1, 10, v3(0, 0, 0));
        const detach = attachArcRotateCameraControls(camera, element, { keysLeft: [39] });

        fire("pointerdown", { pointerId: 1, clientX: 0, clientY: 0 });
        fire("pointermove", { pointerId: 1, clientX: 100, clientY: -50 });
        fire("pointerup", { pointerId: 1 });
        fire("pointermove", { pointerId: 1, clientX: 500, clientY: 500 });
        expect(camera.inertialAlphaOffset).toBeCloseTo(-0.1, 6);
        expect(camera.inertialBetaOffset).toBeCloseTo(0.05, 6);

        camera.inertialAlphaOffset = camera.inertialBetaOffset = 0;
        fire("keydown", { keyCode: 39 });
        updateArcRotateCamera(camera, 1);
        expect(camera.alpha).toBeCloseTo(-0.01, 6);
        fire("keyup", { keyCode: 39 });

        expect(count()).toBeGreaterThan(0);
        detach();
        expect(count()).toBe(0);
        expect(camera._inputs).toEqual([]);
    });
});

describe("lite-gl depth bias", () => {
    function makeEngine() {
        const mock = createMockGL();
        const canvas = createMockCanvas(mock);
        const engine = createGLEngine(canvas);
        mock.clear();
        return { mock, canvas, engine };
    }
    const calls = (mock: MockGL, name: string, capability?: number) => mock.log.filter((call) => call.name === name && (capability === undefined || call.args[0] === capability));

    it("enables polygon offset only while a bias is set and elides repeats", () => {
        const { mock, engine } = makeEngine();
        const fill = engine.gl.POLYGON_OFFSET_FILL;
        setDepthBias(engine, -0.01, -2);
        setDepthBias(engine, -0.01, -2);
        expect(calls(mock, "enable", fill)).toHaveLength(1);
        expect(calls(mock, "polygonOffset").map((call) => call.args)).toEqual([[-0.01, -2]]);

        setDepthBias(engine, 0, -1);
        expect(calls(mock, "enable", fill)).toHaveLength(1);
        expect(calls(mock, "polygonOffset")).toHaveLength(2);

        setDepthBias(engine, 0, 0);
        setDepthBias(engine, 0, 0);
        expect(calls(mock, "disable", fill)).toHaveLength(1);
    });

    it("reapplies after a cache wipe and after context restoration", () => {
        const { mock, canvas, engine } = makeEngine();
        const fill = engine.gl.POLYGON_OFFSET_FILL;
        setDepthBias(engine, 0, -1);
        wipeGLStateCache(engine);
        mock.clear();
        setDepthBias(engine, 0, -1);
        expect(calls(mock, "enable", fill)).toHaveLength(1);
        expect(calls(mock, "polygonOffset")).toHaveLength(1);

        fireLost(canvas);
        mock.clear();
        setDepthBias(engine, 0, -3);
        expect(mock.log).toHaveLength(0);
        fireRestored(canvas);
        expect(calls(mock, "enable", fill)).toHaveLength(1);
        expect(calls(mock, "polygonOffset").map((call) => call.args)).toEqual([[0, -3]]);
    });

    it("does nothing after disposal", () => {
        const { mock, engine } = makeEngine();
        disposeGLEngine(engine);
        mock.clear();
        setDepthBias(engine, 0, -1);
        expect(mock.log).toHaveLength(0);
    });
});

describe("lite-gl lit effect", () => {
    it("compiles the requested features and custom diffuse sampling", () => {
        const mock = createMockGL();
        const engine = createGLEngine(createMockCanvas(mock));
        mock.clear();
        createLitEffect(engine, { alphaTest: true, lighting: false, sampleDiffuseSource: "vec4 sampleDiffuse(sampler2D s, vec2 uv) { return texture(s, uv * 2.0); }" });
        const sources = mock.log.filter((call) => call.name === "shaderSource").map((call) => call.args[1] as string);
        const fragment = sources.find((source) => source.includes("glFragColor"))!;
        expect(fragment).toContain("#define TEXTURE");
        expect(fragment).toContain("#define ALPHA_TEST");
        expect(fragment).toContain("#define CUSTOM_SAMPLE");
        expect(fragment).not.toContain("#define LIGHTING");
        expect(fragment).toContain("uv * 2.0");
        expect(fragment).not.toContain("CUSTOM_SAMPLE_SOURCE");

        mock.clear();
        createLitEffect(engine, { texture: false });
        const attributes = mock.log.filter((call) => call.name === "bindAttribLocation").map((call) => call.args[2]);
        expect(attributes).not.toContain("uv");
    });

    it("inserts custom attributes, varyings and fragment declarations", () => {
        const mock = createMockGL();
        const engine = createGLEngine(createMockCanvas(mock));
        mock.clear();
        createLitEffect(engine, {
            extraAttributeNames: ["uvRect"],
            vertexDeclarations: "in vec4 uvRect; out vec4 vUvRect;",
            vertexMainEnd: "vUvRect = uvRect * 1.0;",
            fragmentDeclarations: "in vec4 vUvRect;",
            sampleDiffuseSource: "vec4 sampleDiffuse(sampler2D s, vec2 uv) { return texture(s, clamp(uv, vUvRect.xy, vUvRect.zw)); }",
        });
        const sources = mock.log.filter((call) => call.name === "shaderSource").map((call) => call.args[1] as string);
        const vertex = sources.find((source) => source.includes("gl_Position"))!;
        const fragment = sources.find((source) => source.includes("glFragColor"))!;
        expect(vertex.indexOf("out vec4 vUvRect;")).toBeLessThan(vertex.indexOf("void main"));
        expect(vertex.indexOf("vUvRect = uvRect * 1.0;")).toBeGreaterThan(vertex.indexOf("gl_Position"));
        expect(fragment.indexOf("in vec4 vUvRect;")).toBeLessThan(fragment.indexOf("vec4 sampleDiffuse"));
        expect(vertex + fragment).not.toMatch(/VERTEX_DECLARATIONS|VERTEX_MAIN_END|FRAGMENT_DECLARATIONS/);
        expect(fragment).not.toMatch(/#define (ALPHA_BLEND|PREMULTIPLY_ALPHA)/);
        const attributes = mock.log.filter((call) => call.name === "bindAttribLocation").map((call) => call.args[2]);
        expect(attributes).toEqual(["position", "normal", "uv", "uvRect"]);
    });

    it("opts into blended, texture-alpha and premultiplied output", () => {
        const mock = createMockGL();
        const engine = createGLEngine(createMockCanvas(mock));
        mock.clear();
        createLitEffect(engine, { alphaBlend: true, alphaFromTexture: true, premultiplyAlpha: true });
        const fragment = mock.log
            .filter((call) => call.name === "shaderSource")
            .map((call) => call.args[1] as string)
            .find((source) => source.includes("glFragColor"))!;
        expect(fragment).toMatch(/#define ALPHA_BLEND\n#define ALPHA_FROM_TEXTURE\n#define PREMULTIPLY_ALPHA/);

        mock.clear();
        createLitEffect(engine, { texture: false, alphaBlend: true, alphaFromTexture: true });
        const untextured = mock.log
            .filter((call) => call.name === "shaderSource")
            .map((call) => call.args[1] as string)
            .find((source) => source.includes("glFragColor"))!;
        expect(untextured).toContain("#define ALPHA_BLEND");
        expect(untextured).not.toContain("#define ALPHA_FROM_TEXTURE");
    });
});
