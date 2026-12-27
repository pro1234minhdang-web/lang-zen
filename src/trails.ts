// Shared scene, interaction and collision anchors. Positive Z points toward the gate.
export const DESTINATIONS = [
  {
    id: 'kite', label: 'Vườn diều', kicker: 'Gió đồng đầu xuân', x: 32, z: 5.5, side: -1,
    description: 'Nan tre uốn thành cánh, giấy màu dán dọc sống diều. Từ vườn nhìn ra đồng, con diều đỏ chao nghiêng theo từng đợt gió.',
    route: 'Từ sân mai, đi theo lối đá đối diện đường ra Cầu nguyệt.',
    meta: ['Nan tre', 'Diều giấy', 'Đồng lúa'],
  },
  {
    id: 'lotus', label: 'Hiên trà sen', kicker: 'Hẹn nhau bên ấm trà', x: -42, z: 6, side: 1,
    description: 'Qua cầu, theo hàng đèn lồng là đến hiên trà. Chủ nhà vừa tráng ấm, đặt sẵn hai chén men lam chờ người xông đất.',
    route: 'Qua Cầu nguyệt rồi đi thẳng theo hàng đèn lồng.',
    meta: ['Trà sen', 'Men lam', 'Đón khách'],
  },
].map(d => ({ ...d, anchor: [d.x + d.side * 0.86, 1.35, d.z] as [number,number,number], radius: 4.6 }));

export const PATH_LIGHTS = [
  [12, 4.05], [17.6, 7.1], [21, 3.98], [25.9, 7.06], [28.3, 3.95],
  [-32.7, 4.42], [-35.6, 7.55], [-38.7, 4.42], [27.5, -2.2], [31.1, -6.9],
];
export const TRAIL_AREAS = [
  { minX: 17, maxX: 35, minZ: -8.8, maxZ: 12 },
  { minX: -45, maxX: -37.8, minZ: -9, maxZ: 12 },
  { minX: -30.6, maxX: -29.68, minZ: -10, maxZ: 20 },
];
export const TRAIL_BOXES = [
  ...DESTINATIONS.map(({x,z}) => ({minX:x-1.55, maxX:x+1.55, minZ:z-2.45, maxZ:z+2.45})),
  { minX: 21.2, maxX: 23.7, minZ: 0.85, maxZ: 3.35 },
  { minX: 28.1, maxX: 30, minZ: -7.95, maxZ: -7.45 },
];
export const TRAIL_CIRCLES = [
  ...PATH_LIGHTS.map(([x,z]) => ({x,z,radius:0.25})),
];
