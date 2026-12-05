// 最小的 NetCDF classic（CDF-1／CDF-2）讀取器：只讀標頭與單一變數第一筆，給 fetch-landcover.mjs 用。
// 格式說明：https://docs.unidata.ucar.edu/netcdf-c/current/file_format_specifications.html
const SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 4, 6: 8 };

export function readNetCDF(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (u8[0] !== 67 || u8[1] !== 68 || u8[2] !== 70) throw new Error('不是 NetCDF classic 檔');
  const ver = u8[3]; let p = 4;
  const i32 = () => { const v = dv.getInt32(p); p += 4; return v; };
  const off = () => { if (ver === 2) { const hi = dv.getUint32(p), lo = dv.getUint32(p + 4); p += 8; return hi * 2 ** 32 + lo; } return i32(); };
  const name = () => { const n = i32(); const s = new TextDecoder().decode(u8.subarray(p, p + n)); p += Math.ceil(n / 4) * 4; return s; };
  const vals = (type, n) => {
    const out = [];
    if (type === 2) { const s = new TextDecoder().decode(u8.subarray(p, p + n)).replace(/\0+$/, ''); p += Math.ceil(n / 4) * 4; return s; }
    for (let i = 0; i < n; i++) out.push(get(dv, type, p + i * SIZE[type]));
    p += Math.ceil(n * SIZE[type] / 4) * 4; return out.length === 1 ? out[0] : out;
  };
  const attrs = () => { const tag = i32(), n = i32(); const a = {}; if (!tag) return a; for (let i = 0; i < n; i++) { const k = name(); const t = i32(), c = i32(); a[k] = vals(t, c); } return a; };
  const numrecs = i32();
  const dims = []; { const tag = i32(), n = i32(); if (tag) for (let i = 0; i < n; i++) dims.push({ name: name(), len: i32() }); }
  const global = attrs();
  const vars = {}; { const tag = i32(), n = i32(); if (tag) for (let i = 0; i < n; i++) {
    const nm = name(), nd = i32(), ids = []; for (let j = 0; j < nd; j++) ids.push(i32());
    const at = attrs(), type = i32(), vsize = i32(), begin = off();
    vars[nm] = { name: nm, dims: ids.map(d => dims[d]), attrs: at, type, vsize, begin };
  } }
  const recVars = Object.values(vars).filter(v => v.dims[0]?.len === 0);
  const recSize = recVars.length === 1 ? recVars[0].vsize : recVars.reduce((s, v) => s + v.vsize, 0);
  /** 讀變數（記錄變數只讀第 rec 筆）→ { shape, data: Float64Array } */
  function read(nm, rec = 0) {
    const v = vars[nm]; if (!v) throw new Error('沒有變數 ' + nm);
    const isRec = v.dims[0]?.len === 0, shape = v.dims.filter((d, i) => !(isRec && i === 0)).map(d => d.len);
    const n = shape.reduce((a, b) => a * b, 1), at = v.begin + (isRec ? rec * recSize : 0);
    const data = new Float64Array(n); for (let i = 0; i < n; i++) data[i] = get(dv, v.type, at + i * SIZE[v.type]);
    return { shape, data };
  }
  return { version: ver, numrecs, dims, global, vars, read };
}

function get(dv, type, o) {
  switch (type) {
    case 1: return dv.getInt8(o); case 2: return dv.getUint8(o); case 3: return dv.getInt16(o);
    case 4: return dv.getInt32(o); case 5: return dv.getFloat32(o); case 6: return dv.getFloat64(o);
    default: throw new Error('不支援的型別 ' + type);
  }
}
