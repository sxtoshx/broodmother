import * as T from './three.min.js';

const formats = { 5121:Uint8Array, 5123:Uint16Array, 5125:Uint32Array, 5126:Float32Array };
const sizes = { SCALAR:1, VEC2:2, VEC3:3, VEC4:4, MAT4:16 };
const names = { POSITION:'position', NORMAL:'normal', TEXCOORD_0:'uv', COLOR_0:'color', JOINTS_0:'skinIndex', WEIGHTS_0:'skinWeight' };
const sides = ['R', 'L'];
const ease = T.MathUtils.smoothstep;

export function characterArmPose(shoulder, stride, swimming) {
  if (swimming || Math.abs(shoulder + stride) > .015 || Math.abs(shoulder) > .81) {
    return { shoulder, elbow:Math.max(0,-.26 * shoulder) };
  }
  const front = Math.max(0,-shoulder);
  return { shoulder:shoulder * .64 + .025, elbow:-.10 - front * .58 };
}

function relaxedHand(geo, wrist, inward) {
  const shape = geo.clone(), position = geo.getAttribute('position');
  const bend = new Float32Array(position.count * 3);
  for (let i=0;i<position.count;i++) {
    const x = (position.getX(i) - wrist.x) * inward, y = position.getY(i) - wrist.y, z = position.getZ(i) - wrist.z;
    const tips = ease(-y,.118,.218);
    const thumb = ease(x,.013,.043) * ease(z,.026,.067) * ease(-y,.04,.125);
    bend[i*3] = inward * (.030 * tips + .006 * thumb);
    bend[i*3+1] = .014 * tips;
    bend[i*3+2] = .009 * thumb + .075 * z * ease(-y,.10,.19);
  }
  shape.morphTargetsRelative = true;
  shape.morphAttributes.position = [new T.BufferAttribute(bend,3)];
  return shape;
}

export async function loadCharacter(url) {
  const response = await fetch(url);
  if (!response.ok) throw Error('Character asset: ' + response.status);
  const bytes = await response.arrayBuffer();
  const data = new DataView(bytes);
  if (data.getUint32(0, true) !== 0x46546c67 || data.getUint32(4, true) !== 2 || data.getUint32(8, true) !== bytes.byteLength) throw Error('Invalid character GLB');
  const jsonSize = data.getUint32(12, true);
  const payload = 28 + jsonSize;
  const gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, jsonSize)));
  const design = gltf.nodes[gltf.scenes[gltf.scene].nodes[0]];
  if (gltf.skins.length !== 1 || design.name !== 'Fatah.Character') throw Error('Unexpected character rig');
  const rig = gltf.skins[0], joints = new Set(rig.joints);
  function accessor(i) {
    const a = gltf.accessors[i], v = gltf.bufferViews[a.bufferView], Type = formats[a.componentType], size = sizes[a.type];
    const stride = size * Type.BYTES_PER_ELEMENT;
    if (v.buffer !== 0 || (v.byteStride && v.byteStride !== stride) || a.sparse) throw Error('Unsupported character accessor');
    return new T.BufferAttribute(new Type(bytes, payload + (v.byteOffset || 0) + (a.byteOffset || 0), a.count * size), size, !!a.normalized);
  }
  const textures = await Promise.all(gltf.images.map(async pic => {
    const v = gltf.bufferViews[pic.bufferView];
    const tmp = URL.createObjectURL(new Blob([new Uint8Array(bytes, payload + v.byteOffset, v.byteLength)], { type:pic.mimeType }));
    const texture = await new T.TextureLoader().loadAsync(tmp).finally(() => URL.revokeObjectURL(tmp));
    texture.colorSpace = T.SRGBColorSpace;
    texture.flipY = false;
    return texture;
  }));
  const materials = new Map();
  function material(index, colored) {
    const key = index + ':' + colored;
    if (materials.has(key)) return materials.get(key);
    const def = gltf.materials[index], p = def.pbrMetallicRoughness, c = p.baseColorFactor || [1,1,1,1];
    const mat = new T.MeshStandardMaterial({ color:new T.Color().setRGB(...c.slice(0,3)), roughness:p.roughnessFactor, metalness:p.metallicFactor || 0,
      map:p.baseColorTexture ? textures[gltf.textures[p.baseColorTexture.index].source] : null, vertexColors:colored,
      side:def.doubleSided ? T.DoubleSide : T.FrontSide });
    materials.set(key, mat);
    return mat;
  }
  const meshes = gltf.meshes.map(m => m.primitives.map(p => {
    if ((p.mode ?? 4) !== 4) throw Error('Unexpected character primitive');
    const geo = new T.BufferGeometry();
    for (const [k,v] of Object.entries(p.attributes)) if (names[k]) geo.setAttribute(names[k], accessor(v));
    geo.setIndex(accessor(p.indices));
    return [geo, material(p.material, p.attributes.COLOR_0 !== undefined)];
  }));
  const inverses = Array.from({length:rig.joints.length}, (_,i) => new T.Matrix4().fromArray(accessor(rig.inverseBindMatrices).array, i * 16));
  const outfit = {top:'bi2', bottom:'jeans', shoes:'oldskool'};
  function instance(isView) {
    const nodes = [];
    function build(i) {
      if (nodes[i]) return nodes[i];
      const d = gltf.nodes[i], obj = joints.has(i) ? new T.Bone() : new T.Group();
      nodes[i] = obj; obj.name = d.name;
      if (d.translation) obj.position.fromArray(d.translation);
      if (d.rotation) obj.quaternion.fromArray(d.rotation);
      if (d.scale) obj.scale.fromArray(d.scale);
      if (d.mesh !== undefined) for (const [geo,mat] of meshes[d.mesh]) {
        const part = d.skin === 0 ? new T.SkinnedMesh(geo, mat) : new T.Mesh(geo,mat);
        if (part.isSkinnedMesh) part.frustumCulled = false;
        obj.add(part);
      }
      if (!isView || d.name !== 'Rig.Neck') for (const j of d.children || []) {
        if (!isView || !gltf.nodes[j].extras?.slot || gltf.nodes[j].extras.firstPerson) obj.add(build(j));
      }
      return obj;
    }
    const root = build(gltf.scenes[gltf.scene].nodes[0]);
    for (const i of [...design.extras.alternateNodes,...design.extras.hiddenBodyNodes]) {
      if (!isView || gltf.nodes[i].extras?.firstPerson) root.add(build(i));
    }
    const skeleton = new T.Skeleton(rig.joints.map(i => nodes[i]), inverses);
    root.updateMatrixWorld(true);
    root.traverse(o => { if (o.isSkinnedMesh) o.bind(skeleton, new T.Matrix4()); });
    const bone = name => root.getObjectByName('Rig.' + name);
    const upper = sides.map(side => bone('UpperArm.' + side));
    const lower = sides.map(side => bone('Forearm.' + side));
    const hands = sides.map(side => bone('Hand.' + side)), neck = bone('Neck');
    const relaxed = isView ? sides.map((side,i) => {
      const part = root.getObjectByName('Body.ForearmHand.' + side)?.children[0];
      if (!part?.isSkinnedMesh || !hands[i]) return null;
      part.geometry = relaxedHand(part.geometry,hands[i].getWorldPosition(new T.Vector3()),i ? -1 : 1);
      part.updateMorphTargets();
      return part;
    }) : [];
    const thighs = sides.map(side => bone('Thigh.' + side));
    const shins = sides.map(side => bone('Shin.' + side));
    function setOutfit() {
      nodes.forEach((o,i) => {
        const e = gltf.nodes[i].extras;
        if (!e?.slot) return;
        o.visible = e.slot === 'body' ? !(e.hideWith || []).some(slot => outfit[slot]) : outfit[e.slot] === e.variant;
      });
    }
    setOutfit();
    return {root,upper,lower,hands,neck,relaxed,thighs,shins,setOutfit};
  }
  const body = instance(false), view = instance(true);
  return {
    root:body.root,
    arms:body.upper,
    setOutfit(next) { Object.assign(outfit,next); body.setOutfit(); view.setOutfit(); },
    pose(arms,legs,swimPitch=0) {
      if (body.neck) body.neck.rotation.x = swimPitch ? -swimPitch+.10 : 0;
      for (let i=0;i<2;i++) {
        const swing = legs[i].rotation.x;
        const armPose = characterArmPose(arms[i].rotation.x,swing,swimPitch);
        body.upper[i].rotation.copy(arms[i].rotation);
        body.upper[i].rotation.x = armPose.shoulder;
        body.lower[i].rotation.x = armPose.elbow;
        body.thighs[i].rotation.x = swing;
        body.shins[i].rotation.x = Math.max(0, swing * .72);
      }
    },
    viewModel(anchors) {
      view.upper.forEach((bone,i) => {
        const elbow = view.lower[i];
        const down = new T.Vector3(0,-1,0);
        bone.quaternion.setFromUnitVectors(elbow.position.clone().normalize(),down);
        bone.position.set(0,0,0);
        anchors[i].add(bone);
      });
      return {
        root:view.root,
        pose(elbows, grip = 0, swim = false) {
          const open = 1 - T.MathUtils.clamp(grip,0,1);
          view.lower.forEach((bone,i) => {
            const inward = i ? -1 : 1;
            bone.rotation.copy(elbows[i].rotation);
            view.hands[i]?.rotation.set((swim ? -.06 : -.14) * open,-inward * (swim ? .58 : 1.12) * open,-inward * .11 * open,'YXZ');
            if (view.relaxed[i]) view.relaxed[i].morphTargetInfluences[0] = open * (swim ? .36 : 1);
          });
        }
      };
    }
  };
}
