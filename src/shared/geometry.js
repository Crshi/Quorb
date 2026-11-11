/* quorb · 停靠几何（纯函数，node --test 直测）
 * 磁吸沿边保留：垂直于边的坐标贴边；沿边方向保留用户落点（夹取在视口内，悬出口径与 clampPos 一致）。
 * 沿边坐标缺失 / 非法（旧数据无 dockPos）→ 回退该边正中 = v0.7 行为。 */

export const ORB = 56;

const axisOf = side => (side === 'left' || side === 'right') ? 'y' : 'x';

/* 从坐标点提取沿边分量：left/right → y，top/bottom → x */
export function dockAlong(side, p) {
  return p ? p[axisOf(side)] : undefined;
}

/* 停靠坐标：along = 沿边坐标（Number.isFinite 校验，0 是合法值）；缺省 → 该边正中 */
export function dockOffset(side, along, W, H) {
  const a = Number.isFinite(along) ? along : null;
  return {
    left:   { x: -ORB * 0.52,        y: a ?? (H - ORB) / 2 },
    right:  { x: W - ORB * 0.48,     y: a ?? (H - ORB) / 2 },
    top:    { x: a ?? (W - ORB) / 2, y: -ORB * 0.52 },
    bottom: { x: a ?? (W - ORB) / 2, y: H - ORB * 0.48 },
  }[side];
}

/* 沿边坐标夹取：允许悬出 52%、至少留 48% 在屏内（与 clampPos 同口径） */
export function clampAlong(side, v, W, H) {
  const min = -ORB * 0.52;
  const max = axisOf(side) === 'y' ? H - ORB * 0.48 : W - ORB * 0.48;
  return Math.min(Math.max(v, min), max);
}

/* 贴边重建：side 固定垂直方向，沿边坐标取自 fromPos（拖手落点 / dockBase / 持久化 dockPos）；
 * fromPos 缺失或沿边分量非法 → along 走缺省（该边正中）。 */
export function resolveDock(side, fromPos, W, H) {
  const raw = dockAlong(side, fromPos);
  return dockOffset(side, Number.isFinite(raw) ? clampAlong(side, raw, W, H) : undefined, W, H);
}
