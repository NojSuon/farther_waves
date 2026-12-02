// Orbit camera around the boat. Drag/swipe to orbit, wheel/pinch to zoom.
// When idle it eases back behind the boat while sailing.
import * as THREE from 'three';

export class OrbitFollow {
  constructor(camera, heightAt) {
    this.cam = camera; this.heightAt = heightAt;
    this.yaw = 0; this.pitch = 0.42; this.dist = 34;
    this.target = new THREE.Vector3();
    this.idle = 10;
    this._v = new THREE.Vector3();
    this.minDist = 14; this.maxDist = 110;
  }
  rotate(dx, dy) {
    this.yaw += dx; this.pitch = Math.min(1.35, Math.max(0.08, this.pitch + dy)); this.idle = 0;
  }
  zoom(f) { this.dist = Math.min(this.maxDist, Math.max(this.minDist, this.dist * f)); }
  snapBehind(heading) { this.yaw = heading; }
  update(dt, bx, by, bz, heading, speed) {
    this.idle += dt;
    if (this.idle > 1.6 && Math.abs(speed) > 2) {
      let d = heading - this.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * Math.min(1, dt * 1.2);
    }
    this.target.lerp(this._v.set(bx, by + 3, bz), 1 - Math.exp(-dt * 10));
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    // camera sits "behind" yaw direction: forward = (cos yaw, sin yaw)
    let x = this.target.x - Math.cos(this.yaw) * cp * this.dist;
    let z = this.target.z - Math.sin(this.yaw) * cp * this.dist;
    let y = this.target.y + sp * this.dist;
    const ground = Math.max(0, this.heightAt(x, z)) + 2.5;
    if (y < ground) y = ground;
    this.cam.position.set(x, y, z);
    this.cam.lookAt(this.target);
  }
}
