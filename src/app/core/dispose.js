
/** Resources flagged `userData.shared = true` are cached and reused by many meshes: views must not dispose them. */
export function markShared(resource) {
  resource.userData = resource.userData || {};
  resource.userData.shared = true;
  return resource;
}

const sharedRegistry = new Set();

/** Register a geometry/material/texture that lives as long as the application. */
export function shared(resource) {
  markShared(resource);
  sharedRegistry.add(resource);
  return resource;
}

export function disposeShared() {
  sharedRegistry.forEach((r) => r.dispose());
  sharedRegistry.clear();
}

function disposeMaterial(material) {
  if (!material || material.userData?.shared) return;
  for (const key of Object.keys(material)) {
    const value = material[key];
    if (value && value.isTexture && !value.userData?.shared) value.dispose();
  }
  material.dispose();
}

/** Free GPU memory held by an object tree, except for shared (cached) resources. */
export function disposeObject(root) {
  root.traverse((obj) => {
    if (obj.geometry && !obj.geometry.userData?.shared) obj.geometry.dispose();
    if (obj.material) {
      if (Array.isArray(obj.material)) obj.material.forEach(disposeMaterial);
      else disposeMaterial(obj.material);
    }
    if (obj.isInstancedMesh) obj.dispose();
  });
}

export function disposeScene(scene) {
  disposeObject(scene);
  if (scene.background && scene.background.isTexture) scene.background.dispose();
  scene.clear();
}

