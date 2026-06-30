# Digital Twin body model — attribution & license

`body.glb` is a **realistic neutral human base mesh** ("FinalBaseMesh"),
supplied by the project owner and converted from the original Wavefront `.obj`
to binary glTF (`.glb`) for the app. It is a generic, anatomically proportioned
human base mesh — **no real person is depicted**.

- **Source:** provided by the project owner (uploaded base mesh). The project
  owner is responsible for ensuring the mesh is licensed for use in this app.
- **Conversion:** OBJ → GLB via three.js `OBJLoader` + `GLTFExporter`, then
  re-indexed with `mergeVertices` to keep the bundled asset small (~0.9 MB).
- **Geometry:** static (un-rigged), Y-up, standing A-pose, faces +Z, ~24.5k
  vertices. No textures or materials.

The mesh is used purely as an anatomical figure for FoodLoop's "Digital Twin"
light-blue hologram visualization. The hologram look comes entirely from the
in-app shader (see `components/DigitalTwinBody3D.tsx`); the mesh itself carries
no textures or materials.

To swap in a different body, drop any humanoid `.glb` at this path. The loader
bakes whatever it finds — a static mesh is baked as-is, and a rigged mesh with
an `idle`/animation clip is posed and skin-baked automatically.
