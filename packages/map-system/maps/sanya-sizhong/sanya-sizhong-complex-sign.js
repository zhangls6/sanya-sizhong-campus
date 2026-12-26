import * as THREE from '../../../../vendor/three/build/three.module.js';

// 正视字稿为 100×100，向右、向下为正。每行依次为铜脚锚点、连笔外轮廓、可选镂空。
const strokes = {
  综: [
    [14, 57, [24, 3, 32, 7, 15, 32, 23, 31, 30, 21, 36, 25, 13, 56, 33, 50, 33, 58, 5, 66, 2, 58, 16, 39, 5, 41, 2, 34]],
    [18, 80, [2, 80, 34, 71, 34, 79, 5, 89]],
    [66, 18, [39, 14, 61, 14, 56, 5, 65, 2, 72, 14, 97, 14, 97, 33, 89, 33, 89, 22, 47, 22, 47, 33, 39, 33]],
    [67, 37, [50, 33, 86, 33, 86, 41, 50, 41]],
    [67, 65, [37, 49, 98, 49, 98, 57, 72, 57, 72, 88, 70, 93, 64, 96, 55, 96, 52, 87, 61, 87, 63, 85, 63, 57, 37, 57]],
    [46, 76, [47, 63, 55, 67, 49, 80, 40, 89, 33, 84, 42, 73]],
    [88, 75, [78, 67, 85, 63, 99, 83, 91, 88]],
  ],
  合: [
    [50, 8, [45, 4, 55, 4, 65, 15, 77, 24, 99, 33, 94, 42, 76, 34, 60, 23, 50, 13, 40, 23, 24, 34, 6, 42, 1, 33, 17, 27, 32, 18]],
    [50, 41, [24, 37, 76, 37, 76, 46, 24, 46]],
    [50, 86, [15, 54, 85, 54, 85, 96, 75, 96, 75, 91, 25, 91, 25, 96, 15, 96], [25, 63, 75, 63, 75, 82, 25, 82]],
  ],
  楼: [
    [18, 42, [14, 4, 22, 4, 22, 24, 35, 24, 35, 32, 22, 32, 22, 37, 36, 53, 31, 61, 22, 49, 22, 96, 14, 96, 14, 51, 5, 69, 0, 60, 7, 47, 13, 32, 2, 32, 2, 24, 14, 24]],
    [68, 25, [64, 2, 72, 2, 72, 21, 97, 21, 97, 28, 79, 28, 87, 36, 99, 42, 94, 49, 81, 41, 72, 33, 72, 46, 64, 46, 64, 33, 52, 44, 43, 49, 38, 43, 50, 35, 56, 28, 39, 28, 39, 21, 64, 21]],
    [52, 11, [44, 7, 51, 3, 60, 14, 53, 18]],
    [85, 11, [77, 14, 86, 3, 93, 7, 84, 18]],
    [68, 60, [37, 57, 54, 57, 58, 49, 67, 51, 64, 57, 99, 57, 99, 64, 89, 64, 84, 74, 78, 80, 99, 90, 94, 97, 70, 85, 57, 92, 40, 97, 36, 90, 53, 85, 61, 81, 43, 73, 50, 64, 37, 64], [60, 64, 54, 70, 70, 77, 77, 70, 80, 64]],
  ],
};

export function buildComplexRetreatSign(parent) {
  const group = new THREE.Group();
  group.name = 'Complex_RetreatSign';
  parent.add(group);
  const gold = new THREE.MeshStandardMaterial({ color: 0xd9a64e, roughness: 0.64, metalness: 0.22 });
  const bronze = new THREE.MeshStandardMaterial({ color: 0x74451f, roughness: 0.72, metalness: 0.16 });
  gold.userData._disposableCampusMat = bronze.userData._disposableCampusMat = true;

  // 从北侧仰看，读者右手为 -X；字面平行于退台边梁，正面朝 -Z。
  const unit = 0.00468, beamZ = -2.36, depth = 0.040;
  const letterX = [-41.4, -43.5, -45.6];
  const points = xy => Array.from({ length: xy.length / 2 }, (_, i) =>
    new THREE.Vector2((50 - xy[2 * i]) * unit, (50 - xy[2 * i + 1]) * unit));
  const anchors = [];
  for (const [i, char] of [...'综合楼'].entries()) {
    const shapes = strokes[char].map(([, , outline, hole]) => {
      const shape = new THREE.Shape(points(outline));
      if (hole) shape.holes.push(new THREE.Path(points(hole)));
      return shape;
    });
    const geometry = new THREE.ExtrudeGeometry(shapes, {
      depth, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.0016, bevelSegments: 2,
    });
    // 挤出器默认按笔画切换材质；重排索引后每字只画一次金面和一次铜边。
    const indices = [[], []];
    for (const { start, count, materialIndex } of geometry.groups) {
      for (let j = start; j < start + count; j++) indices[materialIndex].push(j);
    }
    geometry.setIndex(indices.flat());
    geometry.clearGroups();
    geometry.addGroup(0, indices[0].length, 0);
    geometry.addGroup(indices[0].length, indices[1].length, 1);
    const letter = new THREE.Mesh(geometry, [gold, bronze]);
    letter.name = group.name + '_' + char;
    letter.position.set(letterX[i], 4.80, beamZ - 0.14);
    letter.castShadow = true;
    group.add(letter);
    letter.updateMatrix();
    for (const [x, y] of strokes[char]) {
      anchors.push(new THREE.Vector3((50 - x) * unit, (50 - y) * unit, depth).applyMatrix4(letter.matrix));
    }
  }

  // 开口铜脚从笔画背面插入梁内 2cm，根部没有与梁面重合的端盖。
  const pinEndZ = beamZ + 0.02;
  const pins = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.006, 0.006, 1, 8, 1, true), bronze, anchors.length);
  pins.name = group.name + '_Pins';
  anchors.forEach(({ x, y, z }, i) => {
    const matrix = new THREE.Matrix4().makeRotationX(Math.PI / 2);
    matrix.scale(new THREE.Vector3(1, pinEndZ - z, 1)).setPosition(x, y, (z + pinEndZ) / 2);
    pins.setMatrixAt(i, matrix);
  });
  group.add(pins);
  return group;
}
