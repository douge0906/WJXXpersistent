// 万劫问仙 · 捏脸/创建角色时的 3D 实时预览
import * as THREE from 'three';
import type { Appearance } from '../core/appearance';
import { createCharacterModel, type ModelRig } from './models';

export class CharacterPreview {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private rig: ModelRig | null = null;
  private rafId = 0;
  private clock = new THREE.Clock();
  private time = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver;
  private platform: THREE.Mesh;

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = false;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1b2233);

    this.camera = new THREE.PerspectiveCamera(34, 1, 0.1, 60);
    this.camera.position.set(0.9, 2.1, 4.4);
    this.camera.lookAt(0, 1.0, 0);

    const hemi = new THREE.HemisphereLight(0xdfefff, 0x4a4a3a, 1.5);
    this.scene.add(hemi);
    const dir = new THREE.DirectionalLight(0xfff2dc, 2.4);
    dir.position.set(3, 6, 4);
    this.scene.add(dir);
    const rim = new THREE.DirectionalLight(0x8ab4ff, 1.0);
    rim.position.set(-4, 3, -3);
    this.scene.add(rim);

    const platMat = new THREE.MeshStandardMaterial({ color: 0x3a4258, roughness: 0.8, metalness: 0.15, flatShading: true });
    this.platform = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.3, 0.16, 20), platMat);
    this.platform.position.y = -0.08;
    this.scene.add(this.platform);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.05, 0.035, 8, 40),
      new THREE.MeshStandardMaterial({ color: 0xc9a227, emissive: 0x8a6a1a, roughness: 0.4, metalness: 0.5 }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.02;
    this.scene.add(ring);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    this.resize();
    this.rafId = requestAnimationFrame(this.loop);
  }

  setAppearance(appearance: Appearance): void {
    if (this.rig) {
      this.scene.remove(this.rig.group);
      this.rig.dispose();
      this.rig = null;
    }
    this.rig = createCharacterModel(appearance, { sword: true });
    this.scene.add(this.rig.group);
  }

  private resize(): void {
    const w = this.canvas.clientWidth || 300;
    const h = this.canvas.clientHeight || 360;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  private loop = (): void => {
    if (this.disposed) return;
    const dt = Math.min(0.05, this.clock.getDelta());
    this.time += dt;
    if (this.rig) {
      this.rig.group.rotation.y = Math.sin(this.time * 0.6) * 0.5 + 0.2;
      this.rig.animate(this.time, false);
    }
    this.renderer.render(this.scene, this.camera);
    this.rafId = requestAnimationFrame(this.loop);
  };

  destroy(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.rig?.dispose();
    this.renderer.dispose();
  }
}
