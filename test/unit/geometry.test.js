import test from 'node:test';
import assert from 'node:assert/strict';
import { ORB, dockAlong, dockOffset, clampAlong, resolveDock } from '../../src/shared/geometry.js';

test('dockAlong：left/right 取 y，top/bottom 取 x，空点返回 undefined', () => {
  assert.equal(dockAlong('left', { x: 1, y: 2 }), 2);
  assert.equal(dockAlong('right', { x: 1, y: 2 }), 2);
  assert.equal(dockAlong('top', { x: 1, y: 2 }), 1);
  assert.equal(dockAlong('bottom', { x: 1, y: 2 }), 1);
  assert.equal(dockAlong('left', null), undefined);
});

test('dockOffset：along 缺省回退该边正中；0 是合法沿边坐标', () => {
  const W = 1440, H = 900;
  assert.deepEqual(dockOffset('left', undefined, W, H), { x: -ORB * 0.52, y: (H - ORB) / 2 });
  assert.deepEqual(dockOffset('bottom', undefined, W, H), { x: (W - ORB) / 2, y: H - ORB * 0.48 });
  assert.equal(dockOffset('top', 0, W, H).x, 0);
});

test('clampAlong：越界沿边坐标夹回视口内（悬出口径与 clampPos 一致）', () => {
  const W = 1440, H = 900;
  assert.equal(clampAlong('right', 5000, W, H), H - ORB * 0.48);
  assert.equal(clampAlong('right', -500, W, H), -ORB * 0.52);
  assert.equal(clampAlong('top', 5000, W, H), W - ORB * 0.48);
  assert.equal(clampAlong('bottom', -500, W, H), -ORB * 0.52);
});

test('resolveDock：贴边重算 + 保留沿边落点（松手在左边框 1/4 高度）', () => {
  const W = 1440, H = 900;
  assert.deepEqual(resolveDock('left', { x: 3, y: 200 }, W, H), { x: -ORB * 0.52, y: 200 });
  assert.equal(resolveDock('right', { x: 9999, y: 5000 }, W, H).y, H - ORB * 0.48);
  assert.equal(resolveDock('right', { x: 9999, y: -500 }, W, H).y, -ORB * 0.52);
});

test('resolveDock：旧数据（dockPos 缺失 / 沿边分量缺失）回退该边正中 = v0.7 行为', () => {
  const W = 1440, H = 900;
  assert.deepEqual(resolveDock('right', null, W, H), { x: W - ORB * 0.48, y: (H - ORB) / 2 });
  assert.deepEqual(resolveDock('top', { y: 100 }, W, H), { x: (W - ORB) / 2, y: -ORB * 0.52 });
});
